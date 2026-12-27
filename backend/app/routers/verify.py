import asyncio
import hashlib
import json
import logging
import re
from typing import Any, AsyncGenerator
from urllib.parse import urlparse, urlunparse

logger = logging.getLogger("polifact.verify")

from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

from app.core.auth import CurrentUser, get_current_user, get_optional_user
from app.core.config import get_settings
from app.core.firestore_client import (
    append_qa_history_followup,
    clear_qa_history,
    consume_guest_trial_credit,
    consume_verification_credit,
    delete_qa_history_item,
    get_db,
    get_or_create_user,
    list_qa_history,
    save_qa_history_thread,
)
from app.core.guardrails import check_user_input
from app.services.gemini_service import (
    answer_civic_question_with_gemini,
    answer_followup_with_gemini,
)
from app.services.qa_cache_service import save_qa_cache, search_qa_cache
from app.services.tasks_service import enqueue_video_verification

router = APIRouter(prefix="/api/v1", tags=["verify"])


PLAN_MAX_DURATION_SEC: dict[str, int] = {
    "free": 180,        # 3 minuti
    "cittadino": 360,   # 6 minuti (include anche i pacchetti ricarica 5/10/20 video)
    "pro": 900,         # 15 minuti
}


class VerifyRequest(BaseModel):
    url: str
    plan_hint: str | None = None    # Usato solo in modalità demo (DEV_ALLOW_ANONYMOUS=true)
    using_pack: bool = False        # True se l'utente sta usando un pacchetto ricarica (livello Cittadino = 6 min)


class QaRequest(BaseModel):
    question: str


class FollowUpTurn(BaseModel):
    q: str
    a: str


class FollowUpRequest(BaseModel):
    mode: str  # "reel" | "qa"
    context_id: str
    question: str
    page_topic: str = ""
    history: list[FollowUpTurn] = []
    thread_id: str | None = None
    title: str | None = None


def normalize_url(raw_url: str) -> tuple[str, str]:
    parsed = urlparse(raw_url.strip())
    # Rimuove parametri tracking (?igsh=..., ?utm_...) per massimizzare i cache hit
    clean = urlunparse((parsed.scheme or "https", parsed.netloc.lower(), parsed.path.rstrip("/"), "", "", ""))
    url_hash = hashlib.sha256(clean.encode("utf-8")).hexdigest()[:24]
    return clean, url_hash


def _extract_guest_keys(request: Request) -> tuple[str, str]:
    """Genera chiavi anonime GDPR-safe per il Guest Trial (1 Reel + 3 Q&A senza login)."""
    xff = (request.headers.get("x-forwarded-for") or "").split(",")[0].strip()
    raw_ip = xff or (request.client.host if request.client else "unknown")
    ip_hash = hashlib.sha256(f"pf-ip:{raw_ip}".encode("utf-8")).hexdigest()[:20]

    raw_guest = (request.headers.get("x-guest-id") or "").strip()
    clean_guest = re.sub(r"[^a-zA-Z0-9_-]", "", raw_guest)[:48]
    guest_key = f"gid_{clean_guest}" if len(clean_guest) >= 8 else f"ip_{ip_hash}"
    return guest_key, ip_hash


@router.get("/feed")
def get_feed(limit: int = 10) -> list[dict[str, Any]]:
    db = get_db()
    docs = (
        db.collection("verifications")
        .where("status", "==", "done")
        .limit(limit)
        .stream()
    )
    return [d.to_dict() for d in docs if d.exists]


