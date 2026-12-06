from azure.identity import DefaultAzureCredential, get_bearer_token_provider
from openai import AsyncAzureOpenAI, AsyncOpenAI

from bloom.errors import BloomError
from bloom.settings import Settings

EMBEDDING_DIMENSIONS = 1024
BATCH_SIZE = 32
AZURE_API_VERSION = "2024-10-21"
AZURE_SCOPE = "https://cognitiveservices.azure.com/.default"
# EUR per 1M tokens (input, output): Azure OpenAI Data Zone Standard, Poland Central. From the
# Azure Retail Prices API on 7 Nov 2026, USD list price x 0.8977 (the API's own EUR rate).
# Local and unknown models cost 0.
PRICES_EUR_PER_MILLION = {
    "gpt-4.1-mini": (0.395, 1.580),
    "gpt-4.1-nano": (0.0987, 0.395),
    "text-embedding-3-small": (0.0197, 0.0),
}


def make_client(settings: Settings) -> AsyncOpenAI:
    if settings.llm_provider == "azure":
        token_provider = get_bearer_token_provider(DefaultAzureCredential(), AZURE_SCOPE)
        return AsyncAzureOpenAI(
            azure_endpoint=settings.llm_base_url,
            azure_ad_token_provider=token_provider,
            api_version=AZURE_API_VERSION,
            timeout=60,
            max_retries=3,
        )
    return AsyncOpenAI(base_url=settings.llm_base_url, api_key="ollama", timeout=60, max_retries=1)


def cost_eur(model: str, tokens_in: int, tokens_out: int) -> float:
    price_in, price_out = PRICES_EUR_PER_MILLION.get(model, (0.0, 0.0))
    # Six decimals, like the trace_step.cost_eur column, so a stored trace reads back the same.
    return round((tokens_in * price_in + tokens_out * price_out) / 1_000_000, 6)


async def embed(client: AsyncOpenAI, model: str, texts: list[str]) -> tuple[list[list[float]], int]:
    vectors: list[list[float]] = []
    tokens = 0
    for start in range(0, len(texts), BATCH_SIZE):
        inputs = texts[start : start + BATCH_SIZE]
        # Ollama honours dimensions too, so both providers get the same request.
        response = await client.embeddings.create(
            model=model, input=inputs, dimensions=EMBEDDING_DIMENSIONS
        )
        batch = [item.embedding for item in sorted(response.data, key=lambda d: d.index)]
        if len(batch) != len(inputs) or any(len(v) != EMBEDDING_DIMENSIONS for v in batch):
            raise BloomError(
                f"{model} did not return {len(inputs)} vectors of {EMBEDDING_DIMENSIONS}"
            )
        vectors.extend(batch)
        tokens += response.usage.prompt_tokens if response.usage else 0
    return vectors, tokens
