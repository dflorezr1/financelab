from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_prefix="FINANCELAB_"
    )

    database_url: str

    secure_cookies: bool = True
    auth_session_cookie_name: str = "financelab_session"
    csrf_cookie_name: str = "financelab_csrf"
    auth_session_ttl_minutes: int = 720


settings = Settings()
