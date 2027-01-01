"""All settings, from the environment or the .env file in the project folder."""
from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

ENV_FILE = Path(__file__).resolve().parents[3] / ".env" if len(Path(__file__).resolve().parents) > 3 else None


class Settings(BaseSettings):
    # Real environment variables win over the .env file. An empty value means "not set".
    model_config = SettingsConfigDict(env_file=ENV_FILE, env_ignore_empty=True, extra="ignore")

    database_url: str
    database_url_pooled: str | None = None
    ai_service_secret: str = ""  # shared with Express

    llm_api_key: str = ""
    llm_base_url: str = "https://generativelanguage.googleapis.com/v1beta/openai/"
    llm_model: str = "gemini-helium"
    llm_reasoning_effort: str | None = None
    llm_fallback_model: str | None = None
    llm_fallback_base_url: str | None = None
    llm_fallback_api_key: str | None = None
    embed_model: str | None = None

    # Optional: without these two, nothing is traced.
    langfuse_public_key: str | None = None
    langfuse_secret_key: str | None = None
    langfuse_base_url: str = "https://cloud.langfuse.com"


@lru_cache
def get_settings() -> Settings:
    return Settings()


def check_ready():
    """Called when the service starts. A clear message now is better than a strange error later."""
    settings = get_settings()
    if not settings.llm_api_key:
        raise SystemExit("LLM_API_KEY is empty. This service needs a real AI model. (The app works without it, on v1.)")
    if len(settings.ai_service_secret) < 32:
        raise SystemExit("AI_SERVICE_SECRET must be at least 32 characters, and the same in Express.")
