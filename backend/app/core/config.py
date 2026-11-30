from functools import lru_cache

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="FINANCELAB_", extra="ignore")

    database_url: str = (
        "postgresql+psycopg://financelab:local-dev-only@localhost:5432/financelab"
    )
    public_registration_enabled: bool = False
    secure_cookies: bool = True
    auth_session_cookie_name: str = "financelab_session"
    csrf_cookie_name: str = "financelab_csrf"
    auth_session_ttl_minutes: int = Field(default=720, gt=0)


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
