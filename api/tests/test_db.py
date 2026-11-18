from types import SimpleNamespace

import pytest

from bloom import db
from bloom.settings import Settings


def test_local_database_needs_no_password() -> None:
    assert db.connect_kwargs(Settings(database_entra=False)) == {}


def test_azure_database_gets_an_entra_token_as_password(monkeypatch: pytest.MonkeyPatch) -> None:
    scopes: list[str] = []

    def get_token(scope: str) -> SimpleNamespace:
        scopes.append(scope)
        return SimpleNamespace(token="entra-token")

    monkeypatch.setattr(db, "credential", lambda: SimpleNamespace(get_token=get_token))

    assert db.connect_kwargs(Settings(database_entra=True)) == {"password": "entra-token"}
    assert scopes == [db.POSTGRES_SCOPE]
