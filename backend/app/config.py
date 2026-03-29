import os

from pathlib import Path


class Settings:
    app_name: str = "LifeHub Ethiopia API"
    secret_key: str = os.environ.get("SECRET_KEY") or "change-me-in-production-use-openssl-rand-32-bytes-hex"
    algorithm: str = "HS256"
    access_token_expire_minutes: int = 60 * 24 * 7
    database_url: str = os.environ.get("DATABASE_URL") or "sqlite:///" + str(
        Path(__file__).resolve().parent.parent / "lifehub.db"
    )
    cors_origins: str = os.environ.get("CORS_ORIGINS") or "*"


settings = Settings()
