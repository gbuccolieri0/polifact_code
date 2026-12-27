from datetime import date, datetime, timezone
from typing import Any
import uuid
import firebase_admin
from firebase_admin import credentials, firestore
from google.cloud.firestore_v1 import Client

from app.core.config import get_settings

_db: Client | None = None


def init_firebase() -> None:
    if not firebase_admin._apps:
        settings = get_settings()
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


def _current_day_key() -> str:
    return date.today().isoformat()


def _current_week_key() -> str:
    iso = date.today().isocalendar()
    return f"{iso.year}-W{iso.week:02d}"


def _current_month_key() -> str:
    today = date.today()
    return f"{today.year}-{today.month:02d}"


def compute_usage_summary(data: dict[str, Any]) -> dict[str, int]:
    """Calcola lato server le percentuali pulite di utilizzo (giornaliero + settimanale/mensile)."""
    settings = get_settings()
    plan = str(data.get("plan") or "free")
    day_key = _current_day_key()
    week_key = _current_week_key()
    month_key = _current_month_key()

    daily_req = int(data.get("daily_requests_used") or 0) if data.get("daily_reset_key") == day_key else 0
    daily_vid = int(data.get("daily_videos_used") or 0) if data.get("daily_reset_key") == day_key else 0
    daily_qa = int(data.get("daily_qa_used") or 0) if data.get("daily_reset_key") == day_key else 0
    weekly_req = int(data.get("weekly_requests_used") or 0) if data.get("weekly_reset_key") == week_key else 0
    monthly_vid = int(data.get("monthly_videos_used") or 0) if data.get("monthly_reset_key") == month_key else 0
    monthly_qa = int(data.get("monthly_qa_used") or 0) if data.get("monthly_reset_key") == month_key else 0

    def _pct(used: int, cap: int) -> int:
        if cap <= 0:
            return 0
        return min(100, int(round((used / cap) * 100)))

    if plan == "pro":
        today_pct = max(
            _pct(daily_vid, settings.pro_daily_video_limit),
            _pct(daily_qa, settings.pro_daily_qa_limit),
        )
        return {
            "todayPct": today_pct,
            "weeklyPct": 0,
            "videosMonthPct": _pct(monthly_vid, settings.pro_monthly_video_limit),
            "qaMonthPct": _pct(monthly_qa, settings.pro_monthly_qa_limit),
        }

    if plan == "cittadino":
        today_pct = max(
            _pct(daily_vid, settings.cittadino_daily_video_limit),
            _pct(daily_qa, settings.cittadino_daily_qa_limit),
        )
        return {
            "todayPct": today_pct,
            "weeklyPct": 0,
            "videosMonthPct": _pct(monthly_vid, settings.cittadino_monthly_video_limit),
            "qaMonthPct": _pct(monthly_qa, settings.cittadino_monthly_qa_limit),
        }

    return {
        "todayPct": _pct(daily_req, settings.free_daily_limit),
        "weeklyPct": _pct(weekly_req, settings.free_weekly_limit),
        "videosMonthPct": 0,
        "qaMonthPct": 0,
    }


