from collections.abc import Iterator
from datetime import UTC, datetime
from uuid import uuid4

import psycopg
import pytest
from conftest import AUDIENCE, ISSUER, claims, sign
from fastapi.testclient import TestClient

from bloom.main import create_app
from bloom.settings import Settings


@pytest.fixture
def client(database_url: str, jwks_url: str) -> Iterator[TestClient]:
    settings = Settings(
        database_url=database_url,
        auth_issuer=ISSUER,
        auth_audience=AUDIENCE,
        auth_jwks_url=jwks_url,
    )
    with TestClient(create_app(settings)) as test_client:
        yield test_client


def _headers(subject: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {sign(claims(sub=subject))}"}


def test_account_routes_require_sign_in(client: TestClient) -> None:
    assert client.get("/account/export").status_code == 401
    assert client.delete("/account").status_code == 401


def test_export_and_delete_are_owner_scoped_and_complete(
    client: TestClient, database_url: str
) -> None:
    alice_sub = f"gdpr-alice-{uuid4()}"
    bob_sub = f"gdpr-bob-{uuid4()}"
    alice = _headers(alice_sub)
    bob = _headers(bob_sub)

    assert (
        client.put("/profile", headers=alice, json={"diet": "vegetarian", "age": 21}).status_code
        == 200
    )
    assert client.put("/profile", headers=bob, json={"diet": "vegan"}).status_code == 200

    assert (
        client.post(
            "/meals",
            headers=alice,
            json={
                "items": [{"catalog_id": "banana", "grams": 120, "amount_source": "assumed"}],
                "occurred_at": "2026-12-06T12:00:00Z",
            },
        ).status_code
        == 201
    )
    assert client.post("/connect/tokens", headers=alice, json={"name": "Claude"}).status_code == 201
    assert (
        client.post(
            "/review/week",
            headers=alice,
            json={"week_start": datetime(2026, 11, 30, tzinfo=UTC).isoformat()},
        ).status_code
        == 201
    )

    exported = client.get("/account/export", headers=alice)
    assert exported.status_code == 200
    assert "bloom-data.json" in exported.headers["content-disposition"]
    body = exported.json()
    assert body["profile"]["diet"] == "vegetarian"
    assert body["profile"]["age"] == 21
    assert len(body["logs"]) == 1
    assert len(body["weekly_reviews"]) == 1
    assert len(body["mcp_tokens"]) == 1
    assert "token_hash" not in body["mcp_tokens"][0]
    assert body["mcp_tokens"][0]["name"] == "Claude"

    bob_export = client.get("/account/export", headers=bob).json()
    assert bob_export["profile"]["diet"] == "vegan"
    assert bob_export["logs"] == []
    assert bob_export["weekly_reviews"] == []

    deleted = client.delete("/account", headers=alice)
    assert deleted.status_code == 200
    assert deleted.json() == {"deleted": True}

    with psycopg.connect(database_url) as conn:
        alice_row = conn.execute(
            "select id from app_user where entra_subject = %s", (alice_sub,)
        ).fetchone()
        bob_row = conn.execute(
            "select id from app_user where entra_subject = %s", (bob_sub,)
        ).fetchone()
    assert alice_row is None
    assert bob_row is not None

    after = client.get("/account/export", headers=alice).json()
    assert after["profile"] is None
    assert after["logs"] == []
    assert after["weekly_reviews"] == []
    assert after["mcp_tokens"] == []

    bob_after = client.get("/account/export", headers=bob).json()
    assert bob_after["profile"]["diet"] == "vegan"
