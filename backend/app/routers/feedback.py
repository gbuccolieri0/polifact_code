"""
Feedback utenti (Micro-feedback AI, Feedback Generale App), Lista d'attesa Piani (Beta)
e Pannello Admin Tester (esclusivo per email in `ADMIN_EMAILS`).
"""
from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Literal

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

from app.core.auth import CurrentUser, get_current_user, get_optional_user
from app.core.firestore_client import get_db, get_or_create_user

router = APIRouter(prefix="/api/v1", tags=["feedback-admin"])


class AiFeedbackRequest(BaseModel):
    helpful: bool
    target_type: Literal["qa", "reel"] = "qa"
    target_id: str = ""
    question: str = Field(default="", max_length=400)
    reason: str = Field(default="", max_length=120)
    comment: str = Field(default="", max_length=600)


class AppFeedbackRequest(BaseModel):
    rating: int = Field(ge=1, le=5)
    category: str = Field(default="Generale", max_length=80)
    message: str = Field(default="", max_length=1000)
    page: str = Field(default="", max_length=80)
    email: str = Field(default="", max_length=120)


class WaitlistRequest(BaseModel):
    plan_id: Literal["cittadino", "pro", "pack-5", "pack-10", "pack-20"]
    email: str = Field(default="", max_length=120)
    note: str = Field(default="", max_length=300)


class AdminSwitchPlanRequest(BaseModel):
    plan: Literal["free", "cittadino", "pro"] | None = None
    extra_video_credits: int | None = Field(default=None, ge=0, le=500)
    reset_usage: bool = False


@router.post("/feedback/ai")
def submit_ai_feedback(
    req: AiFeedbackRequest,
    user: CurrentUser | None = Depends(get_optional_user),
) -> dict[str, Any]:
    db = get_db()
    now = datetime.now(timezone.utc)
    doc = {
        "helpful": req.helpful,
        "target_type": req.target_type,
        "target_id": req.target_id,
        "question": req.question.strip(),
        "reason": req.reason.strip(),
        "comment": req.comment.strip(),
        "uid": user.uid if user else "anonymous",
        "email": user.email if user else "",
        "created_at": now,
    }
    _, ref = db.collection("feedback_ai").add(doc)
    return {"ok": True, "id": ref.id}


@router.post("/feedback/app")
def submit_app_feedback(
    req: AppFeedbackRequest,
    user: CurrentUser | None = Depends(get_optional_user),
) -> dict[str, Any]:
    db = get_db()
    now = datetime.now(timezone.utc)
    doc = {
        "rating": req.rating,
        "category": req.category.strip(),
        "message": req.message.strip(),
        "page": req.page.strip(),
        "uid": user.uid if user else "anonymous",
        "email": (user.email if user else "") or req.email.strip(),
        "created_at": now,
    }
    _, ref = db.collection("feedback_app").add(doc)
    return {"ok": True, "id": ref.id}


@router.post("/waitlist")
def submit_waitlist(
    req: WaitlistRequest,
    user: CurrentUser | None = Depends(get_optional_user),
) -> dict[str, Any]:
    db = get_db()
    now = datetime.now(timezone.utc)
    email = (user.email if user else "") or req.email.strip()
    doc = {
        "plan_id": req.plan_id,
        "email": email,
        "note": req.note.strip(),
        "uid": user.uid if user else "anonymous",
        "created_at": now,
    }
    _, ref = db.collection("waitlist_plans").add(doc)
    return {"ok": True, "id": ref.id, "plan_id": req.plan_id}


def _require_admin(user: CurrentUser) -> None:
    if not user.is_admin:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Accesso riservato agli amministratori VotoChiaro.",
        )


@router.post("/admin/switch-plan")
def admin_switch_plan(
    req: AdminSwitchPlanRequest,
    user: CurrentUser = Depends(get_current_user),
) -> dict[str, Any]:
    """Consente all'admin (es. buccolieri79@gmail.com) di cambiare piano/crediti al volo per testare tutto."""
    _require_admin(user)
    get_or_create_user(user.uid, email=user.email, name=user.name)
    patch: dict[str, Any] = {}
    if req.plan is not None:
        patch["plan"] = req.plan
    if req.extra_video_credits is not None:
        patch["extra_video_credits"] = req.extra_video_credits
    if req.reset_usage:
        patch["daily_requests_used"] = 0
        patch["daily_videos_used"] = 0
        patch["daily_qa_used"] = 0
        patch["weekly_requests_used"] = 0
        patch["monthly_videos_used"] = 0
        patch["monthly_qa_used"] = 0
    if patch:
        get_db().collection("users").document(user.uid).update(patch)
    updated = get_or_create_user(user.uid, email=user.email, name=user.name)
    updated["is_admin"] = True
    return updated


@router.get("/admin/overview")
def admin_feedback_overview(
    user: CurrentUser = Depends(get_current_user),
) -> dict[str, Any]:
    """Dashboard rapida solo Admin per leggere feedback AI, feedback app e lista d'attesa piani."""
    _require_admin(user)
    db = get_db()

    def _recent(col: str, limit: int = 12) -> tuple[int, list[dict[str, Any]]]:
        all_docs = [d.to_dict() or {} for d in db.collection(col).stream() if d.exists]
        all_docs.sort(key=lambda x: str(x.get("created_at") or ""), reverse=True)
        items: list[dict[str, Any]] = []
        for x in all_docs[:limit]:
            clean = dict(x)
            if clean.get("created_at"):
                clean["created_at"] = str(clean["created_at"])[:16]
            items.append(clean)
        return len(all_docs), items

    ai_count, ai_items = _recent("feedback_ai")
    app_count, app_items = _recent("feedback_app")
    wl_count, wl_items = _recent("waitlist_plans")

    # Conteggio per piano nella waitlist
    wl_by_plan: dict[str, int] = {}
    for d in db.collection("waitlist_plans").stream():
        if not d.exists:
            continue
        pid = (d.to_dict() or {}).get("plan_id", "altro")
        wl_by_plan[pid] = wl_by_plan.get(pid, 0) + 1

    return {
        "feedback_ai_total": ai_count,
        "feedback_ai_recent": ai_items,
        "feedback_app_total": app_count,
        "feedback_app_recent": app_items,
        "waitlist_total": wl_count,
        "waitlist_by_plan": wl_by_plan,
        "waitlist_recent": wl_items,
    }
