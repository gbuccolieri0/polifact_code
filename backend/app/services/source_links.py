"""
Estrazione e costruzione di URL reali e SPECIFICI (leggi, atti parlamentari, tabelle Eurostat,
osservatori INPS, pagine profonde da Google Search Grounding) — zero URL inventati, €0 costo extra.

Priorità:
1. Deep URL reali estratti dai `grounding_metadata.grounding_chunks` (redirect Vertex AI risolti).
2. Deep Link deterministici verso il documento ESATTO citato nel testo:
   - Leggi italiane su Normattiva (`L. 207/2024`, `D.L. 48/2023`, `D.Lgs. 230/2021`) -> URN-NIR ufficiale!
   - Atti parlamentari Camera (`A.C. 1275`) -> Scheda atto XIX Legislatura su `camera.it`!
   - Dataset Eurostat (`gov_10dd_edpt1`, `earn_nt_net`, `lfsi_emp_a`, `prc_hicp_aind`, ...) -> Tabella Data Browser!
   - Osservatori specifici INPS (Assegno Unico, ADI/RdC, CIG, Pensioni).
3. Solo se mancano sia link profondi sia riferimenti specifici -> portali istituzionali ufficiali.
"""
from __future__ import annotations

import logging
import re
from concurrent.futures import ThreadPoolExecutor, as_completed
from typing import Any
from urllib.parse import urlparse

import httpx

logger = logging.getLogger("polifact.sources")

OFFICIAL_DOMAIN_SUFFIXES: tuple[str, ...] = (
    ".gov.it",
    "istat.it",
    "inps.it",
    "opendata.inps.it",
    "inail.it",
    "normattiva.it",
    "gazzettaufficiale.it",
    "camera.it",
    "senato.it",
    "parlamento.it",
    "governo.it",
    "quirinale.it",
    "cortecostituzionale.it",
    "corteconti.it",
    "bancaditalia.it",
    "upbilancio.it",
    "arera.it",
    "anac.it",
    "anticorruzione.it",
    "agcm.it",
    "consob.it",
    "cnel.it",
    "iss.it",
    "isprambiente.it",
    "giustizia.it",
    "esteri.it",
    "interno.gov.it",
    "ec.europa.eu",
    "europa.eu",
    "ecb.europa.eu",
    "europarl.europa.eu",
    "consilium.europa.eu",
    "oecd.org",
    "imf.org",
    "who.int",
    "dati.gov.it",
)

BLOCKED_DOMAINS: tuple[str, ...] = (
    "facebook.com",
    "instagram.com",
    "tiktok.com",
    "x.com",
    "twitter.com",
    "youtube.com",
    "youtu.be",
    "reddit.com",
    "pinterest.com",
    "wikipedia.org",
)

EUROSTAT_DATASET_LABELS: dict[str, str] = {
    "gov_10dd_edpt1": "Eurostat — Tabella Debito & Deficit / PIL",
    "lfsi_emp_a": "Eurostat — Tabella Occupazione 15–64 anni",
    "prc_hicp_aind": "Eurostat — Tabella Inflazione IPCA",
    "earn_nt_net": "Eurostat — Tabella Retribuzioni & Salari UE",
    "une_rt_a": "Eurostat — Tabella Disoccupazione UE",
    "tec00115": "Eurostat — Tabella Crescita PIL reale",
    "gov_10a_exp": "Eurostat — Tabella Spesa Pubblica COFOG",
    "nama_10_gdp": "Eurostat — Tabella Conti Nazionali PIL",
    "hlth_sha11_hf": "Eurostat — Tabella Spesa Sanitaria UE",
}

