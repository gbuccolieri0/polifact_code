from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    google_cloud_project: str = "polifact"
    google_cloud_location: str = "global"
    google_genai_use_vertexai: bool = True
    gemini_model_fast: str = "gemini-3.5-flash"

    cors_origins: str = "http://localhost:5173,https://polifact.web.app,https://polifact.firebaseapp.com"
    free_daily_limit: int = 2
    dev_allow_anonymous: bool = True

    stripe_secret_key: str = ""
    stripe_webhook_secret: str = ""
    stripe_price_cittadino: str = ""
    stripe_price_pro: str = ""
    stripe_price_pack_5: str = ""
    stripe_price_pack_10: str = ""
    stripe_price_pack_20: str = ""
    frontend_url: str = "https://polifact.web.app"

    # Pipeline Video (Step 6 - Cloud Tasks + polifact-worker)
    cloud_tasks_location: str = "europe-west1"
    cloud_tasks_queue: str = "video-verification-queue"
    worker_url: str = ""
    worker_invoker_sa: str = "992714687954-compute@developer.gserviceaccount.com"

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
