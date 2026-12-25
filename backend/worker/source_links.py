"""
Estrattore di URL verificati e SPECIFICI per `polifact-worker`.
Priorità per ciascuna card (`claim.source.url`):
  1. Link profondo reale dai `grounding_chunks` con migliore affinità testuale/dominio per quella card.
  2. Link deterministico alla singola legge (`Normattiva` URN-NIR), Atto Camera (`A.C.`), tabella `Eurostat` o Osservatorio `INPS` specifico.
  3. Solo come ultima risorsa, il portale ufficiale dell'ente.
"""
from __future__ import annotations

import logging
import re
from concurrent.futures import ThreadPoolExecutor, as_completed
from typing import Any
from urllib.parse import urlparse

import httpx

logger = logging.getLogger("polifact.worker.sources")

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
    "agcm.it",
    "cnel.it",
    "iss.it",
    "giustizia.it",
    "ec.europa.eu",
    "europa.eu",
    "ecb.europa.eu",
    "europarl.europa.eu",
    "consilium.europa.eu",
    "oecd.org",
    "imf.org",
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
    (("assegno unico", "auu"), {"title": "INPS — Osservatorio Assegno Unico Universale", "url": "https://www.inps.it/it/it/dati-e-bilanci/osservatori-statistici-e-altre-statistiche/osservatorio-statistico-sull-assegno-unico-universale.html", "domain": "inps.it", "official": True}),
    (("assegno di inclusione", "reddito di cittadinanza", "rdc", "sfl"), {"title": "INPS — Osservatorio ADI e SFL", "url": "https://www.inps.it/it/it/dati-e-bilanci/osservatori-statistici-e-altre-statistiche/osservatorio-statistico-su-assegno-di-inclusione-e-supporto-per-la-formazione-e-il-lavoro.html", "domain": "inps.it", "official": True}),
    (("cassa integrazione", "cigo", "cigs", "integrazioni salariali"), {"title": "INPS — Osservatorio Cassa Integrazione (CIG)", "url": "https://www.inps.it/it/it/dati-e-bilanci/osservatori-statistici-e-altre-statistiche/cassa-integrazione-guadagni-e-fondi-di-solidarieta---ore-autorizzate.html", "domain": "inps.it", "official": True}),
    (("pensioni", "pensionati", "previdenza", "stranieri", "quota 100", "quota 103", "fornero"), {"title": "INPS — Osservatorio Statistico Pensioni", "url": "https://www.inps.it/it/it/dati-e-bilanci/osservatori-statistici-e-altre-statistiche/dati-cartacei---pensioni.html", "domain": "inps.it", "official": True}),
]

INSTITUTIONAL_PORTALS: list[tuple[tuple[str, ...], dict[str, Any]]] = [
    (("inps",), {"title": "INPS — Open Data e Osservatori Statistici", "url": "https://www.inps.it/it/it/dati-e-bilanci/open-data.html", "domain": "inps.it", "official": True}),
    (("eurostat",), {"title": "Eurostat — Banca dati ufficiale UE", "url": "https://ec.europa.eu/eurostat/databrowser/", "domain": "ec.europa.eu", "official": True}),
    (("istat",), {"title": "ISTAT — Portale EsploraDati", "url": "https://esploradati.istat.it/", "domain": "istat.it", "official": True}),
    (("normattiva", "gazzetta", "legge", "decreto"), {"title": "Normattiva — Leggi vigenti", "url": "https://www.normattiva.it/", "domain": "normattiva.it", "official": True}),
    (("camera", "deputati"), {"title": "Camera dei Deputati", "url": "https://www.camera.it/", "domain": "camera.it", "official": True}),
    (("senato",), {"title": "Senato della Repubblica", "url": "https://www.senato.it/", "domain": "senato.it", "official": True}),
    (("rgs", "ragioneria"), {"title": "Ragioneria Generale dello Stato", "url": "https://www.rgs.mef.gov.it/", "domain": "rgs.mef.gov.it", "official": True}),
    (("mef", "economia"), {"title": "Ministero dell'Economia e delle Finanze", "url": "https://www.mef.gov.it/", "domain": "mef.gov.it", "official": True}),
    (("upb", "ufficio parlamentare"), {"title": "Ufficio Parlamentare di Bilancio", "url": "https://www.upbilancio.it/", "domain": "upbilancio.it", "official": True}),
    (("banca d'italia", "bankitalia"), {"title": "Banca d'Italia", "url": "https://www.bancaditalia.it/", "domain": "bancaditalia.it", "official": True}),
    (("interno", "viminale"), {"title": "Ministero dell'Interno", "url": "https://www.interno.gov.it/", "domain": "interno.gov.it", "official": True}),
    (("salute", "agenas", "iss"), {"title": "Ministero della Salute", "url": "https://www.salute.gov.it/", "domain": "salute.gov.it", "official": True}),
    (("giustizia", "csm"), {"title": "Ministero della Giustizia", "url": "https://www.giustizia.it/", "domain": "giustizia.it", "official": True}),
    (("arera",), {"title": "ARERA — Energia e Bollette", "url": "https://www.arera.it/", "domain": "arera.it", "official": True}),
    (("governo", "pnrr"), {"title": "Governo Italiano", "url": "https://www.governo.it/", "domain": "governo.it", "official": True}),
    (("corte costituzionale",), {"title": "Corte Costituzionale", "url": "https://www.cortecostituzionale.it/", "domain": "cortecostituzionale.it", "official": True}),
]