def get_or_create_user(uid: str, email: str = "", name: str = "Utente") -> dict[str, Any]:
    db = get_db()
    ref = db.collection("users").document(uid)
    snap = ref.get()
    day_key = _current_day_key()
    week_key = _current_week_key()
    month_key = _current_month_key()

    if not snap.exists:
        data: dict[str, Any] = {
            "uid": uid,
            "name": name or (email.split("@")[0] if email else "Utente"),
            "email": email,
            "plan": "free",
            "stripe_customer_id": None,
            "daily_requests_used": 0,
            "daily_videos_used": 0,
            "daily_qa_used": 0,
            "daily_reset_key": day_key,
            "weekly_requests_used": 0,
            "weekly_reset_key": week_key,
            "monthly_videos_used": 0,
            "monthly_qa_used": 0,
            "monthly_reset_key": month_key,
            "extra_video_credits": 0,
            "alerts_enabled": True,
            "custom_topics": ["immigrazione", "manifestazioni"],
            "saved_verifications": [],
            "followed_politicians": ["meloni", "conte"],
            "notify_coming_soon": {},
        }
        ref.set(data)
        data["usage"] = compute_usage_summary(data)
        return data

    data = snap.to_dict() or {}
    updates: dict[str, Any] = {}
    if data.get("daily_reset_key") != day_key:
        updates["daily_requests_used"] = 0
        updates["daily_videos_used"] = 0
        updates["daily_qa_used"] = 0
        updates["daily_reset_key"] = day_key
    if data.get("weekly_reset_key") != week_key:
        updates["weekly_requests_used"] = 0
        updates["weekly_reset_key"] = week_key
    if data.get("monthly_reset_key") != month_key:
        updates["monthly_videos_used"] = 0
        updates["monthly_qa_used"] = 0
        updates["monthly_reset_key"] = month_key
    if email and not data.get("email"):
        updates["email"] = email
    if updates:
        ref.update(updates)
        data.update(updates)

    # Normalizza valori di default per vecchi documenti
    data.setdefault("daily_requests_used", 0)
    data.setdefault("daily_videos_used", 0)
    data.setdefault("daily_qa_used", 0)
    data.setdefault("weekly_requests_used", 0)
    data.setdefault("monthly_videos_used", 0)
    data.setdefault("monthly_qa_used", 0)
    data.setdefault("extra_video_credits", 0)
    data.setdefault("custom_topics", ["immigrazione", "manifestazioni"])
    data.setdefault("saved_verifications", [])
    data.setdefault("followed_politicians", [])
    data.setdefault("notify_coming_soon", {})
    data["usage"] = compute_usage_summary(data)
    return data