@router.post("/verify")
def start_verification(
    req: VerifyRequest,
    request: Request,
    user: CurrentUser | None = Depends(get_optional_user),
) -> dict[str, Any]:
    clean_url, url_hash = normalize_url(req.url)
    db = get_db()
    settings = get_settings()

    is_guest = user is None
    guest_trial_info: dict[str, int] | None = None
    guest_key = ""
    ip_hash = ""

    if is_guest:
        guest_key, ip_hash = _extract_guest_keys(request)
        effective_tier = "free"
        max_duration_sec = PLAN_MAX_DURATION_SEC["free"]
        profile: dict[str, Any] = {}
    else:
        profile = get_or_create_user(user.uid, email=user.email, name=user.name)
        # Determina il livello effettivo di durata video:
        # Free = 3 min | Cittadino o Pacchetto Ricarica = 6 min | Pro = 15 min
        effective_tier = str(profile.get("plan") or "free")
        if settings.dev_allow_anonymous and req.plan_hint in PLAN_MAX_DURATION_SEC:
            effective_tier = req.plan_hint
        if effective_tier == "free" and (req.using_pack or int(profile.get("extra_video_credits") or 0) > 0):
            effective_tier = "cittadino"
        max_duration_sec = PLAN_MAX_DURATION_SEC.get(effective_tier, 180)

    ref = db.collection("verifications").document(url_hash)
    snap = ref.get()

    # 1. Cache Hit immediato per video già classificati fuori tema -> costo €0 e 0 crediti!
    if snap.exists:
        cached_doc = snap.to_dict() or {}
        if cached_doc.get("status") == "not_relevant":
            return {
                "verification_id": url_hash,
                "cached": True,
                "status": "not_relevant",
                "data": cached_doc,
            }

    # 2. Se l'utente è OSPITE: applica prova gratuita 1 Reel (anche su video in cache, così dopo 1 Reel chiede registrazione)
    if is_guest:
        allowed_guest, guest_trial_info = consume_guest_trial_credit(guest_key, ip_hash, kind="video")
        if not allowed_guest:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail={
                    "code": "GUEST_TRIAL_ENDED",
                    "kind": "video",
                    "message": "Hai terminato la prova gratuita video. Crea un account gratis in 5 secondi per continuare con il Piano Free!",
                    "guestTrial": guest_trial_info,
                },
            )

    # 3. Cache Hit intelligente sulla durata -> costo AI €0 solo se il video è completo o copre il piano dell'utente!
    if snap.exists:
        cached_doc = snap.to_dict() or {}
        if cached_doc.get("status") == "done":
            was_truncated = bool(cached_doc.get("truncatedByPlan", False))
            cached_analyzed = int(cached_doc.get("analyzedDurationSeconds") or 0)
            if (not was_truncated) or (cached_analyzed >= max_duration_sec):
                resp: dict[str, Any] = {
                    "verification_id": url_hash,
                    "cached": True,
                    "status": "done",
                    "data": cached_doc,
                }
                if guest_trial_info is not None:
                    resp["guestTrial"] = guest_trial_info
                return resp

    # 4. Controllo limite Free / Fair Use / scala pacchetto ricarica per utenti loggati (transazione ACID)
    if is_guest:
        credit_source = "guest_trial"
        worker_uid = f"guest:{guest_key}"
    else:
        allowed, reason = consume_verification_credit(user.uid, kind="video")
        if not allowed:
            is_daily = reason == "DAILY_LIMIT_REACHED"
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail={
                    "code": reason,
                    "message": (
                        "Hai raggiunto la quota giornaliera del tuo piano: si ripristina automaticamente domani."
                        if is_daily
                        else "Hai raggiunto la quota del tuo piano per questo periodo. Usa una ricarica video o passa a un piano con maggiore capacità."
                    ),
                },
            )
        # Se il credito scalato proviene da un pacchetto ricarica, garantisce sempre livello Cittadino (6 min)
        if reason == "extra_pack" and effective_tier == "free":
            effective_tier = "cittadino"
            max_duration_sec = PLAN_MAX_DURATION_SEC["cittadino"]
        credit_source = "extra_pack" if (reason == "extra_pack" or req.using_pack) else reason
        worker_uid = user.uid

    # 5. Crea record iniziale in coda e invia task asincrono a Cloud Tasks -> polifact-worker
    platform = "Instagram Reel"
    if "tiktok" in clean_url:
        platform = "TikTok"
    elif "youtu" in clean_url:
        platform = "YouTube"
    elif "x.com" in clean_url or "twitter" in clean_url:
        platform = "X"

    ref.set(
        {
            "id": url_hash,
            "original_url": req.url,
            "normalized_url": clean_url,
            "platform": platform,
            "status": "queued",
            "step": 1,
            "step_label": f"Video preso in carico (fino a {max_duration_sec // 60} min)…",
            "credit_source": credit_source,
            "planTierApplied": effective_tier,
            "maxAllowedDurationSeconds": max_duration_sec,
        },
        merge=True,
    )

    enqueued, detail = enqueue_video_verification(
        verification_id=url_hash,
        url=req.url.strip(),
        platform=platform,
        plan_tier=effective_tier,
        max_duration_sec=max_duration_sec,
        credit_source=credit_source,
        user_uid=worker_uid,
    )
    if not enqueued:
        ref.set(
            {
                "status": "failed",
                "error_message": "Il worker di analisi video non è ancora attivo sul server. Completa il deploy di polifact-worker.",
            },
            merge=True,
        )
        return {"verification_id": url_hash, "cached": False, "status": "failed", "detail": detail}

    resp_out: dict[str, Any] = {
        "verification_id": url_hash,
        "cached": False,
        "status": "queued",
        "credit_source": credit_source,
        "plan_tier": effective_tier,
        "max_duration_sec": max_duration_sec,
    }
    if guest_trial_info is not None:
        resp_out["guestTrial"] = guest_trial_info
    return resp_out