_RE_DLGS = re.compile(r"\b(?:d\.?\s*lgs\.?|decreto\s+legislativo)\s*(?:n\.?\s*)?(\d{1,4})\s*/\s*((?:19|20)\d{2})\b", re.I)
_RE_DL = re.compile(r"\b(?:d\.?\s*l\.?|decreto[\s-]+legge)\s*(?:n\.?\s*)?(\d{1,4})\s*/\s*((?:19|20)\d{2})\b", re.I)
_RE_LEGGE = re.compile(r"(?<!d\.)(?<!d\.\s)\b(?:legge|l\.)\s*(?:n\.?\s*)?(\d{1,4})\s*/\s*((?:19|20)\d{2})\b", re.I)
_RE_AC = re.compile(r"\b(?:a\.?\s*c\.?|atto\s+camera)\s*(?:n\.?\s*)?(\d{2,5})\b", re.I)


def extract_specific_link_for_text(text: str) -> dict[str, Any] | None:
    if not text:
        return None
    for pattern, urn_type, label_prefix in (
        (_RE_DLGS, "decreto.legislativo", "D.Lgs."),
        (_RE_DL, "decreto.legge", "D.L."),
        (_RE_LEGGE, "legge", "Legge"),
    ):
        m = pattern.search(text)
        if m:
            num, year = m.group(1), m.group(2)
            return {
                "title": f"Normattiva — {label_prefix} {num}/{year}",
                "url": f"https://www.normattiva.it/uri-res/N2Ls?urn:nir:stato:{urn_type}:{year};{num}",
                "domain": "normattiva.it",
                "official": True,
            }
    m_ac = _RE_AC.search(text)
    if m_ac:
        num = m_ac.group(1)
        return {
            "title": f"Camera dei Deputati — Atto A.C. {num}",
            "url": f"https://www.camera.it/leg19/126?leg=19&idDocumento={num}",
            "domain": "camera.it",
            "official": True,
        }
    low = text.lower()
    for ds_code, label in EUROSTAT_DATASET_LABELS.items():
        if ds_code in low:
            return {
                "title": label,
                "url": f"https://ec.europa.eu/eurostat/databrowser/view/{ds_code}/default/table",
                "domain": "ec.europa.eu",
                "official": True,
            }
    if "inps" in low:
        for keywords, obs in INPS_SPECIFIC_OBSERVATORIES:
            if any(k in low for k in keywords):
                return dict(obs)
    return None


def _extract_domain(url: str) -> str:
    try:
        host = (urlparse(url).netloc or "").lower().strip()
        return host[4:] if host.startswith("www.") else host
    except Exception:
        return ""


def _is_official(host: str) -> bool:
    h = (host or "").lower().strip()
    if h.startswith("www."):
        h = h[4:]
    return any(h == suf or h.endswith("." + suf.lstrip(".")) or (suf.startswith(".") and h.endswith(suf)) for suf in OFFICIAL_DOMAIN_SUFFIXES)


def _is_blocked(host: str) -> bool:
    h = (host or "").lower().strip()
    return any(h == b or h.endswith("." + b) for b in BLOCKED_DOMAINS)


def _resolve_redirect(uri: str, timeout: float = 2.5) -> str:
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
    return (title[:69].rstrip() + "…") if len(title) > 72 else title


def portal_for_entity(entity_text: str) -> dict[str, Any] | None:
    low = (entity_text or "").lower()
    for keywords, portal in INSTITUTIONAL_PORTALS:
        if any(k in low for k in keywords):
            return dict(portal)
    return None


