from functools import cache
from typing import Any

from azure.identity import DefaultAzureCredential

from bloom.settings import Settings

POSTGRES_SCOPE = "https://ossrdbms-aad.database.windows.net/.default"


@cache
def credential() -> DefaultAzureCredential:
    return DefaultAzureCredential()


def connect_kwargs(settings: Settings) -> dict[str, Any]:
    if not settings.database_entra:
        return {}
    # Azure Postgres has no passwords: it takes a short-lived Entra token instead.
    return {"password": credential().get_token(POSTGRES_SCOPE).token}