@router.get("/verify/{verification_id}")
def get_verification(verification_id: str) -> dict[str, Any]:
    snap = get_db().collection("verifications").document(verification_id).get()
    if not snap.exists:
        raise HTTPException(status_code=404, detail="Verifica non trovata")
    return snap.to_dict() or {}


@router.get("/verify/{verification_id}/stream")
async def stream_verification(verification_id: str) -> StreamingResponse:
    async def event_gen() -> AsyncGenerator[str, None]:
        db = get_db()
        ref = db.collection("verifications").document(verification_id)
        last_step = -1
        last_label = ""

        # Polling leggero su Firestore (max ~240s per coprire anche video Pro fino a 15 min)
        for _ in range(240):
            snap = ref.get()
            if not snap.exists:
                err_payload = json.dumps({"message": "Verifica non trovata."})
                yield f"event: error\ndata: {err_payload}\n\n"
                return

            data = snap.to_dict() or {}
            st = data.get("status", "queued")
            step = int(data.get("step", 1) or 1)
            label = str(data.get("step_label") or "Elaborazione video in corso…")

            if step != last_step or label != last_label:
                last_step = step
                last_label = label
                yield f"event: step\ndata: {json.dumps({'step': step, 'label': label})}\n\n"

            if st == "done":
                yield f"event: done\ndata: {json.dumps(data, default=str)}\n\n"
                return

            if st == "not_relevant":
                payload = {
                    "verification_id": verification_id,
                    "title": data.get("title") or "Contenuto non politico/civico",
                    "irrelevanceReason": data.get("irrelevanceReason")
                    or "Questo video non tratta temi politici, economici o legislativi su cui VotoChiaro può verificare fonti ufficiali.",
                    "creditRefunded": bool(data.get("creditRefunded", False)),
                    "refundNote": data.get("refundNote") or "",
                }
                yield f"event: not_relevant\ndata: {json.dumps(payload, default=str)}\n\n"
                return

            if st == "failed":
                err_msg = data.get("error_message") or "Impossibile analizzare questo video."
                yield f"event: error\ndata: {json.dumps({'message': err_msg})}\n\n"
                return

            await asyncio.sleep(1.0)

        yield f"event: error\ndata: {json.dumps({'message': 'Tempo massimo superato durante l’analisi del video. Riprova tra poco.'})}\n\n"

    return StreamingResponse(
        event_gen(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},
    )


def _load_official_context() -> list[dict[str, Any]]:
    """Carica Governi Eurostat + indicatori ufficiali INPS Open Data da Firestore per il contesto RAG."""
    cleaned: list[dict[str, Any]] = []
    try:
        db = get_db()
        for d in db.collection("governments").stream():
            if not d.exists:
                continue
            item = d.to_dict() or {}
            item.pop("enriched_expires_at", None)
            cleaned.append(item)
        for d in db.collection("inps_indicators").stream():
            if not d.exists:
                continue
            ind = d.to_dict() or {}
            cleaned.append(
                {
                    "type": "inps_official_data",
                    "entity": "INPS",
                    "area": ind.get("area"),
                    "year": ind.get("year"),
                    "title": ind.get("title"),
                    "summary": ind.get("summary"),
                    "metrics": ind.get("metrics"),
                    "sourceUrl": ind.get("sourceUrl"),
                }
            )
    except Exception:
        pass
    return cleaned


