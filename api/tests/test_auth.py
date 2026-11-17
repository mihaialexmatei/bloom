import json
import threading
import time
from collections.abc import Iterator
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any
from uuid import uuid4

import jwt
import psycopg
import pytest
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi.testclient import TestClient
from jwt.algorithms import RSAAlgorithm

from bloom.main import create_app
from bloom.settings import Settings

ISSUER = "https://issuer.test"
AUDIENCE = "bloom-api"
KID = "test-key"
KEY = rsa.generate_private_key(public_exponent=65537, key_size=2048)
OTHER_KEY = rsa.generate_private_key(public_exponent=65537, key_size=2048)


@pytest.fixture(scope="module")
def jwks_url(tmp_path_factory: pytest.TempPathFactory) -> Iterator[str]:
    folder: Path = tmp_path_factory.mktemp("jwks")
    jwk = RSAAlgorithm.to_jwk(KEY.public_key(), as_dict=True)
    (folder / "jwks.json").write_text(json.dumps({"keys": [jwk | {"kid": KID, "use": "sig"}]}))
    handler = partial(SimpleHTTPRequestHandler, directory=folder)
    server = ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    yield f"http://127.0.0.1:{server.server_port}/jwks.json"
    server.shutdown()


@pytest.fixture
def client(database_url: str, jwks_url: str) -> Iterator[TestClient]:
    settings = Settings(
        database_url=database_url,
        auth_issuer=ISSUER,
        auth_audience=AUDIENCE,
        auth_jwks_url=jwks_url,
    )
    with TestClient(create_app(settings)) as c:
        yield c


def claims(**changes: Any) -> dict[str, Any]:
    now = int(time.time())
    default = {"iss": ISSUER, "aud": AUDIENCE, "sub": str(uuid4()), "exp": now + 300}
    return {k: v for k, v in (default | changes).items() if v is not None}


def sign(payload: dict[str, Any], key: Any = KEY, algorithm: str = "RS256", kid: str = KID) -> str:
    return jwt.encode(payload, key, algorithm=algorithm, headers={"kid": kid})


def test_valid_token_returns_the_same_user_every_time(
    client: TestClient, database_url: str
) -> None:
    payload = claims()
    headers = {"Authorization": f"Bearer {sign(payload)}"}
    first = client.get("/me", headers=headers)
    second = client.get("/me", headers=headers)
    assert first.status_code == 200
    assert first.json() == second.json()
    with psycopg.connect(database_url) as conn:
        rows = conn.execute(
            "select id from app_user where entra_subject = %s", (payload["sub"],)
        ).fetchall()
    assert [str(row[0]) for row in rows] == [first.json()["id"]]


@pytest.mark.parametrize(
    "authorization",
    [
        pytest.param(None, id="missing header"),
        pytest.param("Basic dXNlcjpwYXNz", id="wrong scheme"),
        pytest.param("Bearer", id="no token"),
        pytest.param("Bearer not-a-jwt", id="malformed token"),
        pytest.param(f"Bearer {sign(claims(exp=int(time.time()) - 60))}", id="expired"),
        pytest.param(f"Bearer {sign(claims(exp=None))}", id="no exp"),
        pytest.param(f"Bearer {sign(claims(sub=None))}", id="no sub"),
        pytest.param(f"Bearer {sign(claims(iss='https://evil.test'))}", id="wrong issuer"),
        pytest.param(f"Bearer {sign(claims(aud='other-api'))}", id="wrong audience"),
        pytest.param(f"Bearer {sign(claims(), key=None, algorithm='none')}", id="alg none"),
        pytest.param(f"Bearer {sign(claims(), key='a' * 32, algorithm='HS256')}", id="HS256"),
        pytest.param(f"Bearer {sign(claims(), key=OTHER_KEY, kid='unknown')}", id="unknown kid"),
        pytest.param(f"Bearer {sign(claims(), key=OTHER_KEY)}", id="wrong key, known kid"),
    ],
)
def test_bad_credentials_are_rejected(client: TestClient, authorization: str | None) -> None:
    headers = {"Authorization": authorization} if authorization else {}
    response = client.get("/me", headers=headers)
    assert response.status_code == 401
    assert response.headers["WWW-Authenticate"] == "Bearer"
    assert response.json() == {"detail": "Not authenticated"}


def test_unconfigured_auth_rejects_valid_tokens(database_url: str) -> None:
    with TestClient(create_app(Settings(database_url=database_url))) as c:
        response = c.get("/me", headers={"Authorization": f"Bearer {sign(claims())}"})
    assert response.status_code == 401
    assert response.headers["WWW-Authenticate"] == "Bearer"


def test_unreachable_key_server_is_unavailable_not_unauthorized(database_url: str) -> None:
    settings = Settings(
        database_url=database_url,
        auth_issuer=ISSUER,
        auth_audience=AUDIENCE,
        auth_jwks_url="http://127.0.0.1:1/jwks.json",
    )
    with TestClient(create_app(settings)) as c:
        response = c.get("/me", headers={"Authorization": f"Bearer {sign(claims())}"})
    assert response.status_code == 503
