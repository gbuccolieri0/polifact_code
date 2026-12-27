import hashlib
import time
from datetime import datetime, timedelta, timezone
from typing import Any
from fastapi import APIRouter, Depends, HTTPException, Request
from firebase_admin import auth as firebase_auth
from pydantic import BaseModel

from app.core.auth import CurrentUser, get_current_user, get_optional_user
from app.core.config import get_settings
from app.core.firestore_client import (
    check_and_consume_enrich_quota,
    clear_qa_history,
    compute_usage_summary,
    get_db,
    get_or_create_user,
)
from app.core.guardrails import check_user_input
from app.services.gemini_service import (
    build_pro_topic_with_gemini,
    enrich_government_laws_with_gemini,
    enrich_opposition_plan_with_gemini,
    enrich_politician_bills_with_gemini,
    enrich_politician_votes_with_gemini,
    enrich_topic_dossier_with_gemini,
)

router = APIRouter(prefix="/api/v1", tags=["catalog"])

# Cache in memoria per la lista dei 621 parlamentari (TTL 15 minuti -> ~0 letture Firestore ripetute!)
_POLITICIANS_CACHE: dict[str, Any] = {"items": [], "loaded_at": 0.0}
_POLITICIANS_CACHE_TTL_SEC = 900.0


def _normalize_photo_url(url: str | None) -> str | None:
    if not url:
        return None
    clean = url.strip()
    if clean.startswith("http://"):
        clean = "https://" + clean[len("http://") :]
    if "commons.wikimedia.org/wiki/Special:FilePath/" in clean and "width=" not in clean:
        sep = "&" if "?" in clean else "?"
        clean = f"{clean}{sep}width=240"
    return clean


def _get_all_politicians_cached() -> list[dict[str, Any]]:
    now = time.time()
    if _POLITICIANS_CACHE["items"] and (now - _POLITICIANS_CACHE["loaded_at"]) < _POLITICIANS_CACHE_TTL_SEC:
        return _POLITICIANS_CACHE["items"]
    docs = [d.to_dict() for d in get_db().collection("politicians").stream() if d.exists]
    for d in docs:
        if d.get("photoUrl"):
            d["photoUrl"] = _normalize_photo_url(d["photoUrl"])
    docs.sort(key=lambda d: (-int(d.get("verificationsCount", 0)), d.get("name", "")))
    _POLITICIANS_CACHE["items"] = docs
    _POLITICIANS_CACHE["loaded_at"] = now
    return docs


class ProfilePatch(BaseModel):
    name: str | None = None
    alerts_enabled: bool | None = None
    custom_topics: list[str] | None = None
    saved_verifications: list[str] | None = None
    followed_politicians: list[str] | None = None
    notify_coming_soon: dict[str, bool] | None = None


class ProBuilderRequest(BaseModel):
    title: str
    compare_with: str


@router.get("/governments")
def list_governments() -> list[dict[str, Any]]:
    db = get_db()
    docs = db.collection("governments").stream()
    items = [d.to_dict() for d in docs if d.exists]
    order = {"meloni": 0, "draghi": 1, "conte2": 2, "conte1": 3, "gentiloni": 4, "renzi": 5}
    items.sort(key=lambda x: order.get(x.get("id", ""), 99))
    return items


@router.get("/governments/{gov_id}")
def get_government(gov_id: str) -> dict[str, Any]:
    snap = get_db().collection("governments").document(gov_id).get()
    if not snap.exists:
        raise HTTPException(status_code=404, detail="Governo non trovato")
    return snap.to_dict() or {}


def _enforce_enrich_rate_limit(request: Request, user: CurrentUser | None) -> None:
    """Protezione anti-bot sugli arricchimenti on-demand (solo su cache miss; admin esente)."""
    if user and user.is_admin:
        return
    if user:
        actor = f"u_{user.uid[:24]}"
    else:
        xff = (request.headers.get("x-forwarded-for") or "").split(",")[0].strip()
        raw_ip = xff or (request.client.host if request.client else "unknown")
        actor = f"ip_{hashlib.sha256(f'pf-enr:{raw_ip}'.encode('utf-8')).hexdigest()[:20]}"
    if not check_and_consume_enrich_quota(actor):
        raise HTTPException(
            status_code=429,
            detail="Hai raggiunto il limite giornaliero di nuovi aggiornamenti dal Parlamento. I profili già caricati restano sempre consultabili gratis.",
        )


