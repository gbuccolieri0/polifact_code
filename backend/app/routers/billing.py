from typing import Any
import stripe
from fastapi import APIRouter, Depends, Header, HTTPException, Request
from firebase_admin import firestore
from pydantic import BaseModel

from app.core.auth import CurrentUser, get_current_user
from app.core.config import get_settings
from app.core.firestore_client import get_db

router = APIRouter(prefix="/api/v1", tags=["billing"])


class CheckoutRequest(BaseModel):
    item: str  # "cittadino" | "pro" | "pack_5" | "pack_10" | "pack_20"


@router.post("/billing/checkout")
def create_checkout_session(
    req: CheckoutRequest,
    user: CurrentUser = Depends(get_current_user),
) -> dict[str, str]:
    settings = get_settings()
    if not settings.stripe_secret_key:
        raise HTTPException(status_code=503, detail="Stripe non ancora configurato")

    stripe.api_key = settings.stripe_secret_key

    price_map = {
        "cittadino": (settings.stripe_price_cittadino, "subscription", {"plan": "cittadino"}),
        "pro": (settings.stripe_price_pro, "subscription", {"plan": "pro"}),
        "pack_5": (settings.stripe_price_pack_5, "payment", {"videos": "5"}),
        "pack_10": (settings.stripe_price_pack_10, "payment", {"videos": "10"}),
        "pack_20": (settings.stripe_price_pack_20, "payment", {"videos": "20"}),
    }

    if req.item not in price_map:
        raise HTTPException(status_code=400, detail="Prodotto non valido")

    price_id, mode, meta = price_map[req.item]
    if not price_id:
        raise HTTPException(status_code=503, detail=f"Price ID mancante per {req.item}")

    session = stripe.checkout.Session.create(
        mode=mode,
        line_items=[{"price": price_id, "quantity": 1}],
        success_url=f"{settings.frontend_url}/?checkout=success",
        cancel_url=f"{settings.frontend_url}/?checkout=cancel",
        customer_email=user.email or None,
        metadata={"uid": user.uid, **meta},
    )
    return {"checkout_url": session.url or ""}


@router.post("/webhooks/stripe")
async def stripe_webhook(
    request: Request,
    stripe_signature: str | None = Header(default=None, alias="Stripe-Signature"),
) -> dict[str, Any]:
    settings = get_settings()
    payload = await request.body()

    try:
        event = stripe.Webhook.construct_event(
            payload=payload,
            sig_header=stripe_signature or "",
            secret=settings.stripe_webhook_secret,
        )
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Firma webhook non valida: {exc}")

    event_type = event.get("type")
    obj = event.get("data", {}).get("object", {})
    meta = obj.get("metadata", {}) or {}
    uid = meta.get("uid")

    if event_type == "checkout.session.completed" and uid:
        db = get_db()
        user_ref = db.collection("users").document(uid)
        if "plan" in meta:
            user_ref.set({"plan": meta["plan"]}, merge=True)
        elif "videos" in meta:
            videos = int(meta["videos"])
            user_ref.set({"extra_video_credits": firestore.Increment(videos)}, merge=True)

    return {"received": True}
