import os
from functools import lru_cache
from pathlib import Path

from dotenv import dotenv_values
from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict

ENV_FILE = Path(__file__).resolve().parents[2] / ".env"


class AppConfig(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=ENV_FILE,
        env_file_encoding="utf-8",
        extra="ignore",
    )
    DATABASE_URL: str
    CHECKPOINT_DB_URL: str
    OPENAI_API_KEY: SecretStr
    OPENAI_API_BASE: str | None = None
    OPENAI_MODEL: str = "gpt-4o-mini"
    SUPPORT_SIGNATURE: str = "Customer Support Team"
    # True: apply pending migrations at startup (local dev).
    # False: only verify at startup; run `python -m src.config.migration_config` in deploy (prod).
    MIGRATE_ON_STARTUP: bool = True
    # Comma-separated browser origins allowed to call the API (the React UI dev server by default).
    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173"


@lru_cache
def get_config() -> AppConfig:
    """Returns the cached application config loaded from the project-root .env."""
    # noinspection PyArgumentList
    return AppConfig()  # pyright: ignore[reportCallIssue]


def export_tracing_env() -> None:
    """LangChain/LangSmith read their settings from os.environ, which pydantic-settings does not populate.
    Copies LANGSMITH_*/LANGCHAIN_* from .env into the environment (real environment variables win)."""
    for key, value in dotenv_values(ENV_FILE).items():
        if key.startswith(("LANGSMITH_", "LANGCHAIN_")) and value and key not in os.environ:
            os.environ[key] = value