@router.post("/governments/{gov_id}/enrich")
def enrich_government(
    gov_id: str,
    request: Request,
    force: bool = False,
    user: CurrentUser | None = Depends(get_optional_user),
) -> dict[str, Any]:
    """Arricchimento auto-alimentante per Manovre/Bilancio, leggi multi-tema e proposte ferme di un Governo."""
    ref = get_db().collection("governments").document(gov_id)
    snap = ref.get()
    if not snap.exists:
        raise HTTPException(status_code=404, detail="Governo non trovato")

    doc = snap.to_dict() or {}
    now = datetime.now(timezone.utc)
    expires_at = doc.get("enriched_expires_at")
    if (
        not force
        and doc.get("extraLaws")
        and doc.get("budgetProposals")
        and (not expires_at or expires_at > now)
    ):
        clean = {k: v for k, v in doc.items() if k != "enriched_expires_at"}
        return clean  # Già arricchito e valido su Firestore -> costo €0!

    _enforce_enrich_rate_limit(request, user)

    enriched = enrich_government_laws_with_gemini(
        gov_name=doc.get("fullName") or f"Governo {gov_id}",
        dates=doc.get("dates") or "",
        coalition=doc.get("coalition") or "",
    )
    ttl_days = 14 if gov_id == "meloni" else 180
    patch = {
        "legislativeSummary": enriched.get("legislativeSummary", ""),
        "budgetProposals": enriched.get("budgetProposals", []),
        "extraLaws": enriched.get("extraLaws", []),
        "blockedProposals": enriched.get("blockedProposals", []),
        "enrichedSources": enriched.get("sourcesUsed", []),
        "enrichedUpdatedAt": now.strftime("%d/%m/%Y"),
        "enriched_expires_at": now + timedelta(days=ttl_days),
    }
    ref.set(patch, merge=True)
    merged = {**doc, **patch}
    merged.pop("enriched_expires_at", None)
    return merged


_OPPOSITION_PARTIES_META: dict[str, dict[str, str]] = {
    "pd": {"name": "Partito Democratico", "leader": "Elly Schlein", "govName": "Governo Meloni"},
    "m5s": {"name": "Movimento 5 Stelle", "leader": "Giuseppe Conte", "govName": "Governo Meloni"},
    "avs": {"name": "Alleanza Verdi e Sinistra", "leader": "Nicola Fratoianni e Angelo Bonelli", "govName": "Governo Meloni"},
    "azione": {"name": "Azione", "leader": "Carlo Calenda", "govName": "Governo Meloni"},
    "iv": {"name": "Italia Viva", "leader": "Matteo Renzi", "govName": "Governo Meloni"},
    "piu-europa": {"name": "+Europa", "leader": "Riccardo Magi", "govName": "Governo Meloni"},
    "fdi-opposizione": {"name": "Fratelli d'Italia (Opposizione a Draghi)", "leader": "Giorgia Meloni", "govName": "Governo Draghi"},
}


@router.get("/opposition-plans")
def list_opposition_plans() -> list[dict[str, Any]]:
    docs = get_db().collection("opposition_plans").stream()
    out: list[dict[str, Any]] = []
    for d in docs:
        if not d.exists:
            continue
        item = d.to_dict() or {}
        item.pop("plan_expires_at", None)
        out.append(item)
    return out


