"""
Step 3.4 — Seed reale su Firebase Firestore (`polifact`) usando le API pubbliche Eurostat.

Uso:
  python scripts/seed_real_data.py --dry-run   # Scarica e stampa i dati reali Eurostat senza scrivere su DB
  python scripts/seed_real_data.py             # Scarica da Eurostat e popola Firestore (`polifact`)
"""
from __future__ import annotations

import argparse
import sys
from pathlib import Path
from typing import Any

import httpx

# Aggiunge `backend/` al PYTHONPATH per importare `app.core.*`
sys.path.insert(0, str(Path(__file__).resolve().parents[1]))


EUROSTAT_BASE = "https://ec.europa.eu/eurostat/api/dissemination/statistics/1.0/data"


def parse_eurostat_jsonstat(payload: dict[str, Any]) -> dict[str, dict[str, float]]:
    """
    Estrae una mappa { geo: { year: value } } dal formato JSON-stat 2.0 di Eurostat.
    """
    dims = payload.get("id", [])
    sizes = payload.get("size", [])
    dimensions = payload.get("dimension", {})
    values = payload.get("value", {})

    if "geo" not in dims or "time" not in dims:
        return {}

    geo_pos = dims.index("geo")
    time_pos = dims.index("time")

    geo_index: dict[str, int] = dimensions["geo"]["category"]["index"]
    time_index: dict[str, int] = dimensions["time"]["category"]["index"]

    # Calcola gli stride per convertire (geo_i, time_i) -> indice piatto
    strides = [1] * len(sizes)
    for i in range(len(sizes) - 2, -1, -1):
        strides[i] = strides[i + 1] * sizes[i + 1]

    result: dict[str, dict[str, float]] = {}
    for geo_code, g_i in geo_index.items():
        series: dict[str, float] = {}
        for year, t_i in time_index.items():
            flat_idx = g_i * strides[geo_pos] + t_i * strides[time_pos]
            val = values.get(str(flat_idx))
            if val is not None:
                series[year] = round(float(val), 1)
        result[geo_code] = series
    return result


def fetch_eurostat_series(dataset: str, params: dict[str, Any]) -> dict[str, dict[str, float]]:
    url = f"{EUROSTAT_BASE}/{dataset}"
    print(f"→ Scarico dati reali da Eurostat ({dataset})...")
    with httpx.Client(timeout=20.0) as client:
        resp = client.get(url, params=params)
        resp.raise_for_status()
        return parse_eurostat_jsonstat(resp.json())


def load_real_macro_data() -> dict[str, dict[str, dict[str, float]]]:
    datasets = {
        "debito": (
            "gov_10dd_edpt1",
            {"geo": ["IT", "EA20"], "na_item": "GD", "unit": "PC_GDP", "sector": "S13", "sinceTimePeriod": "2017"},
        ),
        "occupazione": (
            "lfsi_emp_a",
            {"geo": ["IT", "EA20"], "age": "Y15-64", "sex": "T", "unit": "PC_POP", "indic_em": "EMP_LFS", "sinceTimePeriod": "2017"},
        ),
        "inflazione": (
            "prc_hicp_aind",
            {"geo": ["IT", "EA20"], "coicop": "CP00", "unit": "RCH_A_AVG", "sinceTimePeriod": "2017"},
        ),
    }

    out: dict[str, dict[str, dict[str, float]]] = {}
    for key, (ds, params) in datasets.items():
        try:
            out[key] = fetch_eurostat_series(ds, params)
            it_years = sorted(out[key].get("IT", {}).keys())
            print(f"  ✓ {key}: {len(it_years)} anni scaricati per IT ({it_years[0] if it_years else '-'}..{it_years[-1] if it_years else '-'})")
        except Exception as exc:
            print(f"  ! Avviso su {key} ({ds}): {exc} — uso fallback locale.")
            out[key] = {}
    return out


def pick(series: dict[str, dict[str, float]], geo: str, year: str, fallback: float) -> float:
    geo_map = series.get(geo, {})
    if year in geo_map:
        return geo_map[year]
    # Se l'anno richiesto non è ancora uscito, usa l'ultimo anno disponibile
    if geo_map:
        latest = sorted(geo_map.keys())[-1]
        return geo_map[latest]
    return fallback


