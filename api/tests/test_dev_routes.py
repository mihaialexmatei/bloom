from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from bloom import devtoken
from bloom.main import create_app
from bloom.settings import Settings


@pytest.fixture(autouse=True)
def dev_keys(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(devtoken, "KEY", tmp_path / "key.pem")
    monkeypatch.setattr(devtoken, "JWKS", tmp_path / "public" / "jwks.json")


def client(database_url: str, **settings: object) -> TestClient:
    return TestClient(create_app(Settings(database_url=database_url, **settings)))  # type: ignore[arg-type]


def test_local_sign_in_gives_a_token_the_dev_issuer_would_accept(database_url: str) -> None:
    with client(database_url, dev_routes=True, auth_issuer="bloom-dev") as c:
        token = c.get("/dev/token").json()["token"]
        [key] = c.get("/dev/jwks.json").json()["keys"]
    assert token.count(".") == 2
    assert key["kid"] == devtoken.KID


def test_local_sign_in_is_off_for_a_real_issuer(database_url: str) -> None:
    with client(database_url, dev_routes=True, auth_issuer="https://login.example") as c:
        assert c.get("/dev/token").status_code == 404
        assert c.get("/dev/jwks.json").status_code == 404


def test_local_sign_in_is_off_without_dev_routes(database_url: str) -> None:
    with client(database_url, auth_issuer="bloom-dev") as c:
        assert c.get("/dev/token").status_code == 404


def test_the_web_app_is_served_under_app(database_url: str, tmp_path: Path) -> None:
    (tmp_path / "index.html").write_text("<title>Bloom</title>")
    with client(database_url, web_dir=tmp_path) as c:
        assert "Bloom" in c.get("/app/").text