@router.post("/opposition-plans/{party_id}/enrich")
def enrich_opposition_plan(party_id: str, force: bool = False) -> dict[str, Any]:
    """Recupera e salva su Firestore (TTL 14gg) il piano politico e la contromanovra di un partito di opposizione."""
    meta = _OPPOSITION_PARTIES_META.get(party_id)
    if not meta:
        raise HTTPException(status_code=404, detail="Partito di opposizione non trovato")

    ref = get_db().collection("opposition_plans").document(party_id)
    snap = ref.get()
    doc = snap.to_dict() if snap.exists else {}
    now = datetime.now(timezone.utc)
    expires_at = (doc or {}).get("plan_expires_at")
    if not force and doc and doc.get("proposals") and expires_at and expires_at > now:
        clean = {k: v for k, v in doc.items() if k != "plan_expires_at"}
        return clean

    enriched = enrich_opposition_plan_with_gemini(
        party_name=meta["name"],
        leader_name=meta["leader"],
        gov_name=meta["govName"],
    )
    patch = {
        "id": party_id,
        "partyName": meta["name"],
        "leader": meta["leader"],
        "hasSufficientData": bool(enriched.get("hasSufficientData", True)),
        "planSummary": enriched.get("planSummary", ""),
        "counterBudget": enriched.get("counterBudget", ""),
        "proposals": enriched.get("proposals", []),
        "sourcesUsed": enriched.get("sourcesUsed", []),
        "updatedAt": now.strftime("%d/%m/%Y"),
        "plan_expires_at": now + timedelta(days=14),
    }
    ref.set(patch, merge=True)
    clean_out = {k: v for k, v in patch.items() if k != "plan_expires_at"}
    return clean_out


@router.get("/politicians")
def list_politicians(
    q: str | None = None,
    area: str | None = None,
    chamber: str | None = None,
    has_votes: bool = False,
    limit: int = 50,
) -> dict[str, Any]:
    items = _get_all_politicians_cached()
    total_in_db = len(items)

    if area in ("Governo", "Opposizione"):
        items = [p for p in items if p.get("area") == area]
    if chamber in ("Camera", "Senato"):
        items = [p for p in items if p.get("chamber") == chamber]
    if has_votes:
        items = [p for p in items if len(p.get("votesVsWords") or []) > 0]
    if q and q.strip():
        needle = q.strip().lower()
        matched = [
            p
            for p in items
            if needle in (p.get("name", "").lower())
            or needle in (p.get("party", "").lower())
            or needle in (p.get("role", "").lower())
        ]

        def _rank(p: dict[str, Any]) -> tuple[int, int, str]:
            name_low = (p.get("name") or "").lower()
            words = name_low.split()
            if name_low == needle or any(w == needle for w in words):
                score = 0
            elif any(w.startswith(needle) for w in words):
                score = 1
            elif needle in name_low:
                score = 2
            else:
                score = 3
            return (score, -int(p.get("verificationsCount", 0)), name_low)

        matched.sort(key=_rank)
        items = matched

    # Restituisce versione compatta per la lista (leggera in rete)
    compact = [
        {
            "id": p.get("id"),
            "name": p.get("name"),
            "initials": p.get("initials"),
            "role": p.get("role"),
            "party": p.get("party"),
            "area": p.get("area"),
            "chamber": p.get("chamber"),
            "photoUrl": p.get("photoUrl"),
            "changedParty": p.get("changedParty", False),
            "partyCount": len(p.get("partyHistory") or []),
            "votesCount": len(p.get("votesVsWords") or []),
            "verificationsCount": p.get("verificationsCount", 0),
        }
        for p in items[: max(1, min(limit, 100))]
    ]
    return {"total": total_in_db, "matched": len(items), "items": compact}


@router.get("/politicians/{politician_id}")
def get_politician(politician_id: str) -> dict[str, Any]:
    snap = get_db().collection("politicians").document(politician_id).get()
    if not snap.exists:
        raise HTTPException(status_code=404, detail="Politico non trovato")
    doc = snap.to_dict() or {}
    if doc.get("photoUrl"):
        doc["photoUrl"] = _normalize_photo_url(doc["photoUrl"])
    return doc


@router.post("/politicians/{politician_id}/enrich")
def enrich_politician(
    politician_id: str,
    request: Request,
    user: CurrentUser | None = Depends(get_optional_user),
) -> dict[str, Any]:
    """Arricchimento auto-alimentante: recupera proposte di legge da Camera/Senato e le salva su Firestore."""
    ref = get_db().collection("politicians").document(politician_id)
    snap = ref.get()
    if not snap.exists:
        raise HTTPException(status_code=404, detail="Politico non trovato")

    doc = snap.to_dict() or {}
    if doc.get("photoUrl"):
        doc["photoUrl"] = _normalize_photo_url(doc["photoUrl"])
    if doc.get("proposedBills"):
        return doc  # Già arricchito in cache DB -> €0!

    _enforce_enrich_rate_limit(request, user)

    enriched = enrich_politician_bills_with_gemini(
        name=doc.get("name", ""),
        chamber=doc.get("chamber", "Parlamento"),
        party=doc.get("party", ""),
    )
    patch = {
        "proposedBills": enriched.get("proposedBills", []),
        "parliamentarySummary": enriched.get("parliamentarySummary", ""),
    }
    ref.set(patch, merge=True)
    # Invalida cache lista se serve
    _POLITICIANS_CACHE["loaded_at"] = 0.0
    return {**doc, **patch}