@router.post("/qa")
def answer_question(
    req: QaRequest,
    request: Request,
    user: CurrentUser | None = Depends(get_optional_user),
) -> dict[str, Any]:
    q = req.question.strip()
    guard = check_user_input(q)
    if not guard.allowed:
        return {
            "question": q,
            "badge": "VotoChiaro • Neutralità e fonti ufficiali",
            "points": [
                guard.safe_reply or "Richiesta non consentita.",
                "Usa le schede qui sotto per confrontare i risultati dei governi o verificare se ciò che un politico dice nei video corrisponde a come vota in Aula.",
            ],
            "deepLinks": [
                {"type": "compare", "govA": "conte2", "govB": "meloni", "label": "Confronta due Governi", "sub": "Risultati economici e leggi a confronto"},
                {"type": "gov", "govId": "meloni", "label": "Esplora le Schede Governo", "sub": "Dati ufficiali Eurostat"},
            ],
        }

    guest_trial_info: dict[str, int] | None = None
    if user is None:
        guest_key, ip_hash = _extract_guest_keys(request)
        allowed_guest, guest_trial_info = consume_guest_trial_credit(guest_key, ip_hash, kind="qa")
        if not allowed_guest:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail={
                    "code": "GUEST_TRIAL_ENDED",
                    "kind": "qa",
                    "message": "Hai terminato la prova gratuita. Crea un account gratis in 5 secondi per continuare a fare domande e verifiche!",
                    "guestTrial": guest_trial_info,
                },
            )
    else:
        allowed, reason = consume_verification_credit(user.uid, kind="qa")
        if not allowed:
            is_daily = reason == "DAILY_LIMIT_REACHED"
            raise HTTPException(
                status_code=429,
                detail={
                    "code": reason,
                    "message": (
                        "Hai raggiunto la quota giornaliera del tuo piano: si ripristina automaticamente domani."
                        if is_daily
                        else "Hai raggiunto la quota del tuo piano per questo periodo."
                    ),
                },
            )

    # 1. Cerca prima nel DB (Cache Semantica Auto-Alimentante su Firestore Vector Search)
    cached_answer, query_embedding = search_qa_cache(q)
    if cached_answer is not None:
        resp_cached = {**cached_answer}
        if user is not None:
            resp_cached["threadId"] = save_qa_history_thread(user.uid, q, resp_cached)
        if guest_trial_info is not None:
            resp_cached["guestTrial"] = guest_trial_info
        return resp_cached

    # 2. Se non è nel DB -> chiama Gemini 3.5 + Grounding istituzionale (Eurostat + INPS Open Data inclusi)
    context = _load_official_context()
    try:
        answer = answer_civic_question_with_gemini(q, context)
        # 3. Se ha trovato dati ufficiali sufficienti -> riempie il DB per la prossima volta!
        if answer.get("hasSufficientData", True):
            save_qa_cache(
                question=q,
                answer=answer,
                embedding=query_embedding,
                is_historical=bool(answer.get("isHistorical", False)),
            )
        if user is not None:
            answer["threadId"] = save_qa_history_thread(user.uid, q, answer)
        if guest_trial_info is not None:
            answer["guestTrial"] = guest_trial_info
        return answer
    except Exception as exc:
        logger.exception("Gemini QA errore imprevisto: %s", exc)
        return {
            "question": q,
            "badge": "Servizio temporaneamente occupato",
            "intro": "Non sono riuscito a completare la ricerca sulle fonti ufficiali in questo momento.",
            "points": [
                "Riprova tra qualche secondo: la tua domanda non è andata persa e puoi inviarla di nuovo.",
                "Nel frattempo puoi consultare direttamente le schede Governi, Politici e i Dossier tematici.",
            ],
            "deepLinks": [
                {"type": "gov", "govId": "meloni", "label": "Apri Scheda: Governo Meloni", "sub": "Leggi, ministri e dati Eurostat"},
                {"type": "compare", "govA": "conte2", "govB": "meloni", "label": "Confronta due Governi", "sub": "Risultati economici e leggi a confronto"},
            ],
        }


