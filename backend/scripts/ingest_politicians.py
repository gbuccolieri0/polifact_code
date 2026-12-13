"""
Importa TUTTI i parlamentari italiani della XIX Legislatura (Camera + Senato) su Firestore (`politicians`),
completi di:
- Profilo anagrafico, foto ufficiale (Wikimedia/Camera), studi, professione
- Storia completa dei partiti (`partyHistory`) con date inizio/fine e flag `changedParty`
- Storia degli incarichi istituzionali (`institutionalRoles`: Ministeri, legislature, enti locali)
- Leggi proposte & Cosa dice vs. Come vota (preservati / arricchiti)

Fonte: Wikidata SPARQL (sincronizzato con Open Data Camera e Senato) — 100% gratuito, senza API key.

Uso:
  python scripts/ingest_politicians.py --dry-run
  python scripts/ingest_politicians.py
"""
from __future__ import annotations

import argparse
import re
import sys
import unicodedata
from pathlib import Path
from typing import Any

import httpx

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

WIKIDATA_SPARQL = "https://query.wikidata.org/sparql"
HEADERS = {
    "Accept": "application/sparql-results+json",
    "User-Agent": "PoliFactBot/1.0 (https://polifact.web.app; civic-open-data)",
}

GOV_PARTIES_KEYWORDS = (
    "fratelli d'italia",
    "lega",
    "forza italia",
    "noi moderati",
    "coraggio italia",
    "udc",
    "unione di centro",
)


def slugify(text: str) -> str:
    norm = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode("ascii")
    slug = re.sub(r"[^a-z0-9]+", "-", norm.lower()).strip("-")
    return slug


def make_initials(name: str) -> str:
    parts = [p for p in name.strip().split() if p]
    if len(parts) >= 2:
        return (parts[0][0] + parts[-1][0]).upper()
    return (name[:2] or "PO").upper()


def extract_year(iso_str: str | None) -> str | None:
    if not iso_str:
        return None
    m = re.match(r"(\d{4})", iso_str)
    return m.group(1) if m else None


def classify_area(party: str) -> str:
    low = (party or "").lower()
    if any(k in low for k in GOV_PARTIES_KEYWORDS):
        return "Governo"
    return "Opposizione"


def run_sparql(query: str) -> list[dict[str, Any]]:
    with httpx.Client(timeout=45.0, headers=HEADERS) as client:
        resp = client.get(WIKIDATA_SPARQL, params={"query": query})
        resp.raise_for_status()
        return resp.json().get("results", {}).get("bindings", [])


