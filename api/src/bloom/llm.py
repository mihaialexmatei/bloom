from azure.identity import DefaultAzureCredential, get_bearer_token_provider
from openai import AsyncAzureOpenAI, AsyncOpenAI

from bloom.errors import BloomError
from bloom.settings import Settings

EMBEDDING_DIMENSIONS = 1024
BATCH_SIZE = 32
AZURE_API_VERSION = "2024-10-21"
AZURE_SCOPE = "https://cognitiveservices.azure.com/.default"


def make_client(settings: Settings) -> AsyncOpenAI:
    if settings.llm_provider == "azure":
        token_provider = get_bearer_token_provider(DefaultAzureCredential(), AZURE_SCOPE)
        return AsyncAzureOpenAI(
            azure_endpoint=settings.llm_base_url,
            azure_ad_token_provider=token_provider,
            api_version=AZURE_API_VERSION,
            timeout=60,
        )
    return AsyncOpenAI(base_url=settings.llm_base_url, api_key="ollama", timeout=60)


async def embed(client: AsyncOpenAI, model: str, texts: list[str]) -> list[list[float]]:
    vectors: list[list[float]] = []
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
    return vectors
