"""
Connettore Open Data INPS (IODL 2.0, https://opendata.inps.it & https://www.dati.gov.it).

Scarica dataset ufficiali INPS in formato CSV (gratuiti, senza API key):
  1. Bilancio INPS per Missioni e Programmi (2024 vs 2025): spesa pensioni privato/pubblico/autonomi,
     invalidità civile, sostegno famiglia, disoccupazione (NASpI), CIG, incentivi all'occupazione.
  2. Conto Economico INPS 2025: entrate da contributi previdenziali.
  3. Integrazioni Salariali (CIGO/CIGS/FIS) 2024 vs 2025: lavoratori coinvolti.
  4. Assegno Unico e Universale (2022–2024): nuclei, figli e importi totali erogati.
  5. Serie storica Reddito e Pensione di Cittadinanza (2019–2023): nuclei, beneficiari e importi.

Salva i risultati su Firestore:
  - `inps_indicators/*` (usati dal motore Q&A / Follow-up nel contesto ufficiale + link verificati)
  - `custom_topics_catalog/pensioni` (metriche reali INPS 2025)
  - `custom_topics_catalog/lavoro_inps` (nuovo dossier: Lavoro, CIG & Sussidi INPS)

Uso:
  python scripts/seed_inps_data.py --dry-run
  python scripts/seed_inps_data.py
"""
from __future__ import annotations

import argparse
import csv
import io
import sys
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import httpx

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

INPS_URLS = {
    "missioni_2025": "https://opendata.inps.it/download/dataset/fileod_2026/bc/inpsod_missioni_programmi_2025.csv",
    "conto_economico_2025": "https://opendata.inps.it/download/dataset/fileod_2026/bc/inpsod_conto_economico_2025.csv",
    "cig_lav_2025": "https://opendata.inps.it/download/dataset/fileod_2026/as/inpsod_integrazionisalariali_lavoratori_2025.csv",
    "cig_lav_2024": "https://opendata.inps.it/download/dataset/fileod_2026/as/inpsod_integrazionisalariali_lavoratori_2024.csv",
    "assegno_unico": "https://opendata.inps.it/download/dataset/migr2024/dataset_6008.csv",
    "rdc_storico": "https://opendata.inps.it/download/dataset/migr2023/dataset_5846.csv",
}

INPS_PORTAL_LINKS = {
    "open_data": "https://www.inps.it/it/it/dati-e-bilanci/open-data.html",
    "osservatori": "https://www.inps.it/it/it/dati-e-bilanci/osservatori-statistici-e-altre-statistiche.html",
    "pensioni": "https://www.inps.it/it/it/dati-e-bilanci/osservatori-statistici-e-altre-statistiche/dati-cartacei---pensioni.html",
    "assegno_unico": "https://www.inps.it/it/it/dati-e-bilanci/osservatori-statistici-e-altre-statistiche/osservatorio-statistico-sull-assegno-unico-universale.html",
    "adi_rdc": "https://www.inps.it/it/it/dati-e-bilanci/osservatori-statistici-e-altre-statistiche/osservatorio-statistico-su-assegno-di-inclusione-e-supporto-per-la-formazione-e-il-lavoro.html",
    "cig": "https://www.inps.it/it/it/dati-e-bilanci/osservatori-statistici-e-altre-statistiche/cassa-integrazione-guadagni-e-fondi-di-solidarieta---ore-autorizzate.html",
}


def _parse_it_float(raw: Any) -> float:
    if raw is None:
        return 0.0
    s = str(raw).strip().replace('"', "")
    if not s:
        return 0.0
    if "," in s and "." in s:
        s = s.replace(".", "").replace(",", ".")
    elif "," in s:
        s = s.replace(",", ".")
    try:
        return float(s)
    except ValueError:
        return 0.0


def _fmt_mld(eur: float) -> str:
    return f"€{eur / 1_000_000_000:.1f} mld".replace(".", ",")


def _fmt_int(val: int | float) -> str:
    return f"{int(round(val)):,}".replace(",", ".")