def consume_verification_credit(uid: str, kind: str = "qa") -> tuple[bool, str]:
    """
    Transazione ACID su Firestore con doppia finestra anti-bot (Giornaliera + Settimanale/Mensile):
    - Free: max 3/giorno & 5/settimana (video + Q&A), poi scala `extra_video_credits` (livello Cittadino 6 min).
    - Cittadino: max 5 video & 25 Q&A/giorno · 30 video & 200 Q&A/mese.
    - Pro: max 12 video & 50 Q&A/giorno · 100 video & 500 Q&A/mese.
    """
    db = get_db()
    settings = get_settings()
    ref = db.collection("users").document(uid)
    day_key = _current_day_key()
    week_key = _current_week_key()
    month_key = _current_month_key()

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
                    "daily_videos_used": 1 if kind == "video" else 0,
                    "daily_qa_used": 1 if kind != "video" else 0,
                    "daily_reset_key": day_key,
                    "weekly_requests_used": 1,
                    "weekly_reset_key": week_key,
                    "monthly_videos_used": 1 if kind == "video" else 0,
                    "monthly_qa_used": 1 if kind != "video" else 0,
                    "monthly_reset_key": month_key,
                    "extra_video_credits": 0,
                },
                merge=True,
            )
            return True, "free_weekly"

        data = snap.to_dict() or {}
        plan = str(data.get("plan") or "free")
        same_day = data.get("daily_reset_key") == day_key
        daily_req = int(data.get("daily_requests_used") or 0) if same_day else 0
        daily_vid = int(data.get("daily_videos_used") or 0) if same_day else 0
        daily_qa = int(data.get("daily_qa_used") or 0) if same_day else 0
        weekly_used = 0 if data.get("weekly_reset_key") != week_key else int(data.get("weekly_requests_used") or 0)
        monthly_videos = 0 if data.get("monthly_reset_key") != month_key else int(data.get("monthly_videos_used") or 0)
        monthly_qa = 0 if data.get("monthly_reset_key") != month_key else int(data.get("monthly_qa_used") or 0)
        extra = int(data.get("extra_video_credits") or 0)

        # Piano Cittadino: finestra giornaliera anti-bot + mensile
        if plan == "cittadino":
            if kind == "video":
                if daily_vid >= settings.cittadino_daily_video_limit:
                    return False, "DAILY_LIMIT_REACHED"
                if monthly_videos < settings.cittadino_monthly_video_limit:
                    transaction.update(
                        ref,
                        {
                            "daily_videos_used": daily_vid + 1,
                            "daily_qa_used": daily_qa,
                            "daily_reset_key": day_key,
                            "monthly_videos_used": monthly_videos + 1,
                            "monthly_reset_key": month_key,
                        },
                    )
                    return True, "cittadino"
                if extra > 0:
                    transaction.update(
                        ref,
                        {
                            "extra_video_credits": extra - 1,
                            "daily_videos_used": daily_vid + 1,
                            "daily_qa_used": daily_qa,
                            "daily_reset_key": day_key,
                        },
                    )
                    return True, "extra_pack"
                return False, "LIMIT_REACHED"
            if daily_qa >= settings.cittadino_daily_qa_limit:
                return False, "DAILY_LIMIT_REACHED"
            if monthly_qa < settings.cittadino_monthly_qa_limit:
                transaction.update(
                    ref,
                    {
                        "daily_videos_used": daily_vid,
                        "daily_qa_used": daily_qa + 1,
                        "daily_reset_key": day_key,
                        "monthly_qa_used": monthly_qa + 1,
                        "monthly_reset_key": month_key,
                    },
                )
                return True, "cittadino"
            return False, "LIMIT_REACHED"

        # Piano Pro: finestra giornaliera anti-bot + mensile
        if plan == "pro":
            if kind == "video":
                if daily_vid >= settings.pro_daily_video_limit:
                    return False, "DAILY_LIMIT_REACHED"
                if monthly_videos < settings.pro_monthly_video_limit:
                    transaction.update(
                        ref,
                        {
                            "daily_videos_used": daily_vid + 1,
                            "daily_qa_used": daily_qa,
                            "daily_reset_key": day_key,
                            "monthly_videos_used": monthly_videos + 1,
                            "monthly_reset_key": month_key,
                        },
                    )
                    return True, "pro"
                return False, "LIMIT_REACHED"
            if daily_qa >= settings.pro_daily_qa_limit:
                return False, "DAILY_LIMIT_REACHED"
            if monthly_qa < settings.pro_monthly_qa_limit:
                transaction.update(
                    ref,
                    {
                        "daily_videos_used": daily_vid,
                        "daily_qa_used": daily_qa + 1,
                        "daily_reset_key": day_key,
                        "monthly_qa_used": monthly_qa + 1,
                        "monthly_reset_key": month_key,
                    },
                )
                return True, "pro"
            return False, "LIMIT_REACHED"

        # Piano Free: max 3/giorno & 5/settimana (o 25 in dev anonimo)
        free_limit = 25 if (uid == "dev-user" and settings.dev_allow_anonymous) else settings.free_weekly_limit
        free_daily = 25 if (uid == "dev-user" and settings.dev_allow_anonymous) else settings.free_daily_limit

        # Se l'utente Free ha crediti ricarica e invia un VIDEO oltre il Free, usa il pacchetto ricarica (6 min!)
        if kind == "video" and extra > 0 and (weekly_used >= free_limit or daily_req >= free_daily):
            transaction.update(ref, {"extra_video_credits": extra - 1})
            return True, "extra_pack"

        if daily_req >= free_daily:
            return False, "DAILY_LIMIT_REACHED"

        if weekly_used < free_limit:
            transaction.update(
                ref,
                {
                    "daily_requests_used": daily_req + 1,
                    "daily_reset_key": day_key,
                    "weekly_requests_used": weekly_used + 1,
                    "weekly_reset_key": week_key,
                },
            )
            return True, "free_weekly"

        if kind == "video" and extra > 0:
            transaction.update(ref, {"extra_video_credits": extra - 1})
            return True, "extra_pack"

        return False, "LIMIT_REACHED"

    return _txn(db.transaction())