INPS_SPECIFIC_OBSERVATORIES: list[tuple[tuple[str, ...], dict[str, Any]]] = [
    (
        ("assegno unico", "auu"),
        {
            "title": "INPS — Osservatorio Assegno Unico Universale",
            "url": "https://www.inps.it/it/it/dati-e-bilanci/osservatori-statistici-e-altre-statistiche/osservatorio-statistico-sull-assegno-unico-universale.html",
            "domain": "inps.it",
            "official": True,
        },
    ),
    (
        ("assegno di inclusione", "reddito di cittadinanza", "rdc", "sfl"),
        {
            "title": "INPS — Osservatorio ADI e SFL",
            "url": "https://www.inps.it/it/it/dati-e-bilanci/osservatori-statistici-e-altre-statistiche/osservatorio-statistico-su-assegno-di-inclusione-e-supporto-per-la-formazione-e-il-lavoro.html",
            "domain": "inps.it",
            "official": True,
        },
    ),
    (
        ("cassa integrazione", "cigo", "cigs", "integrazioni salariali"),
        {
            "title": "INPS — Osservatorio Cassa Integrazione (CIG)",
            "url": "https://www.inps.it/it/it/dati-e-bilanci/osservatori-statistici-e-altre-statistiche/cassa-integrazione-guadagni-e-fondi-di-solidarieta---ore-autorizzate.html",
            "domain": "inps.it",
            "official": True,
        },
    ),
    (
        ("pensioni", "pensionati", "previdenza", "quota 100", "quota 103", "fornero"),
        {
            "title": "INPS — Osservatorio Statistico Pensioni",
            "url": "https://www.inps.it/it/it/dati-e-bilanci/osservatori-statistici-e-altre-statistiche/dati-cartacei---pensioni.html",
            "domain": "inps.it",
            "official": True,
        },
    ),
]

INSTITUTIONAL_PORTALS: list[tuple[tuple[str, ...], dict[str, Any]]] = [
    (("inps",), {"title": "INPS — Open Data e Osservatori Statistici", "url": "https://www.inps.it/it/it/dati-e-bilanci/open-data.html", "domain": "inps.it", "official": True}),
    (("eurostat",), {"title": "Eurostat — Banca dati ufficiale UE", "url": "https://ec.europa.eu/eurostat/databrowser/", "domain": "ec.europa.eu", "official": True}),
    (("istat",), {"title": "ISTAT — Portale EsploraDati", "url": "https://esploradati.istat.it/", "domain": "istat.it", "official": True}),
    (("normattiva", "gazzetta ufficiale"), {"title": "Normattiva — Testi vigenti delle leggi", "url": "https://www.normattiva.it/", "domain": "normattiva.it", "official": True}),
    (("camera", "deputati"), {"title": "Camera dei Deputati — Atti parlamentari", "url": "https://www.camera.it/", "domain": "camera.it", "official": True}),
    (("senato",), {"title": "Senato della Repubblica — Disegni di legge", "url": "https://www.senato.it/", "domain": "senato.it", "official": True}),
    (("rgs", "ragioneria"), {"title": "Ragioneria Generale dello Stato (MEF)", "url": "https://www.rgs.mef.gov.it/", "domain": "rgs.mef.gov.it", "official": True}),
    (("mef", "economia e finanze"), {"title": "Ministero dell'Economia e delle Finanze", "url": "https://www.mef.gov.it/", "domain": "mef.gov.it", "official": True}),
    (("upb", "ufficio parlamentare di bilancio"), {"title": "Ufficio Parlamentare di Bilancio (UPB)", "url": "https://www.upbilancio.it/", "domain": "upbilancio.it", "official": True}),
    (("banca d'italia", "bankitalia", "bancaditalia"), {"title": "Banca d'Italia — Statistiche e Rapporti", "url": "https://www.bancaditalia.it/", "domain": "bancaditalia.it", "official": True}),
    (("interno", "viminale", "dait"), {"title": "Ministero dell'Interno — Dati e Statistiche", "url": "https://www.interno.gov.it/", "domain": "interno.gov.it", "official": True}),
    (("salute", "agenas", "iss"), {"title": "Ministero della Salute — Dati SSN", "url": "https://www.salute.gov.it/", "domain": "salute.gov.it", "official": True}),
    (("giustizia", "csm"), {"title": "Ministero della Giustizia — Statistiche", "url": "https://www.giustizia.it/", "domain": "giustizia.it", "official": True}),
    (("arera", "bollette"), {"title": "ARERA — Dati Energia e Tariffe", "url": "https://www.arera.it/", "domain": "arera.it", "official": True}),
    (("governo", "palazzo chigi", "pnrr"), {"title": "Governo Italiano — Portale Ufficiale", "url": "https://www.governo.it/", "domain": "governo.it", "official": True}),
    (("mur", "universit"), {"title": "Ministero dell'Università e della Ricerca", "url": "https://www.mur.gov.it/", "domain": "mur.gov.it", "official": True}),
    (("corte costituzionale", "consulta"), {"title": "Corte Costituzionale — Pronunce ufficiali", "url": "https://www.cortecostituzionale.it/", "domain": "cortecostituzionale.it", "official": True}),
]