def _fmt_pct_delta(curr: float, prev: float) -> str:
    if prev <= 0:
        return "Rendiconto 2025"
    pct = ((curr - prev) / prev) * 100.0
    sign = "+" if pct >= 0 else ""
    return f"{sign}{pct:.1f}% vs 2024".replace(".", ",")


def _fetch_csv(client: httpx.Client, url: str, delimiter: str = ";") -> list[dict[str, str]]:
    resp = client.get(url)
    resp.raise_for_status()
    text = resp.content.decode("utf-8-sig", errors="replace")
    reader = csv.DictReader(io.StringIO(text), delimiter=delimiter)
    return [row for row in reader if row]


def _aggregate_missioni(rows: list[dict[str, str]]) -> dict[str, float]:
    buckets: dict[str, float] = defaultdict(float)
    for row in rows:
        prog = (row.get("Programma") or "").strip()
        missione = (row.get("Missione") or "").strip()
        comp = _parse_it_float(row.get("Competenza"))
        if missione.startswith("1 -"):
            buckets["previdenza_totale"] += comp
        if prog.startswith("1.1"):
            buckets["pensioni_privato"] += comp
        elif prog.startswith("1.2"):
            buckets["pensioni_pubblico"] += comp
        elif prog.startswith("1.3"):
            buckets["pensioni_autonomi"] += comp
        elif prog.startswith("1.4"):
            buckets["pensioni_stato"] += comp
        elif prog.startswith("2.1"):
            buckets["invalidi_civili"] += comp
        elif prog.startswith("2.2"):
            buckets["assegni_sociali"] += comp
        elif prog.startswith("2.3"):
            buckets["sostegno_famiglia"] += comp
        elif prog.startswith("2.4"):
            buckets["maternita_congedi"] += comp
        elif prog.startswith("3.1"):
            buckets["disoccupazione_naspi"] += comp
        elif prog.startswith("3.2"):
            buckets["cig_spesa"] += comp
        elif prog.startswith("3.4"):
            buckets["incentivi_occupazione"] += comp
    return dict(buckets)


def _aggregate_conto_economico(rows: list[dict[str, str]]) -> dict[str, float]:
    out: dict[str, float] = {
        "contributi_lordi_2025": 0.0,
        "contributi_lordi_2024": 0.0,
        "proventi_netti_2025": 0.0,
        "proventi_netti_2024": 0.0,
    }
    for row in rows:
        yr = (row.get("Anno") or "").strip()
        cod = (row.get("Codice_conto") or "").strip()
        desc = (row.get("Denominazione_conto") or "").lower()
        imp = _parse_it_float(row.get("Importo"))
        if cod == "A.01" and "aliquote contributive a carico" in desc:
            if yr == "2025":
                out["contributi_lordi_2025"] += imp
            elif yr == "2024":
                out["contributi_lordi_2024"] += imp
        elif cod == "A.01" and desc.startswith("totale proventi e corrispettivi"):
            if yr == "2025":
                out["proventi_netti_2025"] = imp
            elif yr == "2024":
                out["proventi_netti_2024"] = imp
    return out


def _aggregate_cig_lavoratori(rows: list[dict[str, str]]) -> dict[str, Any]:
    by_type: dict[str, int] = defaultdict(int)
    by_month: dict[str, int] = defaultdict(int)
    for row in rows:
        t = (row.get("Tipo_intervento") or "Altro").strip()
        m = (row.get("Mese") or "").strip()
        n = int(round(_parse_it_float(row.get("Numero_lavoratori"))))
        by_type[t] += n
        if m:
            by_month[m] += n
    months = len(by_month) or 1
    avg_monthly_workers = round(sum(by_month.values()) / months)
    return {
        "mesi_rilevati": months,
        "media_mensile_lavoratori": avg_monthly_workers,
        "somma_mensilita_lavoratori": sum(by_type.values()),
        "per_tipo": dict(by_type),
    }


