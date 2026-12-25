"""
Dispatcher Google Cloud Tasks (`video-verification-queue` su `europe-west1`) -> `polifact-worker` (Cloud Run).
Usa autenticazione OIDC tramite Service Account (`--no-allow-unauthenticated` sul worker).
"""
from __future__ import annotations

import json
import logging

from google.cloud import tasks_v2

from app.core.config import get_settings

logger = logging.getLogger("polifact.tasks")


def enqueue_video_verification(
    verification_id: str,
    url: str,
    platform: str,
    plan_tier: str = "free",
    max_duration_sec: int = 180,
    credit_source: str = "free_weekly",
    user_uid: str = "",
) -> tuple[bool, str]:
    settings = get_settings()
    if not settings.worker_url:
        msg = "WORKER_URL non configurata su polifact-api (completa il Passo 6.3)."
        logger.warning(msg)
        return False, msg

    target_url = f"{settings.worker_url.rstrip('/')}/process"
    try:
        client = tasks_v2.CloudTasksClient()
        parent = client.queue_path(
            settings.google_cloud_project,
            settings.cloud_tasks_location,
            settings.cloud_tasks_queue,
        )
        payload = json.dumps(
            {
                "verification_id": verification_id,
                "url": url,
                "platform": platform,
                "plan_tier": plan_tier,
                "max_duration_sec": max_duration_sec,
                "credit_source": credit_source,
                "user_uid": user_uid,
            }
        ).encode("utf-8")

        task: dict = {
            "http_request": {
                "http_method": tasks_v2.HttpMethod.POST,
                "url": target_url,
                "headers": {"Content-Type": "application/json"},
                "body": payload,
                "oidc_token": {
                    "service_account_email": settings.worker_invoker_sa,
                    "audience": settings.worker_url.rstrip("/"),
                },
            }
        }
        created = client.create_task(request={"parent": parent, "task": task})
        logger.info("Task accodato su Cloud Tasks: %s -> %s", created.name, target_url)
        return True, created.name
    except Exception as exc:
        logger.exception("Errore accodamento Cloud Tasks: %s", exc)
        return False, str(exc)
