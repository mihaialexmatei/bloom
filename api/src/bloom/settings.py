from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="BLOOM_")

    database_url: str = "postgresql://bloom@localhost:5432/bloom"
    git_commit: str = "dev"
    image_digest: str | None = None
    # Meal routes and the dev page have no sign-in yet: only on for local work.
    dev_routes: bool = False
    openai_endpoint: str | None = None
    openai_deployment: str = "gpt-4.1-mini"
    openai_api_version: str = "2024-10-21"
