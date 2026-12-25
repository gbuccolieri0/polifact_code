from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import get_settings
from app.routers import billing, catalog, feedback, verify

settings = get_settings()

app = FastAPI(
    title="PoliFact API",
    version="0.2.0",
    description="Backend FastAPI per PoliFact (Firestore EU + Gemini 3.5 Flash + Firebase Auth + Stripe)",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(catalog.router)
app.include_router(verify.router)
app.include_router(billing.router)
app.include_router(feedback.router)


@app.get("/api/v1/health", tags=["system"])
def healthcheck() -> dict[str, str]:
    return {"status": "ok", "project": settings.google_cloud_project}
