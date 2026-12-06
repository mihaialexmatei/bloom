from pathlib import Path

from fastapi.testclient import TestClient

from bloom.main import create_app
from bloom.settings import Settings

UNREACHABLE = "postgresql://bloom@127.0.0.1:1/bloom"


def client(web_dir: Path) -> TestClient:
    (web_dir / "index.html").write_text("<!doctype html><title>Bloom</title>")
    return TestClient(create_app(Settings(database_url=UNREACHABLE, web_dir=web_dir)))


def test_the_web_app_cannot_be_framed_by_another_site(tmp_path: Path) -> None:
    with client(tmp_path) as c:
        response = c.get("/app/")
    policy = response.headers["content-security-policy"]
    assert "frame-ancestors 'self'" in policy
    assert "default-src 'self'" in policy
    assert "object-src 'none'" in policy
    assert response.headers["x-content-type-options"] == "nosniff"


def test_the_web_app_may_reach_the_howest_sign_in_and_its_fonts(tmp_path: Path) -> None:
    with client(tmp_path) as c:
        policy = c.get("/app/").headers["content-security-policy"]
    assert "https://login.microsoftonline.com" in policy
    assert "https://fonts.googleapis.com" in policy
    assert "https://fonts.gstatic.com" in policy


def test_api_answers_are_not_sniffed(tmp_path: Path) -> None:
    with client(tmp_path) as c:
        response = c.get("/health")
    assert response.headers["x-content-type-options"] == "nosniff"


def test_the_barcode_reader_may_compile_its_webassembly(tmp_path: Path) -> None:
    with client(tmp_path) as c:
        policy = c.get("/app/").headers["content-security-policy"]
    assert "script-src 'self' 'wasm-unsafe-eval'" in policy


def test_only_the_web_app_gets_the_policy(tmp_path: Path) -> None:
    with client(tmp_path) as c:
        response = c.get("/health")
    assert "content-security-policy" not in response.headers
