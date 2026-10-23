from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="BLOOM_")

    database_url: str = "postgresql://bloom@localhost:5432/bloom"
    git_commit: str = "dev"
    image_digest: str | None = None
