from __future__ import annotations

import httpx

DEFAULT_LAT = -6.5971
DEFAULT_LON = 106.8060


async def fetch_current_weather(lat: float = DEFAULT_LAT, lon: float = DEFAULT_LON) -> dict:
    """Fetch live weather from Open-Meteo with deterministic local fallback on network timeout."""
    url = (
        f"https://api.open-meteo.com/v1/forecast"
        f"?latitude={lat}&longitude={lon}&current=temperature_2m,relative_humidity_2m,rain"
    )
    try:
        async with httpx.AsyncClient(timeout=4.0) as client:
            resp = await client.get(url)
            resp.raise_for_status()
            current = resp.json().get("current", {})
            return {
                "source": "open-meteo",
                "temperature_c": float(current.get("temperature_2m", 28.0)),
                "humidity_pct": float(current.get("relative_humidity_2m", 78.0)),
                "rain_mm": float(current.get("rain", 0.0)),
            }
    except Exception:
        return {
            "source": "fallback-local",
            "temperature_c": 28.0,
            "humidity_pct": 78.0,
            "rain_mm": 0.0,
        }
