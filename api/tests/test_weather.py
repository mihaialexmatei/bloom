from typing import Any

import httpx
import pytest
from fastapi.testclient import TestClient

from bloom.main import create_app
from bloom.settings import Settings
from bloom.weather import WeatherService, kind_of

UNREACHABLE = "postgresql://bloom@127.0.0.1:1/bloom"


def reading(code: int = 61, cloud: int = 90) -> dict[str, Any]:
    return {
        "current": {
            "time": "2026-11-18T14:30",
            "weather_code": code,
            "cloud_cover": cloud,
            "wind_speed_10m": 18.4,
            "temperature_2m": 9.1,
        },
        "daily": {"sunrise": ["2026-11-18T08:02"], "sunset": ["2026-11-18T16:55"]},
    }


class Source:
    def __init__(self, data: dict[str, Any] | None = None, fail: bool = False) -> None:
        self.data = data or reading()
        self.fail = fail
        self.calls = 0

    async def __call__(self, latitude: float, longitude: float) -> dict[str, Any]:
        self.calls += 1
        if self.fail:
            raise httpx.ConnectError("no network")
        return self.data


def client(source: Source) -> TestClient:
    settings = Settings(database_url=UNREACHABLE)
    return TestClient(create_app(settings, weather=WeatherService(source)))


@pytest.mark.parametrize(
    ("code", "cloud", "kind"),
    [
        (0, 5, "clear"),
        (2, 40, "clear"),
        (2, 80, "cloudy"),
        (3, 100, "cloudy"),
        (45, 100, "cloudy"),
        (53, 100, "rain"),
        (65, 100, "rain"),
        (81, 100, "rain"),
        (95, 100, "rain"),
        (73, 100, "snow"),
        (86, 100, "snow"),
    ],
)
def test_weather_codes_become_one_of_four_kinds(code: int, cloud: int, kind: str) -> None:
    assert kind_of(code, cloud) == kind


def test_weather_for_a_city() -> None:
    with client(Source()) as c:
        response = c.get("/weather/kortrijk")
    assert response.status_code == 200
    assert response.json() == {
        "region": "kortrijk",
        "kind": "rain",
        "cloud_percent": 90,
        "wind_kmh": 18.4,
        "temperature_c": 9.1,
        "local_time": "2026-11-18T14:30",
        "sunrise": "2026-11-18T08:02",
        "sunset": "2026-11-18T16:55",
    }


def test_weather_is_kept_between_calls() -> None:
    source = Source()
    with client(source) as c:
        c.get("/weather/kortrijk")
        c.get("/weather/kortrijk")
        c.get("/weather/valencia")
    assert source.calls == 2


def test_unknown_region_is_not_found() -> None:
    source = Source()
    with client(source) as c:
        response = c.get("/weather/paris")
    assert response.status_code == 404
    assert source.calls == 0


def test_weather_service_down_is_unavailable() -> None:
    with client(Source(fail=True)) as c:
        response = c.get("/weather/kortrijk")
    assert response.status_code == 503


def test_weather_service_down_is_logged(caplog: pytest.LogCaptureFixture) -> None:
    with caplog.at_level("WARNING"), client(Source(fail=True)) as c:
        c.get("/weather/kortrijk")
    assert "weather fetch failed: ConnectError" in caplog.text