def fetch_all_xix_parliamentarians() -> dict[str, dict[str, Any]]:
    print("→ Query 1/3: Scarico anagrafica Deputati e Senatori XIX Legislatura...")
    q_base = """
    SELECT DISTINCT ?p ?pLabel ?chamberLabel ?birthDate ?birthPlaceLabel ?image ?eduLabel ?occLabel WHERE {
      VALUES ?chamber { wd:Q18558478 wd:Q13653224 }
      ?p p:P39 ?st .
      ?st ps:P39 ?chamber .
      ?st pq:P2937 wd:Q114381503 .
      OPTIONAL { ?p wdt:P569 ?birthDate }
      OPTIONAL { ?p wdt:P19 ?birthPlace }
      OPTIONAL { ?p wdt:P18 ?image }
      OPTIONAL { ?p wdt:P69 ?edu }
      OPTIONAL { ?p wdt:P106 ?occ }
      SERVICE wikibase:label { bd:serviceParam wikibase:language "it,en". }
    }
    """
    rows = run_sparql(q_base)
    people: dict[str, dict[str, Any]] = {}

    for r in rows:
        qid = r["p"]["value"].split("/")[-1]
        name = r.get("pLabel", {}).get("value", "").strip()
        if not name or name == qid:
            continue

        chamber_raw = r.get("chamberLabel", {}).get("value", "")
        chamber = "Senato" if "senator" in chamber_raw.lower() else "Camera"

        if qid not in people:
            people[qid] = {
                "wikidataId": qid,
                "name": name,
                "initials": make_initials(name),
                "chamber": chamber,
                "birthYear": extract_year(r.get("birthDate", {}).get("value")),
                "birthPlace": r.get("birthPlaceLabel", {}).get("value"),
                "photoUrl": r.get("image", {}).get("value"),
                "education": [],
                "occupations": [],
                "partyHistory": [],
                "institutionalRoles": [],
            }

        edu = r.get("eduLabel", {}).get("value")
        if edu and not edu.startswith("Q") and edu not in people[qid]["education"]:
            people[qid]["education"].append(edu)

        occ = r.get("occLabel", {}).get("value")
        if occ and not occ.startswith("Q") and occ not in people[qid]["occupations"]:
            people[qid]["occupations"].append(occ)

    print(f"  ✓ Trovati {len(people)} parlamentari unici (Camera + Senato XIX Legislatura).")

    print("→ Query 2/3: Scarico storia completa dei partiti (con date inizio/fine)...")
    q_parties = """
    SELECT DISTINCT ?p ?partyLabel ?start ?end WHERE {
      VALUES ?chamber { wd:Q18558478 wd:Q13653224 }
      ?p p:P39 ?st .
      ?st ps:P39 ?chamber .
      ?st pq:P2937 wd:Q114381503 .
      ?p p:P102 ?pst .
      ?pst ps:P102 ?party .
      OPTIONAL { ?pst pq:P580 ?start }
      OPTIONAL { ?pst pq:P582 ?end }
      SERVICE wikibase:label { bd:serviceParam wikibase:language "it,en". }
    }
    """
    for r in run_sparql(q_parties):
        qid = r["p"]["value"].split("/")[-1]
        if qid not in people:
            continue
        party_name = r.get("partyLabel", {}).get("value", "").strip()
        if not party_name or party_name.startswith("Q"):
            continue
        y_from = extract_year(r.get("start", {}).get("value"))
        y_to = extract_year(r.get("end", {}).get("value"))
        entry = {
            "party": party_name,
            "from": y_from or "",
            "to": y_to or "oggi",
            "isCurrent": y_to is None,
        }
        if entry not in people[qid]["partyHistory"]:
            people[qid]["partyHistory"].append(entry)

    print("→ Query 3/3: Scarico incarichi istituzionali e legislature...")
    q_roles = """
    SELECT DISTINCT ?p ?posLabel ?start ?end ?legLabel WHERE {
      VALUES ?chamber { wd:Q18558478 wd:Q13653224 }
      ?p p:P39 ?st0 .
      ?st0 ps:P39 ?chamber .
      ?st0 pq:P2937 wd:Q114381503 .
      ?p p:P39 ?st .
      ?st ps:P39 ?pos .
      OPTIONAL { ?st pq:P580 ?start }
      OPTIONAL { ?st pq:P582 ?end }
      OPTIONAL { ?st pq:P2937 ?leg }
      SERVICE wikibase:label { bd:serviceParam wikibase:language "it,en". }
    }
    """
    for r in run_sparql(q_roles):
        qid = r["p"]["value"].split("/")[-1]
        if qid not in people:
            continue
        pos = r.get("posLabel", {}).get("value", "").strip()
        if not pos or pos.startswith("Q"):
            continue
        leg = r.get("legLabel", {}).get("value", "")
        label = f"{pos} ({leg.split()[0]} Leg.)" if leg and "legislatura" in leg.lower() else pos
        y_from = extract_year(r.get("start", {}).get("value"))
        y_to = extract_year(r.get("end", {}).get("value"))
        entry = {
            "role": label[:90],
            "from": y_from or "",
            "to": y_to or ("oggi" if "XIX" in label else ""),
        }
        if entry not in people[qid]["institutionalRoles"]:
            people[qid]["institutionalRoles"].append(entry)

    return people


