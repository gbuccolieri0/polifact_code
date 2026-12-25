from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    google_cloud_project: str = "polifact"
    google_cloud_location: str = "global"
    google_genai_use_vertexai: bool = True
    gemini_model_fast: str = "gemini-3.5-flash"

    cors_origins: str = (
        "https://votochiaro.app,https://www.votochiaro.app,"
        "https://polifact.web.app,https://polifact.firebaseapp.com,http://localhost:5173"
    )
    admin_emails: str = "buccolieri79@gmail.com"
    free_daily_limit: int = 3
    free_weekly_limit: int = 5
    cittadino_daily_video_limit: int = 5
    cittadino_daily_qa_limit: int = 25
    cittadino_monthly_video_limit: int = 30
    cittadino_monthly_qa_limit: int = 200
    pro_daily_video_limit: int = 12
    pro_daily_qa_limit: int = 50
    pro_monthly_video_limit: int = 100
    pro_monthly_qa_limit: int = 500
    dev_allow_anonymous: bool = False

    stripe_secret_key: str = ""
    stripe_webhook_secret: str = ""
    stripe_price_cittadino: str = ""
    stripe_price_pro: str = ""
    stripe_price_pack_5: str = ""
    stripe_price_pack_10: str = ""
    stripe_price_pack_20: str = ""
    frontend_url: str = "https://votochiaro.app"

    # Pipeline Video (Step 6 - Cloud Tasks + polifact-worker)
    cloud_tasks_location: str = "europe-west1"
    cloud_tasks_queue: str = "video-verification-queue"
    worker_url: str = ""
    worker_invoker_sa: str = "992714687954-compute@developer.gserviceaccount.com"

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def admin_email_list(self) -> list[str]:
        return [e.strip().lower() for e in self.admin_emails.split(",") if e.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
