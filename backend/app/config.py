from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file="backend/.env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_env: str = "development"
    app_name: str = "Anatomy AI API"
    cors_origins: str = "http://localhost:3016,http://127.0.0.1:3016"

    database_url: str = "postgresql+psycopg://postgres:jass%40%4000@localhost:5432/anatomy_ai"

    ollama_base_url: str = "http://localhost:11434"
    ollama_model: str = "medgemma:latest"
    ollama_timeout_seconds: int = 120

    secret_key: str = "dev-only-change-in-production"
    rate_limit_per_minute: int = 60

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