# Dati curati per i leader principali (preservano ID noti del FE + proposte di legge & voti)
CURATED_OVERRIDES: dict[str, dict[str, Any]] = {
    "Giorgia Meloni": {
        "id": "meloni",
        "role": "Presidente del Consiglio • Deputata",
        "verificationsCount": 38,
        "proposedBills": [
            {"title": "DDL Premierato — Elezione diretta del Presidente del Consiglio", "year": "2023", "status": "In esame", "summary": "Riforma costituzionale per l'elezione diretta del Capo del Governo (approvato in prima lettura al Senato)."},
            {"title": "Legge di Bilancio 2024 e 2025 (Taglio Cuneo Fiscale)", "year": "2023–2024", "status": "Approvata", "summary": "Sgravio contributivo/IRPEF strutturale per redditi da lavoro dipendente fino a 35–40 mila euro."},
            {"title": "Decreto Lavoro — Assegno di Inclusione (D.L. 48/2023)", "year": "2023", "status": "Approvata", "summary": "Sostituzione del Reddito di Cittadinanza con sussidio riservato a nuclei con minori, disabili o over 60."},
        ],
    },
    "Giuseppe Conte": {
        "id": "conte",
        "role": "Deputato • Presidente M5S • Ex Pres. Consiglio",
        "verificationsCount": 31,
        "proposedBills": [
            {"title": "Proposta di Legge sul Salario Minimo Legale (9€/ora, A.C. 1275)", "year": "2023", "status": "Respinta", "summary": "Proposta unitaria delle opposizioni per fissare una soglia minima oraria lorda di 9 euro."},
            {"title": "Superbonus 110% — D.L. Rilancio 34/2020", "year": "2020", "status": "Modificata", "summary": "Detrazione fiscale 110% per efficientamento energetico introdotta durante il Governo Conte II."},
            {"title": "Reddito di Cittadinanza — D.L. 4/2019", "year": "2019", "status": "Abrogata", "summary": "Misura di contrasto alla povertà introdotta nel Governo Conte I, sostituita nel 2024."},
        ],
    },
    "Elly Schlein": {
        "id": "schlein",
        "role": "Deputata • Segretaria Partito Democratico",
        "verificationsCount": 24,
        "proposedBills": [
            {"title": "Proposta di Legge sul Salario Minimo Legale (A.C. 1275)", "year": "2023", "status": "Respinta", "summary": "Cofirmataria della proposta per una retribuzione oraria minima di 9€ lordi."},
            {"title": "PDL Finanziamento Servizio Sanitario Nazionale al 7,5% PIL", "year": "2024", "status": "In esame", "summary": "Proposta per vincolare la spesa sanitaria pubblica ad almeno il 7,5% del PIL e assumere personale medico."},
        ],
    },
    "Matteo Salvini": {
        "id": "salvini",
        "role": "Vicepresidente Consiglio • Ministro MIT • Senatore",
        "verificationsCount": 29,
        "proposedBills": [
            {"title": "Riforma del Codice della Strada (L. 177/2024)", "year": "2024", "status": "Approvata", "summary": "Stretta su guida con smartphone, alcol, monopattini e limiti per neopatentati."},
            {"title": "Decreto Salva-Casa (L. 105/2024)", "year": "2024", "status": "Approvata", "summary": "Semplificazione edilizia e sanatoria per lievi difformità interne negli appartamenti."},
            {"title": "Riattivazione Ponte sullo Stretto di Messina (D.L. 35/2023)", "year": "2023", "status": "Approvata", "summary": "Ricostituzione della società Stretto di Messina S.p.A. e rifinanziamento in Manovra."},
        ],
    },
}


