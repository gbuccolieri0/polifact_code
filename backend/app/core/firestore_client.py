from datetime import date
from typing import Any
import firebase_admin
from firebase_admin import credentials, firestore
from google.cloud.firestore_v1 import Client

from app.core.config import get_settings

_db: Client | None = None


def init_firebase() -> None:
    if not firebase_admin._apps:
        settings = get_settings()
        # Su Cloud Run usa automaticamente il Service Account del progetto;
        # in locale usa `gcloud auth application-default login` oppure GOOGLE_APPLICATION_CREDENTIALS.
        firebase_admin.initialize_app(
            credentials.ApplicationDefault(),
            {"projectId": settings.google_cloud_project},
        )


def get_db() -> Client:
    global _db
    if _db is None:
        init_firebase()
        _db = firestore.client()
    return _db


def get_or_create_user(uid: str, email: str = "", name: str = "Utente") -> dict[str, Any]:
    db = get_db()
    ref = db.collection("users").document(uid)
    snap = ref.get()
    today = date.today().isoformat()

    if not snap.exists:
        data: dict[str, Any] = {
            "uid": uid,
            "name": name or "Utente",
            "email": email,
            "plan": "free",
            "stripe_customer_id": None,
            "daily_requests_used": 0,
            "daily_reset_date": today,
            "extra_video_credits": 0,
            "alerts_enabled": True,
            "custom_topics": ["immigrazione", "manifestazioni"],
            "saved_verifications": [],
            "followed_politicians": [],
            "notify_coming_soon": {},
        }
        ref.set(data)
        return data

    data = snap.to_dict() or {}
    # Reset automatico del contatore giornaliero al cambio data
    if data.get("daily_reset_date") != today:
        ref.update({"daily_requests_used": 0, "daily_reset_date": today})
        data["daily_requests_used"] = 0
        data["daily_reset_date"] = today
    return data


def consume_verification_credit(uid: str) -> tuple[bool, str]:
    """
    Transazione ACID su Firestore:
    - Piano Cittadino/Pro -> sempre consentito (per ora)
    - Piano Free -> usa quota giornaliera; se esaurita scala 1 credito da `extra_video_credits`.
    """
    db = get_db()
    settings = get_settings()
    ref = db.collection("users").document(uid)
    today = date.today().isoformat()

    @firestore.transactional
    def _txn(transaction: firestore.Transaction) -> tuple[bool, str]:
        snap = ref.get(transaction=transaction)
        if not snap.exists:
            transaction.set(
                ref,
                {
                    "uid": uid,
                    "plan": "free",
                    "daily_requests_used": 1,
                    "daily_reset_date": today,
                    "extra_video_credits": 0,
                },
                merge=True,
            )
            return True, "free_daily"

        data = snap.to_dict() or {}
        plan = data.get("plan", "free")
        used = 0 if data.get("daily_reset_date") != today else int(data.get("daily_requests_used", 0))
        extra = int(data.get("extra_video_credits", 0))

        if plan in ("cittadino", "pro"):
            transaction.update(ref, {"daily_requests_used": used + 1, "daily_reset_date": today})
            return True, plan

        # In modalità test anonima (`dev-user`) consentiamo 25 test/giorno per comodità di sviluppo
        effective_limit = 25 if (uid == "dev-user" and settings.dev_allow_anonymous) else settings.free_daily_limit

        if used < effective_limit:
            transaction.update(ref, {"daily_requests_used": used + 1, "daily_reset_date": today})
            return True, "free_daily"

        if extra > 0:
            transaction.update(ref, {"extra_video_credits": extra - 1})
            return True, f"topup_used:{extra - 1}"

        return False, "LIMIT_REACHED"

    return _txn(db.transaction())