@router.post("/followup")
def answer_followup(
    req: FollowUpRequest,
    request: Request,
    user: CurrentUser | None = Depends(get_optional_user),
) -> dict[str, Any]:
    q = req.question.strip()
    guard = check_user_input(q)
    if not guard.allowed:
        return {"a": guard.safe_reply or "Richiesta non consentita.", "source": "Policy Anti-Bias VotoChiaro", "sourceLinks": []}

    # Conta anche le domande di "Continua il discorso" nel limite Guest Trial (max 3 totali) e Fair Use!
    guest_trial_info: dict[str, int] | None = None
    if user is None:
        guest_key, ip_hash = _extract_guest_keys(request)
        allowed_guest, guest_trial_info = consume_guest_trial_credit(guest_key, ip_hash, kind="qa")
        if not allowed_guest:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail={
                    "code": "GUEST_TRIAL_ENDED",
                    "kind": "qa",
                    "message": "Hai terminato la prova gratuita. Crea un account gratis in 5 secondi per continuare a fare domande e verifiche!",
                    "guestTrial": guest_trial_info,
                },
            )
    else:
        allowed, reason = consume_verification_credit(user.uid, kind="qa")
        if not allowed:
            is_daily = reason == "DAILY_LIMIT_REACHED"
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail={
                    "code": reason,
                    "message": (
                        "Hai raggiunto la quota giornaliera del tuo piano: si ripristina automaticamente domani."
                        if is_daily
                        else "Hai raggiunto la quota del tuo piano per questo periodo."
                    ),
                },
            )

    context = _load_official_context()
    history_dicts = [{"q": t.q, "a": t.a} for t in req.history[-6:]]
    try:
        out = answer_followup_with_gemini(
            question=q,
            mode=req.mode,
            official_context=context,
            page_topic=req.page_topic,
            history=history_dicts,
        )
        if user is not None:
            if req.mode == "qa" and req.thread_id:
                append_qa_history_followup(user.uid, req.thread_id, q, out, mode="qa")
            elif req.mode == "reel" and req.context_id:
                append_qa_history_followup(
                    user.uid,
                    f"reel_{req.context_id}",
                    q,
                    out,
                    mode="reel",
                    verification_id=req.context_id,
                    title=req.title or (req.page_topic.splitlines()[0][:140] if req.page_topic else q),
                )
        if guest_trial_info is not None:
            out["guestTrial"] = guest_trial_info
        return out
    except Exception as exc:
        logger.exception("Gemini FollowUp fallback attivato: %s", exc)
        low = q.lower()
        if re.search(r"esempio|pratico|semplice", low):
            return {
                "a": "Immagina il bilancio dello Stato come quello di una grande famiglia: le tasse sono le entrate mensili, mentre ospedali, scuole e bonus sono le uscite. Qui confrontiamo ogni dichiarazione direttamente con i dati ufficiali ISTAT, INPS ed Eurostat.",
                "source": "Sintesi VotoChiaro • ISTAT, INPS & Eurostat",
                "sourceLinks": [],
            }
        return {
            "a": "Dai documenti ufficiali archiviati su Firestore, per valutare la misura conviene affiancare l'effetto diretto sui cittadini al confronto con la media dell'Area Euro nello stesso periodo.",
            "source": "Eurostat • INPS • Normattiva • MEF",
            "sourceLinks": [],
        }


@router.get("/qa-history")
def get_user_qa_history(
    limit: int = 40,
    user: CurrentUser = Depends(get_current_user),
) -> dict[str, Any]:
    """Cronologia privata delle domande e chat Continua il discorso dell'utente loggato."""
    return {"items": list_qa_history(user.uid, limit=limit)}


@router.delete("/qa-history/{thread_id}")
def remove_user_qa_history_item(
    thread_id: str,
    user: CurrentUser = Depends(get_current_user),
) -> dict[str, bool]:
    ok = delete_qa_history_item(user.uid, thread_id)
    return {"deleted": ok}


@router.delete("/qa-history")
def clear_user_qa_history(
    user: CurrentUser = Depends(get_current_user),
) -> dict[str, Any]:
    deleted = clear_qa_history(user.uid)
    return {"cleared": True, "deleted": deleted}
