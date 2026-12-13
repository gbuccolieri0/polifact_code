"""
Cache Semantica Auto-Alimentante (ADR-08) su Firebase Firestore (`qa_cache` + Vector Search 768d).

Flusso:
1. Calcola embedding 768d della domanda utente.
2. Cerca la domanda più simile su `qa_cache` (COSINE distance <= 0.14).
3. Se trovata e non scaduta -> restituisce subito la risposta dal DB (costo Grounding: €0).
4. Se assente -> Gemini 3.5 + Grounding istituzionale -> se `hasSufficientData` è True,
   salva la risposta + embedding nel DB per i prossimi utenti (TTL: 180gg storico, 14gg attualità).
"""
from __future__ import annotations

import hashlib
import logging
from datetime import datetime, timedelta, timezone
from typing import Any

from firebase_admin import firestore as fb_firestore
from google.cloud.firestore_v1.base_vector_query import DistanceMeasure
from google.cloud.firestore_v1.vector import Vector

from app.core.firestore_client import get_db
from app.services.gemini_service import embed_text_768

logger = logging.getLogger("polifact.qa_cache")

SIMILARITY_DISTANCE_THRESHOLD = 0.14  # ~86%+ cosine similarity


def search_qa_cache(question: str) -> tuple[dict[str, Any] | None, list[float]]:
    """
    Cerca una risposta già salvata e non scaduta in `qa_cache`.
    Restituisce (answer_dict | None, query_embedding) così l'embedding viene riutilizzato in caso di salvataggio.
    """
    try:
        emb = embed_text_768(question)
        if not emb:
            return None, []
    except Exception as exc:
        logger.warning("Embedding fallito (salto cache semantica): %s", exc)
        return None, []

    try:
        db = get_db()
        vector_query = db.collection("qa_cache").find_nearest(
            vector_field="embedding",
            query_vector=Vector(emb),
            distance_measure=DistanceMeasure.COSINE,
            limit=1,
            distance_threshold=SIMILARITY_DISTANCE_THRESHOLD,
        )
        docs = list(vector_query.stream())
        if not docs:
            return None, emb

        doc = docs[0]
        data = doc.to_dict() or {}
        expires_at = data.get("expires_at")
        now = datetime.now(timezone.utc)

        if expires_at and expires_at < now:
            logger.info("Cache hit scaduta per doc %s, aggiorno via Grounding.", doc.id)
            return None, emb

        # Aggiorna hit_count in modo atomico
        try:
            doc.reference.update({"hit_count": fb_firestore.Increment(1)})
        except Exception:
            pass

        answer = data.get("answer")
        if isinstance(answer, dict):
            result = {**answer, "question": question, "fromCache": True}
            logger.info("Semantic QA Cache HIT (doc=%s)", doc.id)
            return result, emb
        return None, emb
    except Exception as exc:
        # Se l'indice vettoriale è ancora in creazione, non bloccare l'utente
        logger.warning("Ricerca qa_cache fallita (%s), procedo con Grounding.", exc)
        return None, emb


def save_qa_cache(
    question: str,
    answer: dict[str, Any],
    embedding: list[float],
    is_historical: bool = False,
) -> None:
    """Salva nel DB la risposta verificata con Grounding così i prossimi utenti la ricevono gratis dal DB."""
    if not embedding:
        return
    if not answer.get("hasSufficientData", True):
        logger.info("Dati insufficienti: risposta NON salvata in qa_cache.")
        return

    try:
        db = get_db()
        now = datetime.now(timezone.utc)
        ttl_days = 180 if is_historical else 14
        doc_id = hashlib.sha256(question.strip().lower().encode("utf-8")).hexdigest()[:24]

        clean_answer = {k: v for k, v in answer.items() if k not in ("hasSufficientData", "isHistorical", "fromCache")}
        db.collection("qa_cache").document(doc_id).set(
            {
                "question_canonical": question.strip(),
                "answer": clean_answer,
                "embedding": Vector(embedding),
                "is_historical": is_historical,
                "hit_count": 1,
                "created_at": now,
                "expires_at": now + timedelta(days=ttl_days),
            }
        )
        logger.info("Salvata nuova risposta verificata in qa_cache (doc=%s, ttl=%dg)", doc_id, ttl_days)
    except Exception as exc:
        logger.warning("Impossibile salvare in qa_cache: %s", exc)