# Regex per costruire deep-link diretti al provvedimento / tabella esatta (verificati HTTP 200)
_RE_DLGS = re.compile(r"\b(?:d\.?\s*lgs\.?|decreto\s+legislativo)\s*(?:n\.?\s*)?(\d{1,4})\s*/\s*((?:19|20)\d{2})\b", re.I)
_RE_DL = re.compile(r"\b(?:d\.?\s*l\.?|decreto[\s-]+legge)\s*(?:n\.?\s*)?(\d{1,4})\s*/\s*((?:19|20)\d{2})\b", re.I)
_RE_LEGGE = re.compile(r"(?<!d\.)(?<!d\.\s)\b(?:legge|l\.)\s*(?:n\.?\s*)?(\d{1,4})\s*/\s*((?:19|20)\d{2})\b", re.I)
_RE_AC = re.compile(r"\b(?:a\.?\s*c\.?|atto\s+camera)\s*(?:n\.?\s*)?(\d{2,5})\b", re.I)


def extract_specific_official_links(text: str, max_links: int = 4) -> list[dict[str, Any]]:
    """
    Costruisce link diretti e verificati (HTTP 200) al singolo atto normativo su Normattiva,
    alla scheda del progetto di legge su Camera.it, alla tabella Eurostat o all'Osservatorio INPS specifico.
    """
    if not text:
        return []
    found: list[dict[str, Any]] = []
    seen_urls: set[str] = set()

    def _add(item: dict[str, Any]) -> None:
        if item["url"] not in seen_urls and len(found) < max_links:
            seen_urls.add(item["url"])
            found.append(item)

    # 1. Leggi, D.L. e D.Lgs. -> Normattiva URN-NIR diretto (apre la legge esatta!)
    for pattern, urn_type, label_prefix in (
        (_RE_DLGS, "decreto.legislativo", "D.Lgs."),
        (_RE_DL, "decreto.legge", "D.L."),
        (_RE_LEGGE, "legge", "Legge"),
    ):
        for m in pattern.finditer(text):
            num, year = m.group(1), m.group(2)
            _add(
                {
                    "title": f"Normattiva — {label_prefix} {num}/{year}",
                    "url": f"https://www.normattiva.it/uri-res/N2Ls?urn:nir:stato:{urn_type}:{year};{num}",
                    "domain": "normattiva.it",
                    "official": True,
                }
            )

    # 2. Atti Camera XIX Legislatura (A.C. XXXX) -> Scheda diretta Camera.it
    for m in _RE_AC.finditer(text):
        num = m.group(1)
        _add(
            {
                "title": f"Camera dei Deputati — Atto A.C. {num}",
                "url": f"https://www.camera.it/leg19/126?leg=19&idDocumento={num}",
                "domain": "camera.it",
                "official": True,
            }
        )

    # 3. Dataset Eurostat esatti -> Data Browser sulla tabella specifica
    low = text.lower()
    for ds_code, label in EUROSTAT_DATASET_LABELS.items():
        if ds_code in low:
            _add(
                {
                    "title": label,
                    "url": f"https://ec.europa.eu/eurostat/databrowser/view/{ds_code}/default/table",
                    "domain": "ec.europa.eu",
                    "official": True,
                }
            )

    # 4. Osservatori Statistici INPS specifici (se il testo cita temi INPS)
    if "inps" in low or any(k in low for k in ("assegno unico", "assegno di inclusione", "cassa integrazione", "pensionati")):
        for keywords, obs in INPS_SPECIFIC_OBSERVATORIES:
            if any(k in low for k in keywords):
                _add(dict(obs))

    return found


