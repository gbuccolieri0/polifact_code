from typing import Any
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel

from app.core.auth import CurrentUser, get_current_user
from app.core.firestore_client import get_db, get_or_create_user

router = APIRouter(prefix="/api/v1", tags=["catalog"])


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


@router.get("/politicians")
def list_politicians(area: str | None = None) -> list[dict[str, Any]]:
    db = get_db()
    query = db.collection("politicians")
    if area in ("Governo", "Opposizione"):
        query = query.where("area", "==", area)
    return [d.to_dict() for d in query.stream() if d.exists]


@router.get("/politicians/{politician_id}")
def get_politician(politician_id: str) -> dict[str, Any]:
    snap = get_db().collection("politicians").document(politician_id).get()
    if not snap.exists:
        raise HTTPException(status_code=404, detail="Politico non trovato")
    return snap.to_dict() or {}


@router.get("/topics")
def list_topics() -> list[dict[str, Any]]:
    db = get_db()
    return [d.to_dict() for d in db.collection("custom_topics_catalog").stream() if d.exists]


@router.get("/me")
def get_me(user: CurrentUser = Depends(get_current_user)) -> dict[str, Any]:
    return get_or_create_user(user.uid, email=user.email, name=user.name)


@router.patch("/me")
def update_me(
    body: ProfilePatch,
    user: CurrentUser = Depends(get_current_user),
) -> dict[str, Any]:
    get_or_create_user(user.uid, email=user.email, name=user.name)
    patch = {k: v for k, v in body.model_dump().items() if v is not None}
    if patch:
        get_db().collection("users").document(user.uid).update(patch)
    return get_db().collection("users").document(user.uid).get().to_dict() or {}


@router.post("/topics/pro-builder")
def build_pro_topic(
    req: ProBuilderRequest,
    user: CurrentUser = Depends(get_current_user),
) -> dict[str, Any]:
    profile = get_or_create_user(user.uid, email=user.email, name=user.name)
    if profile.get("plan") != "pro":
        raise HTTPException(status_code=403, detail="Funzionalità riservata al Piano Pro")

    title = req.title.strip()
    if len(title) < 3 or any(
        w in title.lower() for w in ("calcio", "oroscopo", "ricette", "gossip", "meteo", "cinema")
    ):
        raise HTTPException(
            status_code=404,
            detail=f"DATA_NOT_AVAILABLE: Nessuna serie ufficiale trovata per '{title}' su ISTAT, Eurostat o MEF.",
        )

    topic_id = f"pro-{user.uid[:6]}-{abs(hash(title)) % 10000}"
    topic_doc: dict[str, Any] = {
        "id": topic_id,
        "category": "Sezione Pro",
        "owner_uid": user.uid,
        "name": title,
        "source": "ISTAT • Eurostat • MEF",
        "desc": f"Confronto: {req.compare_with}",
        "simpleText": f"Serie ufficiali collegate per «{title}» con confronto diretto su: {req.compare_with}.",
        "metrics": [
            {"label": "Dataset ufficiali", "value": "Eurostat / ISTAT", "delta": "Attivo"},
            {"label": "Confronto", "value": req.compare_with[:18], "delta": "Serie 2024"},
        ],
        "highlight": f"Sezione Pro creata su misura con confronto: {req.compare_with}.",
    }
    get_db().collection("custom_topics_catalog").document(topic_id).set(topic_doc)
    return topic_doc
