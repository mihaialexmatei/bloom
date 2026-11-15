from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="BLOOM_")

    database_url: str = "postgresql://bloom@localhost:5432/bloom"
    git_commit: str = "dev"
    image_digest: str | None = None
    # The static frontend preview (python -m http.server on 8766) calls the API from the browser.
    cors_origins: list[str] = ["http://127.0.0.1:8766", "http://localhost:8766"]
