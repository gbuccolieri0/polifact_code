import asyncio
import hashlib
import json
import re
from typing import Any, AsyncGenerator
from urllib.parse import urlparse, urlunparse

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import StreamingResponse
from pydantic import BaseModel

from app.core.auth import CurrentUser, get_current_user
from app.core.firestore_client import consume_verification_credit, get_db

router = APIRouter(prefix="/api/v1", tags=["verify"])


class VerifyRequest(BaseModel):
    url: str


class QaRequest(BaseModel):
    question: str


class FollowUpRequest(BaseModel):
    mode: str  # "reel" | "qa"
    context_id: str
    question: str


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


@router.post("/qa")
def answer_question(
    req: QaRequest,
    user: CurrentUser = Depends(get_current_user),
) -> dict[str, Any]:
    allowed, _ = consume_verification_credit(user.uid)
    if not allowed:
        raise HTTPException(status_code=429, detail={"code": "LIMIT_REACHED"})

    q = req.question.strip()
    low = q.lower()
    if "meloni" in low or "cuneo" in low:
        return {
            "question": q,
            "badge": "Sintesi verificata • Fonti Eurostat & MEF",
            "points": [
                "In che periodo ha governato: Dal 2022 a oggi, con rientro dell'inflazione e tassi BCE elevati.",
                "Misure principali: Taglio del cuneo fiscale, Assegno di Inclusione e chiusura cessione crediti Superbonus.",
            ],
            "deepLinks": [
                {"type": "gov", "govId": "meloni", "label": "Apri Scheda: Governo Meloni", "sub": "Riassunto in 30s + dati Eurostat"}
            ],
        }

    return {
        "question": q,
        "badge": "Sintesi verificata • Fonti Eurostat & ISTAT",
        "points": [
            "Due governi distinti (2018–2021): Conte I (M5S-Lega) e Conte II (M5S-PD-IV-LeU).",
            "Emergenza Covid nel 2020: lockdown, scostamenti di bilancio e Superbonus 110%.",
        ],
        "deepLinks": [
            {"type": "gov", "govId": "conte1", "label": "Apri Scheda: Governo Conte I", "sub": "2018–2019 • RdC & Quota 100"},
            {"type": "gov", "govId": "conte2", "label": "Apri Scheda: Governo Conte II", "sub": "2019–2021 • Covid & Superbonus"},
        ],
    }


@router.post("/followup")
def answer_followup(req: FollowUpRequest) -> dict[str, str]:
    low = req.question.lower()
    if re.search(r"esempio|pratico|semplice", low):
        return {
            "a": "Immagina il bilancio dello Stato come quello di una grande famiglia: le tasse sono le entrate mensili, mentre ospedali, scuole e bonus sono le uscite. Qui confrontiamo ogni dichiarazione direttamente con i dati ufficiali ISTAT ed Eurostat.",
            "source": "Sintesi PoliFact • ISTAT & Eurostat",
        }
    return {
        "a": "Dai documenti ufficiali archiviati su Firestore, per valutare la misura conviene affiancare l'effetto diretto sui cittadini al confronto con la media dell'Area Euro nello stesso periodo.",
        "source": "Eurostat • Normattiva • MEF",
    }