def extract_verified_source_links(response: Any, max_links: int = 8) -> list[dict[str, Any]]:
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
        logger.debug("grounding_metadata non disponibile: %s", exc)

    resolved: list[tuple[str, str]] = []
    if raw_items:
        subset = raw_items[:10]
        with ThreadPoolExecutor(max_workers=min(4, len(subset))) as pool:
            fut_map = {pool.submit(_resolve_redirect, uri): (uri, title) for uri, title in subset}
            for fut in as_completed(fut_map):
                orig_uri, title = fut_map[fut]
                try:
                    resolved.append((fut.result(), title))
                except Exception:
                    resolved.append((orig_uri, title))

    official_links: list[dict[str, Any]] = []
    other_links: list[dict[str, Any]] = []
    seen: set[str] = set()
    for url, raw_title in resolved:
        if url in seen:
            continue
        domain = _extract_domain(url)
        eff_domain = domain
        if "vertexaisearch.cloud.google.com" in domain and "." in raw_title and " " not in raw_title:
            eff_domain = raw_title.lower().lstrip("www.")
        if _is_blocked(eff_domain):
            continue
        seen.add(url)
        is_off = _is_official(eff_domain)
        item = {
            "title": _clean_title(raw_title, eff_domain),
            "url": url,
            "domain": eff_domain or "fonte-ufficiale",
            "official": is_off,
        }
        (official_links if is_off else other_links).append(item)

    return official_links[:max_links] if official_links else other_links[:max_links]


def _score_link_for_claim(link: dict[str, Any], claim_text: str, target_domain: str) -> int:
    score = 0
    d = (link.get("domain") or "").lower()
    url_low = (link.get("url") or "").lower()
    title_low = (link.get("title") or "").lower()
    if target_domain and (d == target_domain or d.endswith("." + target_domain) or target_domain in d):
        score += 5
    # Premia pagine profonde (non homepage "/")
    path = urlparse(url_low).path.strip("/")
    if len(path) > 8:
        score += 2
    # Parole chiave condivise tra claim e URL/titolo
    words = {w for w in re.findall(r"[a-zàèéìòù]{5,}", claim_text.lower())}
    for w in words:
        if w in url_low or w in title_low:
            score += 2
    return score


def attach_verified_urls_to_claims(
    claims: list[dict[str, Any]],
    grounded_links: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    """
    Associa a ciascuna card `claim.source` il link SPECIFICO più pertinente:
    1. Miglior pagina profonda nei `grounded_links` (per affinità dominio + parole chiave).
    2. Link deterministico specifico (Legge su Normattiva, A.C. Camera, tabella Eurostat, Osservatorio INPS).
    3. Solo se assenti entrambi, portale ufficiale dell'ente.
    """
    all_links: list[dict[str, Any]] = list(grounded_links)
    seen_urls: set[str] = {x["url"] for x in all_links if x.get("url")}

    for claim in claims:
        src = claim.get("source")
        if not isinstance(src, dict):
            continue
        entity = str(src.get("entity") or "")
        doc_title = str(src.get("doc") or "")
        code = str(src.get("code") or "")
        excerpt = str(src.get("excerpt") or "")
        combined_text = f"{entity} {doc_title} {code} {excerpt} {claim.get('summary') or ''}"

        portal = portal_for_entity(f"{entity} {doc_title}")
        target_domain = portal["domain"] if portal else ""

        # 1. Link specifico deterministico (es. Legge 14/2024 su Normattiva, tabella Eurostat earn_nt_net, Osservatorio INPS)
        specific = extract_specific_link_for_text(combined_text)

        # 2. Miglior link profondo dai grounded_links reali
        best_grounded: dict[str, Any] | None = None
        best_score = 0
        for lnk in grounded_links:
            if not lnk.get("official"):
                continue
            sc = _score_link_for_claim(lnk, combined_text, target_domain)
            if sc > best_score:
                best_score = sc
                best_grounded = lnk

        # Se abbiamo un link profondo Grounding sullo stesso ente/tema (score >= 7), vince lui;
        # altrimenti usa il link specifico deterministico (Legge/Eurostat/INPS); altrimenti miglior grounded / portale.
        if best_grounded and best_score >= 7:
            matched = best_grounded
        elif specific:
            matched = specific
        elif best_grounded and best_score >= 5:
            matched = best_grounded
        elif portal:
            matched = portal
        elif best_grounded:
            matched = best_grounded
        else:
            matched = None

        if matched:
            src["url"] = matched["url"]
            src["domain"] = matched.get("domain") or _extract_domain(matched["url"])
            if matched["url"] not in seen_urls:
                seen_urls.add(matched["url"])
                all_links.append(matched)

    return all_links[:6]
