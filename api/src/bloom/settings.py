from pathlib import Path
from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="BLOOM_")

    database_url: str = "postgresql://bloom@localhost:5432/bloom"
    # Azure Postgres: sign in with the app's Entra identity instead of a password.
    database_entra: bool = False
    git_commit: str = "dev"
    image_digest: str | None = None
    llm_provider: Literal["ollama", "azure"] = "ollama"
    llm_base_url: str = "http://127.0.0.1:11434/v1"
    embedding_model: str = "qwen3-embedding:0.6b"
    chat_model: str = "qwen3:8b-ctx8k"
    snapshot_dir: Path = Path("snapshots")
    # Chat answers allowed in the last 24 hours, for everyone and per person, so a public link
    # cannot run up the model bill. Red flags are always answered: they need no model.
    daily_answers: int = 300
    daily_answers_per_user: int = 40
    daily_requests_per_user: int = 150
    # MCP tool calls one person may make a day; the log tools call the model.
    mcp_daily_calls: int = 100
    # The public host names the MCP endpoint answers on, besides localhost.
    mcp_hosts: list[str] = []
    auth_issuer: str | None = None
    auth_audience: str | None = None
    auth_jwks_url: str | None = None
    # The folder with the web app (web/ in the repository). When set, it is served under /app/.
    web_dir: Path | None = None
    # The /dev/meal and /dev/sport test pages and the local sign-in: only on for local work.
    dev_routes: bool = False
    # "fake" reads meals without a model, for local work without Ollama; "model" uses chat_model.
    meal_parser: Literal["fake", "model"] = "fake"
    # How unknown foods get suggestions: "spelling", or "meaning" through the embedding model.
    food_matcher: Literal["spelling", "meaning"] = "spelling"
    # Suggestions for an exercise name the catalog doesn't know (never a match on its own).
    exercise_matcher: Literal["spelling", "meaning"] = "spelling"
    # Goal ladders: "fake" reads goals with rules and uses the table ladder, "model" drafts them.
    goal_planner: Literal["fake", "model"] = "fake"
    # "model" arrives with the model review agent (LlmReviewAgent).
    review_agent: Literal["fake"] = "fake"
    # Meal photos: "fake" reads a fixed plate, "model" uses the vision model.
    photo_parser: Literal["fake", "model"] = "fake"
    vision_model: str = "qwen2.5vl"
    # Barcodes: "fake" knows a few fixed products, "off" asks Open Food Facts.
    barcode_lookup: Literal["fake", "off"] = "fake"
    # Open Food Facts asks apps to name themselves; a contact can be added here later.
    off_user_agent: str = "Bloom/1.0 (student project)"
    # The same choice for sport sentences.
    sport_parser: Literal["fake", "model"] = "fake"
