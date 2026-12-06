from fastapi.testclient import TestClient

from bloom.main import create_app
from bloom.settings import Settings

UNREACHABLE = "postgresql://bloom@127.0.0.1:1/bloom"


def client(database_url: str) -> TestClient:
    return TestClient(create_app(Settings(database_url=database_url)))


def test_health_does_not_depend_on_the_database() -> None:
    with client(UNREACHABLE) as c:
        response = c.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_ready_when_database_is_up(database_url: str) -> None:
    with client(database_url) as c:
        response = c.get("/ready")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}
    assert response.headers["X-Bloom-Knowledge-Chunks"] == "0"


def test_ready_reports_unavailable_database() -> None:
    with client(UNREACHABLE) as c:
        response = c.get("/ready")
    assert response.status_code == 503
    assert response.json() == {"status": "unavailable"}


def test_version_reports_the_build(database_url: str) -> None:
    settings = Settings(database_url=database_url, git_commit="abc123", image_digest="sha256:feed")
    with TestClient(create_app(settings)) as c:
        response = c.get("/version")
    assert response.json() == {"git_commit": "abc123", "image_digest": "sha256:feed"}