def build_firestore_docs(people: dict[str, dict[str, Any]]) -> list[dict[str, Any]]:
    docs: list[dict[str, Any]] = []
    seen_ids: set[str] = set()

    for raw in people.values():
        name = raw["name"]
        override = CURATED_OVERRIDES.get(name, {})
        doc_id = override.get("id") or slugify(name)
        if not doc_id or doc_id in seen_ids:
            continue
        seen_ids.add(doc_id)

        # Ordina storia partiti per anno di inizio
        p_hist = sorted(
            raw["partyHistory"],
            key=lambda x: (x["from"] or "0000", 1 if x["isCurrent"] else 0),
        )
        # Determina partito attuale
        current_parties = [x["party"] for x in p_hist if x["isCurrent"]]
        party = current_parties[-1] if current_parties else (p_hist[-1]["party"] if p_hist else "Gruppo Misto / N.D.")
        unique_parties = list(dict.fromkeys(x["party"] for x in p_hist))

        # Ordina incarichi istituzionali (più recenti prima)
        roles = sorted(
            raw["institutionalRoles"],
            key=lambda x: x["from"] or "0000",
            reverse=True,
        )[:10]

        chamber_label = "Senatore" if raw["chamber"] == "Senato" else "Deputato"
        default_role = f"{chamber_label} • XIX Legislatura"
        # Se ha un incarico di Ministro/Presidente attivo, mettilo in evidenza
        for r in roles:
            rl = r["role"].lower()
            if ("ministro" in rl or "presidente del consiglio" in rl) and (not r["to"] or r["to"] == "oggi"):
                default_role = f"{r['role'].capitalize()} • {chamber_label}"
                break

        doc: dict[str, Any] = {
            "id": doc_id,
            "wikidataId": raw["wikidataId"],
            "name": name,
            "nameLower": name.lower(),
            "initials": raw["initials"],
            "chamber": raw["chamber"],
            "role": override.get("role", default_role),
            "party": party,
            "area": classify_area(party),
            "legislature": f"XIX Legislatura ({raw['chamber']})",
            "birthYear": raw["birthYear"],
            "birthPlace": raw["birthPlace"],
            "photoUrl": raw["photoUrl"],
            "education": raw["education"][:3],
            "occupations": raw["occupations"][:4],
            "partyHistory": p_hist,
            "changedParty": len(unique_parties) > 1,
            "institutionalRoles": roles,
            "verificationsCount": override.get("verificationsCount", 0),
            "source": "Open Data Parlamento / Wikidata",
        }
        if "proposedBills" in override:
            doc["proposedBills"] = override["proposedBills"]

        docs.append(doc)

    # Ordina: prima i leader con più verifiche, poi alfabetico
    docs.sort(key=lambda d: (-int(d.get("verificationsCount", 0)), d["name"]))
    return docs


def main() -> None:
    parser = argparse.ArgumentParser(description="Importa tutti i parlamentari XIX Legislatura su Firestore")
    parser.add_argument("--dry-run", action="store_true", help="Scarica e mostra anteprima senza scrivere su DB")
    args = parser.parse_args()

    people = fetch_all_xix_parliamentarians()
    docs = build_firestore_docs(people)

    print(f"\n=== Pronti {len(docs)} profili parlamentari ===")
    for d in docs[:6]:
        parties_str = " -> ".join(f"{p['party']} ({p['from'] or '?'}-{p['to']})" for p in d["partyHistory"]) or d["party"]
        print(f"• {d['name']} [{d['id']}] | {d['area']} | {d['chamber']} | Partiti: {parties_str}")

    if args.dry_run:
        print("\n[dry-run] Completato! Riesegui senza --dry-run per salvare tutti su Firestore.")
        return

    from app.core.firestore_client import get_db

    db = get_db()
    # Scrittura a batch (max 400 per batch su Firestore)
    batch = db.batch()
    count = 0
    for d in docs:
        ref = db.collection("politicians").document(d["id"])
        batch.set(ref, d, merge=True)
        count += 1
        if count % 350 == 0:
            batch.commit()
            batch = db.batch()
            print(f"  ✓ Committati {count}/{len(docs)} parlamentari...")
    batch.commit()
    print(f"\n✓ Importati con successo {len(docs)} parlamentari reali su Firestore (`politicians`)!")


if __name__ == "__main__":
    main()