def _aggregate_assegno_unico(rows: list[dict[str, str]]) -> dict[str, dict[str, Any]]:
    by_year: dict[str, dict[str, float]] = defaultdict(lambda: defaultdict(float))
    for row in rows:
        yr = (row.get("Anno") or "").strip()
        if not yr:
            continue
        by_year[yr]["nuclei"] += _parse_it_float(row.get("numero_nuclei"))
        by_year[yr]["figli_mensilita"] += _parse_it_float(row.get("numero_figli"))
        by_year[yr]["importo_totale_eur"] += _parse_it_float(row.get("somma_importi"))
        by_year[yr]["somma_mesi"] += _parse_it_float(row.get("somma_mesi"))
    out: dict[str, dict[str, Any]] = {}
    for yr, vals in sorted(by_year.items()):
        avg_monthly = vals["importo_totale_eur"] / vals["somma_mesi"] if vals["somma_mesi"] > 0 else 0.0
        out[yr] = {
            "nuclei": int(round(vals["nuclei"])),
            "importo_totale_eur": round(vals["importo_totale_eur"], 2),
            "importo_totale_fmt": _fmt_mld(vals["importo_totale_eur"]),
            "importo_medio_mensile_nucleo_eur": round(avg_monthly, 1),
        }
    return out


def _aggregate_rdc(rows: list[dict[str, str]]) -> dict[str, dict[str, Any]]:
    by_year: dict[str, dict[str, float]] = defaultdict(lambda: defaultdict(float))
    for row in rows:
        yr = (row.get("Anno") or "").strip()
        if not yr:
            continue
        by_year[yr]["nuclei"] += _parse_it_float(row.get("Numero_nuclei"))
        by_year[yr]["persone"] += _parse_it_float(row.get("Numero_persone_coinvolte"))
        by_year[yr]["spesa_eur"] += _parse_it_float(row.get("Classe_importo"))
    out: dict[str, dict[str, Any]] = {}
    for yr, vals in sorted(by_year.items()):
        out[yr] = {
            "nuclei": int(round(vals["nuclei"])),
            "persone_coinvolte": int(round(vals["persone"])),
            "spesa_totale_eur": round(vals["spesa_eur"], 2),
            "spesa_totale_fmt": _fmt_mld(vals["spesa_eur"]),
        }
    return out


def fetch_all_inps_data() -> dict[str, Any]:
    with httpx.Client(timeout=25.0, follow_redirects=True) as client:
        print("-> Scarico Bilancio INPS Missioni & Programmi 2025...")
        m25 = _aggregate_missioni(_fetch_csv(client, INPS_URLS["missioni_2025"], ";"))

        print("-> Scarico Conto Economico INPS (2024 e 2025)...")
        ce = _aggregate_conto_economico(_fetch_csv(client, INPS_URLS["conto_economico_2025"], ";"))

        print("-> Scarico Integrazioni Salariali (CIG) 2024 e 2025...")
        cig25 = _aggregate_cig_lavoratori(_fetch_csv(client, INPS_URLS["cig_lav_2025"], ";"))
        cig24 = _aggregate_cig_lavoratori(_fetch_csv(client, INPS_URLS["cig_lav_2024"], ";"))

        print("-> Scarico Assegno Unico Universale (2022–2024)...")
        auu = _aggregate_assegno_unico(_fetch_csv(client, INPS_URLS["assegno_unico"], ","))

        print("-> Scarico Storico Reddito & Pensione di Cittadinanza (2019–2023)...")
        rdc = _aggregate_rdc(_fetch_csv(client, INPS_URLS["rdc_storico"], ","))

    return {
        "missioni_2025": m25,
        "conto_economico": ce,
        "cig_2025": cig25,
        "cig_2024": cig24,
        "assegno_unico": auu,
        "rdc_storico": rdc,
    }