def build_governments_seed(macro: dict[str, dict[str, dict[str, float]]]) -> list[dict[str, Any]]:
    deb = macro.get("debito", {})
    occ = macro.get("occupazione", {})
    inf = macro.get("inflazione", {})

    return [
        {
            "id": "meloni",
            "shortName": "Meloni",
            "fullName": "Governo Meloni",
            "dates": "22 Ott 2022 – In carica",
            "days": "777+ giorni",
            "coalition": "Centrodestra (FdI, Lega, FI, Noi Moderati)",
            "contextPills": ["Tassi BCE elevati", "Rientro caro bollette 2022", "Gestione PNRR", "Ritorno Patto di Stabilità UE"],
            "simpleSummary": {
                "situation": "Entrato mentre bollette e prezzi erano ai massimi dal 1985 e i mutui diventavano più cari.",
                "citizens": "Ha confermato lo sconto tasse sugli stipendi bassi, chiuso il Superbonus e sostituito il RdC.",
                "economy": "I prezzi hanno rallentato e gli occupati sono saliti; il debito rispetto all'economia è leggermente sceso.",
            },
            "metrics": [
                {
                    "key": "debito",
                    "label": "Debito / PIL",
                    "glossary": "debito-pil",
                    "unit": "%",
                    "itIn": pick(deb, "IT", "2022", 140.5),
                    "itOut": pick(deb, "IT", "2024", 135.8),
                    "euIn": pick(deb, "EA20", "2022", 90.8),
                    "euOut": pick(deb, "EA20", "2024", 88.2),
                    "source": "Eurostat (gov_10dd_edpt1)",
                },
                {
                    "key": "occupazione",
                    "label": "Occupazione (15–64)",
                    "glossary": None,
                    "unit": "%",
                    "itIn": pick(occ, "IT", "2022", 60.5),
                    "itOut": pick(occ, "IT", "2024", 62.3),
                    "euIn": pick(occ, "EA20", "2022", 69.8),
                    "euOut": pick(occ, "EA20", "2024", 70.8),
                    "source": "Eurostat (lfsi_emp_a)",
                },
                {
                    "key": "inflazione",
                    "label": "Inflazione (IPCA)",
                    "glossary": "ipca",
                    "unit": "%",
                    "itIn": pick(inf, "IT", "2022", 8.7),
                    "itOut": pick(inf, "IT", "2024", 1.1),
                    "euIn": pick(inf, "EA20", "2022", 8.4),
                    "euOut": pick(inf, "EA20", "2024", 2.4),
                    "source": "Eurostat (prc_hicp_aind)",
                },
            ],
        },
        {
            "id": "draghi",
            "shortName": "Draghi",
            "fullName": "Governo Draghi",
            "dates": "13 Feb 2021 – 22 Ott 2022",
            "days": "616 giorni",
            "coalition": "Unità Nazionale (M5S, Lega, PD, FI, IV, LeU)",
            "contextPills": ["Vaccini Covid-19", "Avvio PNRR (191,5 mld)", "Guerra in Ucraina", "Crisi gas 2022"],
            "simpleSummary": {
                "situation": "Chiamato per vaccini, riaperture post-Covid e poi crisi delle bollette nel 2022.",
                "citizens": "Ha avviato il piano europeo PNRR e introdotto sconti temporanei su benzina e bollette.",
                "economy": "Rimbalzo forte dell'economia dopo le chiusure, ma impennata dei prezzi nel 2022.",
            },
            "metrics": [
                {
                    "key": "debito",
                    "label": "Debito / PIL",
                    "glossary": "debito-pil",
                    "unit": "%",
                    "itIn": pick(deb, "IT", "2020", 154.9),
                    "itOut": pick(deb, "IT", "2022", 140.5),
                    "euIn": pick(deb, "EA20", "2020", 97.2),
                    "euOut": pick(deb, "EA20", "2022", 90.8),
                    "source": "Eurostat (gov_10dd_edpt1)",
                },
                {
                    "key": "occupazione",
                    "label": "Occupazione (15–64)",
                    "glossary": None,
                    "unit": "%",
                    "itIn": pick(occ, "IT", "2020", 57.6),
                    "itOut": pick(occ, "IT", "2022", 60.5),
                    "euIn": pick(occ, "EA20", "2020", 67.3),
                    "euOut": pick(occ, "EA20", "2022", 69.8),
                    "source": "Eurostat (lfsi_emp_a)",
                },
                {
                    "key": "inflazione",
                    "label": "Inflazione (IPCA)",
                    "glossary": "ipca",
                    "unit": "%",
                    "itIn": pick(inf, "IT", "2021", 1.9),
                    "itOut": pick(inf, "IT", "2022", 8.7),
                    "euIn": pick(inf, "EA20", "2021", 2.6),
                    "euOut": pick(inf, "EA20", "2022", 8.4),
                    "source": "Eurostat (prc_hicp_aind)",
                },
            ],
        },
        {
            "id": "conte2",
            "shortName": "Conte II",
            "fullName": "Governo Conte II",
            "dates": "5 Set 2019 – 13 Feb 2021",
            "days": "527 giorni",
            "coalition": "M5S, Partito Democratico, Italia Viva, LeU",
            "contextPills": ["Pandemia Covid-19 & Lockdown", "Crollo PIL 2020", "Sospensione Patto UE", "Negoziato NextGenEU"],
            "simpleSummary": {
                "situation": "Ha governato durante lo shock del Covid-19 e i lockdown in tutta Europa.",
                "citizens": "Cassa integrazione Covid, blocco licenziamenti, ristori e Superbonus 110%.",
                "economy": "Debito salito molto per pagare gli aiuti con il Paese fermo; prezzi fermi.",
            },
            "metrics": [
                {
                    "key": "debito",
                    "label": "Debito / PIL",
                    "glossary": "debito-pil",
                    "unit": "%",
                    "itIn": pick(deb, "IT", "2019", 134.1),
                    "itOut": pick(deb, "IT", "2020", 154.9),
                    "euIn": pick(deb, "EA20", "2019", 83.8),
                    "euOut": pick(deb, "EA20", "2020", 97.2),
                    "source": "Eurostat (gov_10dd_edpt1)",
                },
                {
                    "key": "occupazione",
                    "label": "Occupazione (15–64)",
                    "glossary": None,
                    "unit": "%",
                    "itIn": pick(occ, "IT", "2019", 59.0),
                    "itOut": pick(occ, "IT", "2020", 57.6),
                    "euIn": pick(occ, "EA20", "2019", 68.4),
                    "euOut": pick(occ, "EA20", "2020", 67.3),
                    "source": "Eurostat (lfsi_emp_a)",
                },
                {
                    "key": "inflazione",
                    "label": "Inflazione (IPCA)",
                    "glossary": "ipca",
                    "unit": "%",
                    "itIn": pick(inf, "IT", "2019", 0.6),
                    "itOut": pick(inf, "IT", "2020", -0.1),
                    "euIn": pick(inf, "EA20", "2019", 1.2),
                    "euOut": pick(inf, "EA20", "2020", 0.3),
                    "source": "Eurostat (prc_hicp_aind)",
                },
            ],
        },
        {
            "id": "conte1",
            "shortName": "Conte I",
            "fullName": "Governo Conte I",
            "dates": "1 Giu 2018 – 5 Set 2019",
            "days": "461 giorni",
            "coalition": "M5S, Lega ('Contratto di Governo')",
            "contextPills": ["Frenata manifattura UE", "Tassi BCE allo 0%", "Tensioni spread 2018"],
            "simpleSummary": {
                "situation": "Periodo pre-Covid con prezzi stabili e mutui convenienti, economia UE quasi ferma.",
                "citizens": "Ha introdotto il Reddito di Cittadinanza e Quota 100 per le pensioni.",
                "economy": "Debito e conti stabili, leggero aumento degli occupati.",
            },
            "metrics": [
                {
                    "key": "debito",
                    "label": "Debito / PIL",
                    "glossary": "debito-pil",
                    "unit": "%",
                    "itIn": pick(deb, "IT", "2018", 134.4),
                    "itOut": pick(deb, "IT", "2019", 134.1),
                    "euIn": pick(deb, "EA20", "2018", 85.8),
                    "euOut": pick(deb, "EA20", "2019", 83.8),
                    "source": "Eurostat (gov_10dd_edpt1)",
                },
                {
                    "key": "occupazione",
                    "label": "Occupazione (15–64)",
                    "glossary": None,
                    "unit": "%",
                    "itIn": pick(occ, "IT", "2018", 58.5),
                    "itOut": pick(occ, "IT", "2019", 59.0),
                    "euIn": pick(occ, "EA20", "2018", 67.6),
                    "euOut": pick(occ, "EA20", "2019", 68.4),
                    "source": "Eurostat (lfsi_emp_a)",
                },
                {
                    "key": "inflazione",
                    "label": "Inflazione (IPCA)",
                    "glossary": "ipca",
                    "unit": "%",
                    "itIn": pick(inf, "IT", "2018", 1.2),
                    "itOut": pick(inf, "IT", "2019", 0.6),
                    "euIn": pick(inf, "EA20", "2018", 1.8),
                    "euOut": pick(inf, "EA20", "2019", 1.2),
                    "source": "Eurostat (prc_hicp_aind)",
                },
            ],
        },
    ]


