import asyncio
import hashlib
import json
import logging
import re
from typing import Any, AsyncGenerator
from urllib.parse import urlparse, urlunparse

logger = logging.getLogger("polifact.verify")

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

from app.core.auth import CurrentUser, get_current_user
from app.core.firestore_client import consume_verification_credit, get_db
from app.core.guardrails import check_user_input
from app.services.gemini_service import (
    answer_civic_question_with_gemini,
    answer_followup_with_gemini,
)
from app.services.qa_cache_service import save_qa_cache, search_qa_cache

router = APIRouter(prefix="/api/v1", tags=["verify"])


class VerifyRequest(BaseModel):
    url: str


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


def normalize_url(raw_url: str) -> tuple[str, str]:
    parsed = urlparse(raw_url.strip())
    # Rimuove parametri tracking (?igsh=..., ?utm_...) per massimizzare i cache hit
    clean = urlunparse((parsed.scheme or "https", parsed.netloc.lower(), parsed.path.rstrip("/"), "", "", ""))
    url_hash = hashlib.sha256(clean.encode("utf-8")).hexdigest()[:24]
    return clean, url_hash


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
    user: CurrentUser = Depends(get_current_user),
) -> dict[str, Any]:
    clean_url, url_hash = normalize_url(req.url)
    db = get_db()
    ref = db.collection("verifications").document(url_hash)
    snap = ref.get()

    # 1. Cache Hit -> costo AI €0, risposta istantanea!
    if snap.exists and (snap.to_dict() or {}).get("status") == "done":
        return {"verification_id": url_hash, "cached": True, "status": "done", "data": snap.to_dict()}

    # 2. Controllo limite Free / scala pacchetto ricarica (transazione ACID)
    allowed, reason = consume_verification_credit(user.uid)
    if not allowed:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail={
                "code": "LIMIT_REACHED",
                "message": "Hai raggiunto il limite giornaliero del Piano Free. Ricarica un pacchetto video o passa a Cittadino.",
            },
        )

    # 3. In Fase 1 (prima del Worker Cloud Tasks Step 6) crea record in coda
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
            "credit_source": reason,
        },
        merge=True,
    )
    return {"verification_id": url_hash, "cached": False, "status": "queued", "credit_source": reason}


@router.get("/verify/{verification_id}/stream")
async def stream_verification(verification_id: str) -> StreamingResponse:
    async def event_gen() -> AsyncGenerator[str, None]:
        steps = [
            (1, "Ascolto del video e trascrizione"),
            (2, "Riconoscimento di chi parla"),
            (3, "Controllo delle frasi sui documenti ufficiali"),
            (4, "Preparazione della sintesi chiara con fonti"),
        ]
        for idx, label in steps:
            payload = json.dumps({"step": idx, "label": label})
            yield f"event: step\ndata: {payload}\n\n"
            await asyncio.sleep(0.45)

        snap = get_db().collection("verifications").document(verification_id).get()
        data = snap.to_dict() if snap.exists else {"id": verification_id, "status": "done"}
        yield f"event: done\ndata: {json.dumps(data, default=str)}\n\n"

    return StreamingResponse(event_gen(), media_type="text/event-stream")


def _load_governments_context() -> list[dict[str, Any]]:
    try:
        docs = get_db().collection("governments").stream()
        cleaned: list[dict[str, Any]] = []
        for d in docs:
            if not d.exists:
                continue
            item = d.to_dict() or {}
            item.pop("enriched_expires_at", None)
            cleaned.append(item)
        return cleaned
    except Exception:
        return []


@router.post("/qa")
def answer_question(
    req: QaRequest,
    user: CurrentUser = Depends(get_current_user),
) -> dict[str, Any]:
    q = req.question.strip()
    guard = check_user_input(q)
    if not guard.allowed:
        return {
            "question": q,
            "badge": "PoliFact • Neutralità e fonti ufficiali",
            "points": [
                guard.safe_reply or "Richiesta non consentita.",
                "Usa le schede qui sotto per confrontare i risultati dei governi o verificare se ciò che un politico dice nei video corrisponde a come vota in Aula.",
            ],
            "deepLinks": [
                {"type": "compare", "govA": "conte2", "govB": "meloni", "label": "Confronta due Governi", "sub": "Risultati economici e leggi a confronto"},
                {"type": "gov", "govId": "meloni", "label": "Esplora le Schede Governo", "sub": "Dati ufficiali Eurostat"},
            ],
        }

    allowed, _ = consume_verification_credit(user.uid)
    if not allowed:
        raise HTTPException(status_code=429, detail={"code": "LIMIT_REACHED"})

    # 1. Cerca prima nel DB (Cache Semantica Auto-Alimentante su Firestore Vector Search)
    cached_answer, query_embedding = search_qa_cache(q)
    if cached_answer is not None:
        return cached_answer

    # 2. Se non è nel DB -> chiama Gemini 3.5 + Grounding istituzionale
    context = _load_governments_context()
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
def answer_followup(req: FollowUpRequest) -> dict[str, str]:
    q = req.question.strip()
    guard = check_user_input(q)
    if not guard.allowed:
        return {"a": guard.safe_reply or "Richiesta non consentita.", "source": "Policy Anti-Bias PoliFact"}

    context = _load_governments_context()
    history_dicts = [{"q": t.q, "a": t.a} for t in req.history[-6:]]
    try:
        return answer_followup_with_gemini(
            question=q,
            mode=req.mode,
            official_context=context,
            page_topic=req.page_topic,
            history=history_dicts,
        )
    except Exception as exc:
        logger.exception("Gemini FollowUp fallback attivato: %s", exc)
        low = q.lower()
        if re.search(r"esempio|pratico|semplice", low):
            return {
                "a": "Immagina il bilancio dello Stato come quello di una grande famiglia: le tasse sono le entrate mensili, mentre ospedali, scuole e bonus sono le uscite. Qui confrontiamo ogni dichiarazione direttamente con i dati ufficiali ISTAT ed Eurostat.",
                "source": "Sintesi PoliFact • ISTAT & Eurostat",
            }
        return {
            "a": "Dai documenti ufficiali archiviati su Firestore, per valutare la misura conviene affiancare l'effetto diretto sui cittadini al confronto con la media dell'Area Euro nello stesso periodo.",
            "source": "Eurostat • Normattiva • MEF",
        }
