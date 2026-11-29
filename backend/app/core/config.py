from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="FINANCELAB_", extra="ignore")

    database_url: str = (
        "postgresql+psycopg://financelab:local-dev-only@localhost:5432/financelab"
    )


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