GUEST_MAX_VIDEOS = 1
GUEST_MAX_QA = 3
GUEST_IP_DAILY_VIDEOS = 3
GUEST_IP_DAILY_QA = 9


def consume_guest_trial_credit(
    guest_key: str,
    ip_hash: str,
    kind: str = "qa",
) -> tuple[bool, dict[str, int]]:
    """
    Prova ospite senza login: max 1 Reel + 3 domande gratis per visitatore,
    con tetto giornaliero per IP hash (anti-bot / anti-incognito, senza salvare IP in chiaro).
    """
    db = get_db()
    today_key = date.today().isoformat()
    guest_ref = db.collection("guest_trials").document(guest_key)
    ip_ref = db.collection("guest_ip_limits").document(f"{ip_hash}_{today_key}")

    @firestore.transactional
    def _txn(transaction: firestore.Transaction) -> tuple[bool, dict[str, int]]:
        g_snap = guest_ref.get(transaction=transaction)
        ip_snap = ip_ref.get(transaction=transaction)

        g_data = g_snap.to_dict() if g_snap.exists else {}
        ip_data = ip_snap.to_dict() if ip_snap.exists else {}

        v_used = int((g_data or {}).get("videos_used") or 0)
        q_used = int((g_data or {}).get("qa_used") or 0)
        ip_v = int((ip_data or {}).get("videos_used") or 0)
        ip_q = int((ip_data or {}).get("qa_used") or 0)

        if kind == "video":
            if v_used >= GUEST_MAX_VIDEOS or ip_v >= GUEST_IP_DAILY_VIDEOS:
                return False, {
                    "videosUsed": v_used,
                    "videosLimit": GUEST_MAX_VIDEOS,
                    "qaUsed": q_used,
                    "qaLimit": GUEST_MAX_QA,
                }
            v_used += 1
            ip_v += 1
        else:
            if q_used >= GUEST_MAX_QA or ip_q >= GUEST_IP_DAILY_QA:
                return False, {
                    "videosUsed": v_used,
                    "videosLimit": GUEST_MAX_VIDEOS,
                    "qaUsed": q_used,
                    "qaLimit": GUEST_MAX_QA,
                }
            q_used += 1
            ip_q += 1

        transaction.set(
            guest_ref,
            {
                "guest_key": guest_key,
                "videos_used": v_used,
                "qa_used": q_used,
                "last_day": today_key,
            },
            merge=True,
        )
        transaction.set(
            ip_ref,
            {
                "ip_hash": ip_hash,
                "day": today_key,
                "videos_used": ip_v,
                "qa_used": ip_q,
            },
            merge=True,
        )
        return True, {
            "videosUsed": v_used,
            "videosLimit": GUEST_MAX_VIDEOS,
            "qaUsed": q_used,
            "qaLimit": GUEST_MAX_QA,
        }

    return _txn(db.transaction())


ENRICH_DAILY_LIMIT = 10


def check_and_consume_enrich_quota(actor_key: str) -> bool:
    """
    Protezione anti-bot sugli endpoint on-demand `/enrich` (chiamata SOLO su cache miss!).
    Consente fino a 10 nuovi arricchimenti AI al giorno per utente/IP; i dati già in DB restano illimitati a €0.
    """
    db = get_db()
    today_key = date.today().isoformat()
    doc_id = f"{actor_key}_{today_key}"
    ref = db.collection("enrich_rate_limits").document(doc_id)

    @firestore.transactional
    def _txn(transaction: firestore.Transaction) -> bool:
        snap = ref.get(transaction=transaction)
        used = int((snap.to_dict() or {}).get("count") or 0) if snap.exists else 0
        if used >= ENRICH_DAILY_LIMIT:
            return False
        transaction.set(
            ref,
            {"actor": actor_key, "day": today_key, "count": used + 1},
            merge=True,
        )
        return True

    try:
        return _txn(db.transaction())
    except Exception:
        return True


