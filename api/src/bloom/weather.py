"""The weather outside the window: one call to Open-Meteo per city, kept for ten minutes."""

import logging
import time
from typing import Any, Literal, Protocol

import httpx
from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel

log = logging.getLogger(__name__)

URL = "https://api.open-meteo.com/v1/forecast"
PLACES = {"kortrijk": (50.83, 3.26), "valencia": (39.47, -0.38)}
KEEP_SECONDS = 600

Kind = Literal["clear", "cloudy", "rain", "snow"]


class Weather(BaseModel):
    region: str
    kind: Kind
    cloud_percent: int
    wind_kmh: float
    temperature_c: float
    local_time: str
    sunrise: str
    sunset: str


class Fetch(Protocol):
    async def __call__(self, latitude: float, longitude: float) -> dict[str, Any]: ...


async def open_meteo(latitude: float, longitude: float) -> dict[str, Any]:
    params: dict[str, str | float] = {
        "latitude": latitude,
        "longitude": longitude,
        "current": "weather_code,cloud_cover,wind_speed_10m,temperature_2m",
        "daily": "sunrise,sunset",
        "forecast_days": 1,
        "timezone": "auto",
    }
    async with httpx.AsyncClient(timeout=5) as client:
        response = await client.get(URL, params=params)
        response.raise_for_status()
        data: dict[str, Any] = response.json()
        return data


def kind_of(code: int, cloud_percent: int) -> Kind:
    if 71 <= code <= 77 or code in (85, 86):
        return "snow"
    if 51 <= code <= 67 or 80 <= code <= 82 or code >= 95:
        return "rain"
    if code in (3, 45, 48) or cloud_percent >= 70:
        return "cloudy"
    return "clear"


class WeatherService:
    def __init__(self, fetch: Fetch = open_meteo) -> None:
        self._fetch = fetch
        self._kept: dict[str, tuple[float, Weather]] = {}

    async def now(self, region: str) -> Weather:
        kept = self._kept.get(region)
        if kept and time.monotonic() - kept[0] < KEEP_SECONDS:
            return kept[1]
        latitude, longitude = PLACES[region]
        data = await self._fetch(latitude, longitude)
        current = data["current"]
        cloud_percent = int(current["cloud_cover"])
        weather = Weather(
            region=region,
            kind=kind_of(int(current["weather_code"]), cloud_percent),
            cloud_percent=cloud_percent,
            wind_kmh=float(current["wind_speed_10m"]),
            temperature_c=float(current["temperature_2m"]),
            local_time=current["time"],
            sunrise=data["daily"]["sunrise"][0],
            sunset=data["daily"]["sunset"][0],
        )
        self._kept[region] = (time.monotonic(), weather)
        return weather


router = APIRouter()


@router.get("/weather/{region}", response_model=Weather)
async def weather(region: str, request: Request) -> Weather:
    if region not in PLACES:
        raise HTTPException(status_code=404, detail="unknown region")
    service: WeatherService = request.app.state.weather
    try:
        return await service.now(region)
    except (httpx.HTTPError, KeyError, ValueError) as error:
        log.warning("weather fetch failed: %s", type(error).__name__)
        raise HTTPException(status_code=503, detail="weather is not available") from error