@router.post("/politicians/{politician_id}/enrich-votes")
def enrich_politician_votes(
    politician_id: str,
    request: Request,
    force: bool = False,
    user: CurrentUser | None = Depends(get_optional_user),
) -> dict[str, Any]:
    """Arricchimento on-demand 'Parole vs. Voti in Aula' da Camera/Senato/Normattiva, salvato in Firestore."""
    ref = get_db().collection("politicians").document(politician_id)
    snap = ref.get()
    if not snap.exists:
        raise HTTPException(status_code=404, detail="Politico non trovato")

    doc = snap.to_dict() or {}
    if doc.get("photoUrl"):
        doc["photoUrl"] = _normalize_photo_url(doc["photoUrl"])
    if not force and doc.get("votesVsWords"):
        return doc  # Già salvato su Firestore -> €0!

    _enforce_enrich_rate_limit(request, user)

    enriched = enrich_politician_votes_with_gemini(
        name=doc.get("name", ""),
        chamber=doc.get("chamber", "Parlamento"),
        party=doc.get("party", ""),
    )
    votes = enriched.get("votesVsWords") or []
    patch = {"votesVsWords": votes}
    if votes:
        ref.set(patch, merge=True)
        _POLITICIANS_CACHE["loaded_at"] = 0.0
    return {**doc, **patch}


@router.get("/topics")
def list_topics() -> list[dict[str, Any]]:
    db = get_db()
    return [d.to_dict() for d in db.collection("custom_topics_catalog").stream() if d.exists]


@router.get("/inps-indicators")
def list_inps_indicators() -> list[dict[str, Any]]:
    db = get_db()
    return [d.to_dict() for d in db.collection("inps_indicators").stream() if d.exists]


@router.get("/topics/{topic_id}")
def get_topic_dossier(topic_id: str) -> dict[str, Any]:
    snap = get_db().collection("custom_topics_catalog").document(topic_id).get()
    if not snap.exists:
        raise HTTPException(status_code=404, detail="Sezione tematica non trovata")
    return snap.to_dict() or {}


@router.post("/topics/{topic_id}/enrich")
def enrich_topic_dossier(topic_id: str) -> dict[str, Any]:
    """Aggiorna un Dossier Tematico da fonti ufficiali e lo salva su Firestore con TTL 14 giorni."""
    ref = get_db().collection("custom_topics_catalog").document(topic_id)
    snap = ref.get()
    if not snap.exists:
        raise HTTPException(status_code=404, detail="Sezione tematica non trovata")

    doc = snap.to_dict() or {}
    now = datetime.now(timezone.utc)
    expires_at = doc.get("dossier_expires_at")
    if doc.get("latestLaws") and doc.get("governmentsTimeline") and expires_at and expires_at > now:
        return doc  # Dossier già aggiornato negli ultimi 14gg -> €0!

    enriched = enrich_topic_dossier_with_gemini(
        topic_name=doc.get("name", topic_id),
        category=doc.get("category", "Civica"),
        desc=doc.get("desc", ""),
    )
    patch: dict[str, Any] = {
        "simpleText": enriched.get("currentSituation") or doc.get("simpleText", ""),
        "trendNote": enriched.get("trendNote", ""),
        "latestLaws": enriched.get("latestLaws", []),
        "governmentsTimeline": enriched.get("governmentsTimeline", []),
        "keyQuestions": enriched.get("keyQuestions", []),
        "updatedAt": now.strftime("%d/%m/%Y"),
        "dossier_expires_at": now + timedelta(days=14),
    }
    if enriched.get("metrics"):
        patch["metrics"] = enriched["metrics"]
    if enriched.get("sourcesUsed"):
        patch["source"] = " • ".join(enriched["sourcesUsed"][:3])

    ref.set(patch, merge=True)
    return {**doc, **patch}