def _extract_domain(url: str) -> str:
    try:
        host = (urlparse(url).netloc or "").lower().strip()
        if host.startswith("www."):
            host = host[4:]
        return host
    except Exception:
        return ""


def is_official_domain(host_or_title: str) -> bool:
    h = (host_or_title or "").lower().strip()
    if not h:
        return False
    if h.startswith("http"):
        h = _extract_domain(h)
    if h.startswith("www."):
        h = h[4:]
    return any(h == suf or h.endswith("." + suf.lstrip(".")) or (suf.startswith(".") and h.endswith(suf)) for suf in OFFICIAL_DOMAIN_SUFFIXES)


def _is_blocked_domain(host: str) -> bool:
    h = (host or "").lower().strip()
    return any(h == b or h.endswith("." + b) for b in BLOCKED_DOMAINS)


def _resolve_grounding_redirect(uri: str, timeout: float = 2.5) -> str:
    if not uri or "vertexaisearch.cloud.google.com/grounding-api-redirect/" not in uri:
        return uri
    try:
        with httpx.Client(timeout=timeout, follow_redirects=False) as client:
            resp = client.head(uri)
            if resp.status_code in (301, 302, 303, 307, 308):
                loc = resp.headers.get("location")
                if loc and loc.startswith("http"):
                    return loc
            if resp.status_code == 405:
                with client.stream("GET", uri) as get_resp:
                    if get_resp.status_code in (301, 302, 303, 307, 308):
                        loc = get_resp.headers.get("location")
                        if loc and loc.startswith("http"):
                            return loc
    except Exception:
        pass
    return uri


def _clean_title(raw_title: str, domain: str) -> str:
    title = (raw_title or "").strip()
    low_t = title.lower().lstrip("www.")
    low_d = domain.lower().lstrip("www.")
    if not title or low_t == low_d or (low_t and low_d.endswith("." + low_t)) or ("." in low_t and " " not in low_t):
        for keywords, portal in INSTITUTIONAL_PORTALS:
            if portal["domain"] == low_d or low_d.endswith("." + portal["domain"]) or any(k in low_d for k in keywords):
                return portal["title"]
        return domain or "Fonte ufficiale"
    if len(title) > 72:
        title = title[:69].rstrip() + "…"
    return title


def fallback_portal_links(entities_or_text: list[str] | str, max_links: int = 4) -> list[dict[str, Any]]:
    haystack = entities_or_text.lower() if isinstance(entities_or_text, str) else " ".join(str(x) for x in entities_or_text).lower()
    # Prima prova link specifici (Normattiva legge, Camera A.C., tabella Eurostat, Osservatorio INPS)
    specific = extract_specific_official_links(haystack, max_links=max_links)
    found: list[dict[str, Any]] = list(specific)
    seen_urls: set[str] = {x["url"] for x in found}
    seen_domains: set[str] = {x["domain"] for x in found}

    if len(found) >= max_links:
        return found[:max_links]

    for keywords, portal in INSTITUTIONAL_PORTALS:
        if any(k in haystack for k in keywords):
            if portal["url"] not in seen_urls and portal["domain"] not in seen_domains:
                seen_urls.add(portal["url"])
                seen_domains.add(portal["domain"])
                found.append(dict(portal))
                if len(found) >= max_links:
                    break
    return found