def build_inps_documents(raw: dict[str, Any]) -> tuple[list[dict[str, Any]], dict[str, dict[str, Any]]]:
    now_str = datetime.now(timezone.utc).strftime("%d/%m/%Y")
    m25 = raw["missioni_2025"]
    ce = raw["conto_economico"]
    cig25 = raw["cig_2025"]
    cig24 = raw["cig_2024"]
    auu = raw["assegno_unico"]
    rdc = raw["rdc_storico"]

    prev_tot = m25.get("previdenza_totale", 0.0)
    p_priv = m25.get("pensioni_privato", 0.0)
    p_pub = m25.get("pensioni_pubblico", 0.0)
    p_aut = m25.get("pensioni_autonomi", 0.0)
    p_stato = m25.get("pensioni_stato", 0.0)
    contrib_25 = ce.get("contributi_lordi_2025", 0.0)
    contrib_24 = ce.get("contributi_lordi_2024", 0.0)
    contrib_delta = _fmt_pct_delta(contrib_25, contrib_24)

    naspi_25 = m25.get("disoccupazione_naspi", 0.0)
    cig_spesa_25 = m25.get("cig_spesa", 0.0)
    incentivi_25 = m25.get("incentivi_occupazione", 0.0)

    fam_25 = m25.get("sostegno_famiglia", 0.0)
    inv_25 = m25.get("invalidi_civili", 0.0)
    ass_soc_25 = m25.get("assegni_sociali", 0.0)

    auu_2023 = auu.get("2023", {})
    auu_2024 = auu.get("2024", {})
    rdc_2021 = rdc.get("2021", {})
    rdc_2022 = rdc.get("2022", {})
    rdc_2023 = rdc.get("2023", {})

    cig_delta = _fmt_pct_delta(cig25["media_mensile_lavoratori"], cig24["media_mensile_lavoratori"])

    indicators: list[dict[str, Any]] = [
        {
            "id": "pensioni_bilancio_inps",
            "entity": "INPS",
            "area": "Pensioni e Previdenza",
            "year": "2025",
            "title": "Rendiconto INPS 2025 — Spesa Previdenziale e Contributi",
            "summary": (
                f"Nel Rendiconto INPS 2025 la missione Politiche previdenziali ammonta a {_fmt_mld(prev_tot)}: "
                f"{_fmt_mld(p_priv)} per pensioni lavoratori dipendenti privati, {_fmt_mld(p_pub)} per dipendenti pubblici, "
                f"{_fmt_mld(p_aut)} per lavoratori autonomi e {_fmt_mld(p_stato)} di spesa pensionistica a carico dello Stato. "
                f"I contributi previdenziali lordi incassati nel 2025 sono pari a {_fmt_mld(contrib_25)} ({contrib_delta} rispetto a {_fmt_mld(contrib_24)} nel 2024)."
            ),
            "metrics": {
                "previdenza_totale_2025": _fmt_mld(prev_tot),
                "pensioni_privato_2025": _fmt_mld(p_priv),
                "pensioni_pubblico_2025": _fmt_mld(p_pub),
                "pensioni_autonomi_2025": _fmt_mld(p_aut),
                "spesa_pensionistica_stato_2025": _fmt_mld(p_stato),
                "contributi_lordi_2025": _fmt_mld(contrib_25),
                "contributi_lordi_2024": _fmt_mld(contrib_24),
                "contributi_delta_2025": contrib_delta,
            },
            "sourceUrl": INPS_PORTAL_LINKS["open_data"],
            "datasetUrl": INPS_URLS["missioni_2025"],
            "updatedAt": now_str,
        },
        {
            "id": "lavoro_ammortizzatori_inps",
            "entity": "INPS",
            "area": "Lavoro, NASpI e Cassa Integrazione",
            "year": "2025",
            "title": "INPS 2025 — Disoccupazione (NASpI), Cassa Integrazione e Incentivi",
            "summary": (
                f"Nel Rendiconto INPS 2025 la spesa per disoccupazione e mobilità (NASpI) vale {_fmt_mld(naspi_25)}, "
                f"la Cassa Integrazione (CIGO/CIGS) {_fmt_mld(cig_spesa_25)} e gli incentivi all'occupazione/decontribuzioni {_fmt_mld(incentivi_25)}. "
                f"I lavoratori in integrazione salariale (dataset mensile INPS) sono in media {_fmt_int(cig25['media_mensile_lavoratori'])}/mese nel 2025 "
                f"contro {_fmt_int(cig24['media_mensile_lavoratori'])}/mese nel 2024 ({cig_delta})."
            ),
            "metrics": {
                "spesa_disoccupazione_naspi_2025": _fmt_mld(naspi_25),
                "spesa_cig_2025": _fmt_mld(cig_spesa_25),
                "incentivi_occupazione_2025": _fmt_mld(incentivi_25),
                "cig_lavoratori_media_mese_2025": cig25["media_mensile_lavoratori"],
                "cig_lavoratori_media_mese_2024": cig24["media_mensile_lavoratori"],
                "cig_lavoratori_delta": cig_delta,
            },
            "sourceUrl": INPS_PORTAL_LINKS["cig"],
            "datasetUrl": INPS_URLS["cig_lav_2025"],
            "updatedAt": now_str,
        },
        {
            "id": "famiglia_assegno_unico_inps",
            "entity": "INPS",
            "area": "Famiglia, Assegno Unico e Invalidità",
            "year": "2023–2025",
            "title": "INPS — Assegno Unico Universale, Sostegno Famiglia e Invalidità Civile",
            "summary": (
                f"Nel Rendiconto INPS 2025 la missione Sostegno alla famiglia vale {_fmt_mld(fam_25)}, "
                f"gli assegni/indennità per invalidi civili {_fmt_mld(inv_25)} e gli assegni sociali {_fmt_mld(ass_soc_25)}. "
                f"Nel dataset Open Data Assegno Unico: nel 2023 (anno intero) {_fmt_int(auu_2023.get('nuclei', 0))} nuclei "
                f"per {auu_2023.get('importo_totale_fmt', 'N/D')} (media ~€{round(auu_2023.get('importo_medio_mensile_nucleo_eur', 0))}/mese); "
                f"nel 2024 (rilevazione parziale) {_fmt_int(auu_2024.get('nuclei', 0))} nuclei con media salita a ~€{round(auu_2024.get('importo_medio_mensile_nucleo_eur', 0))}/mese."
            ),
            "metrics": {
                "sostegno_famiglia_2025": _fmt_mld(fam_25),
                "invalidi_civili_2025": _fmt_mld(inv_25),
                "assegni_sociali_2025": _fmt_mld(ass_soc_25),
                "assegno_unico_serie": auu,
            },
            "sourceUrl": INPS_PORTAL_LINKS["assegno_unico"],
            "datasetUrl": INPS_URLS["assegno_unico"],
            "updatedAt": now_str,
        },
        {
            "id": "welfare_storico_rdc_inps",
            "entity": "INPS",
            "area": "Welfare, Reddito di Cittadinanza e ADI",
            "year": "2019–2023",
            "title": "INPS Open Data — Serie Storica Reddito e Pensione di Cittadinanza (2019–2023)",
            "summary": (
                f"Prima della sostituzione con l'Assegno di Inclusione (gennaio 2024), il dataset INPS registra il picco nel 2021 "
                f"con {_fmt_int(rdc_2021.get('nuclei', 0))} nuclei ({_fmt_int(rdc_2021.get('persone_coinvolte', 0))} persone, {rdc_2021.get('spesa_totale_fmt', 'N/D')}), "
                f"{_fmt_int(rdc_2022.get('nuclei', 0))} nuclei nel 2022 ({rdc_2022.get('spesa_totale_fmt', 'N/D')}) "
                f"e {_fmt_int(rdc_2023.get('nuclei', 0))} nuclei nel 2023 (anno di chiusura progressiva della misura)."
            ),
            "metrics": {"rdc_serie_2019_2023": rdc},
            "sourceUrl": INPS_PORTAL_LINKS["adi_rdc"],
            "datasetUrl": INPS_URLS["rdc_storico"],
            "updatedAt": now_str,
        },
    ]

    topic_patches: dict[str, dict[str, Any]] = {
        "pensioni": {
            "id": "pensioni",
            "category": "Welfare & Servizi",
            "name": "Pensioni & Previdenza",
            "source": "INPS Open Data 2025 • RGS",
            "sourceUrl": INPS_PORTAL_LINKS["pensioni"],
            "desc": "Spesa previdenziale INPS, contributi incassati, età di uscita e Quota 103.",
            "simpleText": (
                f"Nel Rendiconto INPS 2025 la spesa previdenziale complessiva è pari a {_fmt_mld(prev_tot)}, "
                f"a fronte di {_fmt_mld(contrib_25)} di contributi previdenziali incassati ({contrib_delta}) "
                f"e {_fmt_mld(p_stato)} di spesa pensionistica e integrativa a carico dello Stato."
            ),
            "metrics": [
                {"label": "Previdenza INPS 2025", "value": _fmt_mld(prev_tot), "delta": "Rendiconto INPS 2025"},
                {"label": "Contributi incassati", "value": _fmt_mld(contrib_25), "delta": contrib_delta},
                {"label": "Pensioni Dip. Privati", "value": _fmt_mld(p_priv), "delta": "Rendiconto INPS 2025"},
                {"label": "Pensioni Dip. Pubblici", "value": _fmt_mld(p_pub), "delta": "Rendiconto INPS 2025"},
            ],
            "highlight": f"Pensioni autonomi: {_fmt_mld(p_aut)} • Spesa previdenziale a carico Stato: {_fmt_mld(p_stato)} (Open Data INPS 2025).",
            "updatedAt": now_str,
        },
        "lavoro_inps": {
            "id": "lavoro_inps",
            "category": "Welfare & Servizi",
            "name": "Lavoro, CIG & Sussidi",
            "source": "INPS Open Data 2025 • ISTAT",
            "sourceUrl": INPS_PORTAL_LINKS["osservatori"],
            "desc": "Cassa Integrazione (CIG), NASpI, incentivi occupazione, Assegno Unico e ADI.",
            "simpleText": (
                f"I dati ufficiali INPS 2025 fotografano le tutele sul lavoro e per le famiglie: "
                f"{_fmt_mld(naspi_25)} per disoccupazione (NASpI), {_fmt_mld(incentivi_25)} in incentivi/decontribuzioni "
                f"all'occupazione, {_fmt_mld(fam_25)} per sostegno alla famiglia (incluso Assegno Unico) e {_fmt_mld(cig_spesa_25)} per Cassa Integrazione."
            ),
            "trendNote": (
                f"Nel 2025 i lavoratori mensili in integrazione salariale (CIG/FIS) risultano {_fmt_int(cig25['media_mensile_lavoratori'])}/mese "
                f"({cig_delta} rispetto a {_fmt_int(cig24['media_mensile_lavoratori'])}/mese nel 2024)."
            ),
            "metrics": [
                {"label": "Spesa NASpI 2025", "value": _fmt_mld(naspi_25), "delta": "Rendiconto INPS 2025"},
                {"label": "Incentivi Lavoro 2025", "value": _fmt_mld(incentivi_25), "delta": "Rendiconto INPS 2025"},
                {"label": "Sostegno Famiglia 2025", "value": _fmt_mld(fam_25), "delta": "Incluso Assegno Unico"},
                {"label": "Lavoratori CIG / mese", "value": _fmt_int(cig25["media_mensile_lavoratori"]), "delta": cig_delta},
            ],
            "highlight": f"Assegno Unico 2023 (anno intero): {_fmt_int(auu_2023.get('nuclei', 0))} nuclei per {auu_2023.get('importo_totale_fmt', 'N/D')} • media 2024: ~€{round(auu_2024.get('importo_medio_mensile_nucleo_eur', 0))}/mese (INPS).",
            "latestLaws": [
                {
                    "title": "Assegno di Inclusione (ADI) e SFL (D.L. 48/2023)",
                    "year": "2024–oggi",
                    "status": "In vigore",
                    "summary": "Ha sostituito il Reddito di Cittadinanza da gennaio 2024 per nuclei con minori, disabili, over 60 o soggetti vulnerabili.",
                },
                {
                    "title": "Assegno Unico e Universale (D.Lgs. 230/2021)",
                    "year": "2022–oggi",
                    "status": "In vigore",
                    "summary": "Sostegno economico mensile gestito da INPS per le famiglie con figli a carico fino ai 21 anni, modulato su ISEE.",
                },
                {
                    "title": "Riforma NASpI e Ammortizzatori Sociali (L. 234/2021)",
                    "year": "2022–oggi",
                    "status": "In vigore",
                    "summary": "Ha esteso le tutele di Cassa Integrazione (CIGO/FIS) anche alle micro-imprese e aggiornato il calcolo NASpI.",
                },
            ],
            "governmentsTimeline": [
                {"govId": "conte1", "govName": "Governo Conte I", "period": "2018–2019", "action": "Introduce il Reddito e la Pensione di Cittadinanza (D.L. 4/2019)."},
                {"govId": "conte2", "govName": "Governo Conte II", "period": "2019–2021", "action": "Attiva la CIG Covid e il blocco temporaneo dei licenziamenti durante la pandemia."},
                {"govId": "draghi", "govName": "Governo Draghi", "period": "2021–2022", "action": "Avvia l'Assegno Unico Universale (marzo 2022) e riforma gli ammortizzatori sociali."},
                {"govId": "meloni", "govName": "Governo Meloni", "period": "2022–oggi", "action": "Sostituisce il RdC con Assegno di Inclusione (ADI) e SFL; rifinanzia taglio cuneo e decontribuzioni."},
            ],
            "keyQuestions": [
                "Quanti miliardi spende l'INPS per pensioni rispetto ai contributi incassati?",
                "Come è cambiata la Cassa Integrazione tra il 2024 e il 2025?",
                "Quante famiglie ricevono l'Assegno Unico e quanto costa allo Stato?",
                "Quanti nuclei ricevevano il Reddito di Cittadinanza rispetto all'Assegno di Inclusione?",
            ],
            "updatedAt": now_str,
        },
    }
    return indicators, topic_patches