# --- Cronologia Domande & Conversazioni utente (`users/{uid}/qa_history/{thread_id}`) ---

QA_HISTORY_MAX_TURNS = 25


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def save_qa_history_thread(
    uid: str,
    question: str,
    answer: dict[str, Any],
    thread_id: str | None = None,
) -> str:
    """Salva una nuova domanda Q&A nella subcollection privata `users/{uid}/qa_history`."""
    tid = (thread_id or uuid.uuid4().hex[:16]).strip()
    now_iso = _now_iso()
    clean_answer = {k: v for k, v in (answer or {}).items() if k not in ("guestTrial", "threadId")}
    doc = {
        "id": tid,
        "mode": "qa",
        "question": (question or "")[:300],
        "answer": clean_answer,
        "followUps": [],
        "createdAt": now_iso,
        "updatedAt": now_iso,
    }
    try:
        db = get_db()
        db.collection("users").document(uid).collection("qa_history").document(tid).set(doc, merge=True)
    except Exception:
        pass
    return tid


def append_qa_history_followup(
    uid: str,
    thread_id: str,
    question: str,
    reply: dict[str, Any],
    *,
    mode: str = "qa",
    verification_id: str | None = None,
    title: str | None = None,
) -> None:
    """Appende un turno di `Continua il discorso` a una conversazione salvata (Q&A o Reel)."""
    tid = (thread_id or "").strip()
    if not tid:
        return
    now_iso = _now_iso()
    turn = {
        "q": (question or "")[:400],
        "a": str(reply.get("a") or "")[:2000],
        "source": str(reply.get("source") or "Fonti ufficiali")[:240],
        "sourceLinks": list(reply.get("sourceLinks") or [])[:6],
        "createdAt": now_iso,
    }
    try:
        db = get_db()
        ref = db.collection("users").document(uid).collection("qa_history").document(tid)
        snap = ref.get()
        if snap.exists:
            data = snap.to_dict() or {}
            turns = list(data.get("followUps") or [])
            turns.append(turn)
            if len(turns) > QA_HISTORY_MAX_TURNS:
                turns = turns[-QA_HISTORY_MAX_TURNS:]
            ref.set({"followUps": turns, "updatedAt": now_iso}, merge=True)
        else:
            ref.set(
                {
                    "id": tid,
                    "mode": "reel" if mode == "reel" else "qa",
                    "question": (title or question or "Approfondimento")[:300],
                    "verificationId": verification_id if mode == "reel" else None,
                    "answer": None,
                    "followUps": [turn],
                    "createdAt": now_iso,
                    "updatedAt": now_iso,
                },
                merge=True,
            )
    except Exception:
        pass


def list_qa_history(uid: str, limit: int = 40) -> list[dict[str, Any]]:
    """Restituisce le ultime conversazioni dell'utente ordinate dalla più recente."""
    try:
        db = get_db()
        docs = (
            db.collection("users")
            .document(uid)
            .collection("qa_history")
            .order_by("updatedAt", direction=firestore.Query.DESCENDING)
            .limit(max(1, min(limit, 60)))
            .stream()
        )
        items: list[dict[str, Any]] = []
        for d in docs:
            if not d.exists:
                continue
            item = d.to_dict() or {}
            item.setdefault("id", d.id)
            item.setdefault("mode", "qa")
            item.setdefault("followUps", [])
            items.append(item)
        return items
    except Exception:
        return []


def delete_qa_history_item(uid: str, thread_id: str) -> bool:
    try:
        db = get_db()
        db.collection("users").document(uid).collection("qa_history").document(thread_id).delete()
        return True
    except Exception:
        return False


def clear_qa_history(uid: str) -> int:
    """Elimina tutta la cronologia Q&A di un utente (usata anche nella cancellazione GDPR)."""
    deleted = 0
    try:
        db = get_db()
        col = db.collection("users").document(uid).collection("qa_history")
        for doc in col.stream():
            doc.reference.delete()
            deleted += 1
    except Exception:
        pass
    return deleted
