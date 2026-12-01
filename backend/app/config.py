import os
from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    APP_NOW: str = "2026-11-11T15:00:00Z"
    COMPANY_TIMEZONE: str = "America/Chicago"
    DATABASE_URL: str = "postgresql://postgres:postgrespassword@localhost:5432/altri_db"
    CORS_ORIGINS: str = "http://localhost:3000,http://127.0.0.1:3000"

    model_config = SettingsConfigDict(env_file=".env", extra="allow")

settings = Settings()