def main() -> None:
    parser = argparse.ArgumentParser(description="Seed Open Data reali INPS su Firestore")
    parser.add_argument("--dry-run", action="store_true", help="Scarica e stampa senza scrivere su Firestore")
    args = parser.parse_args()

    raw = fetch_all_inps_data()
    indicators, topic_patches = build_inps_documents(raw)

    print("\n=== Anteprima Indicatori INPS Reali (opendata.inps.it) ===")
    for ind in indicators:
        print(f"\n• [{ind['id']}] {ind['title']}")
        print(f"  {ind['summary']}")
        print(f"  Fonte: {ind['sourceUrl']} | Dataset: {ind['datasetUrl']}")

    print("\n=== Anteprima Dossier Tematici aggiornati con dati INPS ===")
    for tid, tdoc in topic_patches.items():
        print(f"\n• {tid}: {tdoc['name']} ({tdoc['source']})")
        for m in tdoc["metrics"]:
            print(f"  - {m['label']}: {m['value']} ({m['delta']})")

    if args.dry_run:
        print("\n[dry-run] Completato! Riesegui senza --dry-run per salvare su Firestore.")
        return

    from app.core.firestore_client import get_db

    db = get_db()
    for ind in indicators:
        db.collection("inps_indicators").document(ind["id"]).set(ind, merge=True)
    for tid, tdoc in topic_patches.items():
        db.collection("custom_topics_catalog").document(tid).set(tdoc, merge=True)

    print(
        f"\n✓ Salvati su Firestore (`polifact`): {len(indicators)} documenti `inps_indicators` "
        f"e {len(topic_patches)} dossier INPS in `custom_topics_catalog`!"
    )


if __name__ == "__main__":
    main()