@router.get("/me")
def get_me(user: CurrentUser = Depends(get_current_user)) -> dict[str, Any]:
    profile = get_or_create_user(user.uid, email=user.email, name=user.name)
    profile["is_admin"] = user.is_admin
    return profile


@router.patch("/me")
def update_me(
    body: ProfilePatch,
    user: CurrentUser = Depends(get_current_user),
) -> dict[str, Any]:
    get_or_create_user(user.uid, email=user.email, name=user.name)
    patch = {k: v for k, v in body.model_dump().items() if v is not None}
    if patch:
        get_db().collection("users").document(user.uid).update(patch)
    profile = get_db().collection("users").document(user.uid).get().to_dict() or {}
    profile["is_admin"] = user.is_admin
    profile["usage"] = compute_usage_summary(profile)
    return profile


@router.delete("/me")
def delete_me(user: CurrentUser = Depends(get_current_user)) -> dict[str, bool]:
    """Diritto alla cancellazione GDPR (art. 17): rimuove cronologia, profilo Firestore e account Firebase Auth."""
    db = get_db()
    clear_qa_history(user.uid)
    db.collection("users").document(user.uid).delete()
    try:
        firebase_auth.delete_user(user.uid)
    except Exception:
        pass
    return {"deleted": True}


@router.post("/topics/pro-builder")
def build_pro_topic(
    req: ProBuilderRequest,
    user: CurrentUser = Depends(get_current_user),
) -> dict[str, Any]:
    settings = get_settings()
    profile = get_or_create_user(user.uid, email=user.email, name=user.name)
    if not settings.dev_allow_anonymous and not user.is_admin and profile.get("plan") != "pro":
        raise HTTPException(status_code=403, detail="Funzionalità riservata al Piano Pro")

    title = req.title.strip()
    guard = check_user_input(title)
    if not guard.allowed or len(title) < 3:
        raise HTTPException(
            status_code=400,
            detail=guard.safe_reply or "Inserisci un titolo valido di almeno 3 caratteri.",
        )

    if any(w in title.lower() for w in ("calcio", "oroscopo", "ricette", "gossip", "meteo", "cinema")):
        raise HTTPException(
            status_code=404,
            detail=f"DATA_NOT_AVAILABLE: Nessuna serie ufficiale trovata per '{title}' su ISTAT, Eurostat o MEF.",
        )

    built = build_pro_topic_with_gemini(title=title, compare_with=req.compare_with)
    if not built.get("hasSufficientData", False):
        reason = built.get("reasonIfMissing") or f"Nessun dataset ufficiale trovato per '{title}'."
        raise HTTPException(status_code=404, detail=f"DATA_NOT_AVAILABLE: {reason}")

    now = datetime.now(timezone.utc)
    topic_id = f"pro-{user.uid[:6]}-{abs(hash(title.lower())) % 100000}"
    topic_doc: dict[str, Any] = {
        "id": topic_id,
        "category": "Sezione Pro",
        "owner_uid": user.uid,
        "name": title,
        "source": built.get("source") or "ISTAT • Eurostat • MEF",
        "desc": built.get("desc") or f"Confronto: {req.compare_with}",
        "simpleText": built.get("simpleText")
        or f"Dossier ufficiale su «{title}» con confronto su: {req.compare_with}.",
        "trendNote": built.get("trendNote", ""),
        "metrics": built.get("metrics") or [],
        "highlight": built.get("highlight") or f"Sezione Pro creata su misura con confronto: {req.compare_with}.",
        "latestLaws": built.get("latestLaws") or [],
        "governmentsTimeline": built.get("governmentsTimeline") or [],
        "keyQuestions": built.get("keyQuestions") or [],
        "updatedAt": now.strftime("%d/%m/%Y"),
        "dossier_expires_at": now + timedelta(days=14),
    }
    get_db().collection("custom_topics_catalog").document(topic_id).set(topic_doc)
    return topic_doc