def main() -> None:
    parser = argparse.ArgumentParser(description="Seed dati reali Eurostat su Firestore")
    parser.add_argument("--dry-run", action="store_true", help="Scarica i dati senza scrivere su Firestore")
    args = parser.parse_args()

    macro = load_real_macro_data()
    governments = build_governments_seed(macro)

    print("\n=== Anteprima Governi con dati Eurostat reali ===")
    for gov in governments:
        print(f"\n• {gov['fullName']} ({gov['dates']})")
        for m in gov["metrics"]:
            print(f"  - {m['label']}: IT {m['itIn']} -> {m['itOut']}{m['unit']} | Area Euro {m['euIn']} -> {m['euOut']}{m['unit']} [{m['source']}]")

    if args.dry_run:
        print("\n[dry-run] Completato! Riesegui senza --dry-run per salvare su Firestore.")
        return

    from app.core.firestore_client import get_db

    db = get_db()
    for gov in governments:
        db.collection("governments").document(gov["id"]).set(gov, merge=True)

    # Popola anche i 9 temi non economici (Immigrazione, Manifestazioni, Sanità, Giustizia, ecc.)
    topics_seed = [
        {"id": "immigrazione", "category": "Società & Sicurezza", "name": "Immigrazione", "source": "Ministero dell'Interno • Eurostat", "desc": "Sbarchi, decreti flussi e richieste d'asilo."},
        {"id": "manifestazioni", "category": "Società & Sicurezza", "name": "Manifestazioni", "source": "Ministero dell'Interno • Normattiva", "desc": "Piazze autorizzate, scioperi e norme ordine pubblico."},
        {"id": "giustizia", "category": "Società & Sicurezza", "name": "Giustizia & Carceri", "source": "Min. Giustizia • CSM", "desc": "Durata processi civili/penali e sovraffollamento carceri."},
        {"id": "sanita", "category": "Welfare & Servizi", "name": "Sanità & Liste d'attesa", "source": "MEF • AGENAS • ISTAT", "desc": "Spesa sanitaria su PIL, liste d'attesa e personale SSN."},
        {"id": "scuola", "category": "Welfare & Servizi", "name": "Scuola & Università", "source": "MIM • MUR • OCSE", "desc": "Investimenti istruzione, abbandono scolastico e docenti."},
        {"id": "pensioni", "category": "Welfare & Servizi", "name": "Pensioni & Previdenza", "source": "INPS • RGS", "desc": "Età effettiva di uscita, spesa pensionistica e Quota 103."},
        {"id": "energia", "category": "Economia & Territorio", "name": "Energia & Bollette", "source": "ARERA • Terna • GSE", "desc": "Prezzo luce/gas e quota rinnovabili."},
        {"id": "casa", "category": "Economia & Territorio", "name": "Casa & Affitti", "source": "ISTAT • Agenzia Entrate", "desc": "Affitti città universitarie, mutui e Salva-Casa."},
        {"id": "trasporti", "category": "Economia & Territorio", "name": "Trasporti & Infrastrutture", "source": "MIT • ART • ISTAT", "desc": "Alta Velocità, PNRR ferrovie e Ponte sullo Stretto."},
    ]
    for topic in topics_seed:
        db.collection("custom_topics_catalog").document(topic["id"]).set(topic, merge=True)

    # Popola i profili base dei politici principali
    politicians_seed = [
        {"id": "meloni", "name": "Giorgia Meloni", "initials": "GM", "role": "Presidente del Consiglio", "party": "Fratelli d'Italia", "area": "Governo"},
        {"id": "conte", "name": "Giuseppe Conte", "initials": "GC", "role": "Deputato • Presidente M5S", "party": "Movimento 5 Stelle", "area": "Opposizione"},
        {"id": "schlein", "name": "Elly Schlein", "initials": "ES", "role": "Deputata • Segretaria PD", "party": "Partito Democratico", "area": "Opposizione"},
        {"id": "salvini", "name": "Matteo Salvini", "initials": "MS", "role": "Vicepresidente Consiglio • Ministro MIT", "party": "Lega", "area": "Governo"},
    ]
    for pol in politicians_seed:
        db.collection("politicians").document(pol["id"]).set(pol, merge=True)

    print(f"\n✓ Salvati su Firestore: {len(governments)} governi Eurostat, {len(topics_seed)} temi civici e {len(politicians_seed)} politici!")


if __name__ == "__main__":
    main()