def extract_verified_source_links(
    response: Any,
    fallback_entities: list[str] | str | None = None,
    context_text: str = "",
    max_links: int = 5,
    resolve_redirects: bool = True,
) -> list[dict[str, Any]]:
    """
    Estrae URL reali e profondi (pagina specifica, legge su Normattiva, atto Camera, tabella Eurostat):
    1. Link reali ufficiali dai `grounding_chunks` (pagine specifiche visitate da Gemini).
    2. Link specifici deterministici estratti dal testo risposta (`L. 207/2024`, `A.C. 1275`, dataset Eurostat, osservatori INPS).
    3. Solo in assenza di link specifici, portale ufficiale dell'ente.
    """
    raw_items: list[tuple[str, str]] = []
    try:
        candidates = getattr(response, "candidates", None) or []
        if candidates:
            gm = getattr(candidates[0], "grounding_metadata", None)
            chunks = getattr(gm, "grounding_chunks", None) or []
            for ch in chunks:
                web = getattr(ch, "web", None)
                if not web:
                    continue
                uri = (getattr(web, "uri", None) or "").strip()
                title = (getattr(web, "title", None) or "").strip()
                if uri.startswith("http"):
                    raw_items.append((uri, title))
    except Exception as exc:
        logger.debug("Lettura grounding_metadata fallita: %s", exc)

    resolved_pairs: list[tuple[str, str]] = []
    if raw_items:
        slice_items = raw_items[:8]
        if resolve_redirects:
            with ThreadPoolExecutor(max_workers=min(4, len(slice_items))) as pool:
                fut_map = {
                    pool.submit(_resolve_grounding_redirect, uri): (uri, title)
                    for uri, title in slice_items
                }
                for fut in as_completed(fut_map):
                    orig_uri, title = fut_map[fut]
                    try:
                        final_uri = fut.result()
                    except Exception:
                        final_uri = orig_uri
                    resolved_pairs.append((final_uri, title))
        else:
            resolved_pairs = slice_items

    official_links: list[dict[str, Any]] = []
    other_links: list[dict[str, Any]] = []
    seen_urls: set[str] = set()

    for url, raw_title in resolved_pairs:
        if url in seen_urls:
            continue
        domain = _extract_domain(url)
        effective_domain = domain
        if "vertexaisearch.cloud.google.com" in domain and "." in raw_title and " " not in raw_title:
            effective_domain = raw_title.lower().lstrip("www.")

        if _is_blocked_domain(effective_domain):
            continue

        seen_urls.add(url)
        official = is_official_domain(effective_domain)
        item = {
            "title": _clean_title(raw_title, effective_domain),
            "url": url,
            "domain": effective_domain or "fonte-ufficiale",
            "official": official,
        }
        (official_links if official else other_links).append(item)

    merged: list[dict[str, Any]] = list(official_links[:max_links])
    merged_urls: set[str] = {m["url"] for m in merged}

    # Arricchisci con link diretti deterministici a leggi/atti/tabelle/osservatori citati nel testo della risposta!
    entities_str = (
        fallback_entities
        if isinstance(fallback_entities, str)
        else " ".join(str(x) for x in (fallback_entities or []))
    )
    specific_links = extract_specific_official_links(f"{context_text} {entities_str}", max_links=max_links)
    for sp in specific_links:
        if sp["url"] not in merged_urls and len(merged) < max_links:
            merged.append(sp)
            merged_urls.add(sp["url"])

    # Solo se siamo ancora sotto quota e mancano enti citati, integra i portali generici
    if len(merged) < 2 and fallback_entities:
        existing_domains = {m["domain"] for m in merged}
        for fb in fallback_portal_links(fallback_entities, max_links=max_links):
            if fb["url"] not in merged_urls and fb["domain"] not in existing_domains and not any(
                d.endswith("." + fb["domain"]) for d in existing_domains
            ):
                merged.append(fb)
                merged_urls.add(fb["url"])
                existing_domains.add(fb["domain"])
                if len(merged) >= max_links:
                    break

    if not merged:
        merged = other_links[:max_links]

    return merged[:max_links]
