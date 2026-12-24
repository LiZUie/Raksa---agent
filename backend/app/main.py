from __future__ import annotations

import os
from datetime import datetime, timezone
import httpx
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from app.quant.engine import (
    BundleEvaluation,
    BundleItemInput,
    FreshRescuePlan,
    FreshnessAssessment,
    SupplierCandidate,
    SupplierRecommendation,
    calculate_fresh_rescue_pricing,
    compute_adjusted_shelf_life,
    evaluate_bundle_pricing,
    rank_suppliers,
    route_agent_mode,
)

app = FastAPI(
    title="RAKSA AI Agent API",
    version="0.1.0",
    description="Backend API dan Python Quant Engine untuk pemantauan kesegaran, harga dinamis, dan pengadaan pangan UMKM.",
)

frontend_origin = os.getenv("FRONTEND_ORIGIN", "http://localhost:3000")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[frontend_origin, "http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

DEFAULT_LAT = -6.5971
DEFAULT_LON = 106.8060

DEMO_TELEMETRY: list[dict] = [
    {
        "zone_name": "Rak Penyimpanan Utama",
        "temperature_c": 26.5,
        "humidity_pct": 78.0,
        "source": "seed",
        "recorded_at": datetime.now(timezone.utc).isoformat(),
    }
]

DEMO_PRODUCTS: list[dict] = [
    {
        "id": "prod-tomat",
        "sku": "VEG-TMT-01",
        "name": "Tomat Merah Segar",
        "hpp_idr": 10000,
        "normal_price_idr": 16000,
        "active_price_idr": 16000,
        "stock_kg": 50.0,
        "min_stock_kg": 20.0,
        "base_shelf_life_days": 5,
        "elapsed_hours": 96.0,
        "vision_score": 42,
        "restock_blocked": False,
    },
    {
        "id": "prod-bayam",
        "sku": "VEG-BYM-02",
        "name": "Bayam Hijau Organik",
        "hpp_idr": 7000,
        "normal_price_idr": 12000,
        "active_price_idr": 12000,
        "stock_kg": 6.5,
        "min_stock_kg": 15.0,
        "base_shelf_life_days": 2,
        "elapsed_hours": 6.0,
        "vision_score": 91,
        "restock_blocked": False,
    },
    {
        "id": "prod-wortel",
        "sku": "VEG-WRT-03",
        "name": "Wortel Brastagi",
        "hpp_idr": 9000,
        "normal_price_idr": 15000,
        "active_price_idr": 15000,
        "stock_kg": 38.0,
        "min_stock_kg": 18.0,
        "base_shelf_life_days": 10,
        "elapsed_hours": 48.0,
        "vision_score": 86,
        "restock_blocked": False,
    },
]

DEMO_SUPPLIERS: list[SupplierCandidate] = [
    SupplierCandidate(
        id="sup-puncak",
        name="Tani Cisarua Sejahtera",
        city="Bogor Puncak",
        distance_km=24.5,
        unit_price_idr=7100,
        daily_capacity_kg=80.0,
        reliability_score=0.97,
    ),
    SupplierCandidate(
        id="sup-cianjur",
        name="Koperasi Hijau Cipanas",
        city="Cianjur",
        distance_km=41.0,
        unit_price_idr=6950,
        daily_capacity_kg=150.0,
        reliability_score=0.90,
    ),
    SupplierCandidate(
        id="sup-lembang",
        name="Gapoktan Lembang Lestari",
        city="Bandung Barat",
        distance_km=58.0,
        unit_price_idr=6800,
        daily_capacity_kg=120.0,
        reliability_score=0.94,
    ),
]


class TelemetryInput(BaseModel):
    zone_name: str = "Rak Penyimpanan Utama"
    temperature_c: float = Field(ge=-5.0, le=60.0)
    humidity_pct: float = Field(ge=0.0, le=100.0)
    source: str = "simulator"


class EvaluateRequest(BaseModel):
    sku: str
    hpp_idr: int = Field(gt=0)
    normal_price_idr: int = Field(gt=0)
    stock_kg: float = Field(ge=0)
    min_stock_kg: float = Field(gt=0)
    base_shelf_life_days: int = Field(gt=0)
    elapsed_hours: float = Field(ge=0)
    room_temp_c: float = 26.5
    outdoor_temp_c: float = 28.0
    humidity_pct: float = 78.0
    rain_mm: float = 0.0
    vision_score: int | None = Field(default=None, ge=0, le=100)
    target_discount_pct: float | None = Field(default=None, ge=0.0, le=80.0)
    reorder_qty_kg: float = Field(default=30.0, gt=0)
    restock_blocked: bool = False


class EvaluateResponse(BaseModel):
    sku: str
    mode: str
    freshness: FreshnessAssessment
    rescue_plan: FreshRescuePlan | None = None
    supplier_recommendations: list[SupplierRecommendation] = []


class BundleRequest(BaseModel):
    items: list[BundleItemInput]
    bundle_price_idr: int = Field(gt=0)


@app.get("/health")
def health_check() -> dict[str, str]:
    return {"status": "ok", "service": "raksa-backend"}


@app.get("/api/inventory/demo")
def get_demo_inventory() -> dict:
    return {
        "products": DEMO_PRODUCTS,
        "latest_telemetry": DEMO_TELEMETRY[-1],
        "suppliers": [s.model_dump() for s in DEMO_SUPPLIERS],
    }


@app.post("/api/iot/telemetry")
def ingest_iot_telemetry(payload: TelemetryInput) -> dict:
    entry = {
        **payload.model_dump(),
        "recorded_at": datetime.now(timezone.utc).isoformat(),
    }
    DEMO_TELEMETRY.append(entry)
    if len(DEMO_TELEMETRY) > 50:
        DEMO_TELEMETRY.pop(0)
    return {"status": "recorded", "telemetry": entry}


@app.get("/api/weather/current")
async def get_current_weather(lat: float = DEFAULT_LAT, lon: float = DEFAULT_LON) -> dict:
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
                "temperature_c": current.get("temperature_2m", 28.0),
                "humidity_pct": current.get("relative_humidity_2m", 78.0),
                "rain_mm": current.get("rain", 0.0),
            }
    except Exception:
        return {
            "source": "fallback-local",
            "temperature_c": 28.0,
            "humidity_pct": 78.0,
            "rain_mm": 0.0,
        }


@app.post("/api/quant/evaluate", response_model=EvaluateResponse)
def evaluate_produce(req: EvaluateRequest) -> EvaluateResponse:
    freshness = compute_adjusted_shelf_life(
        base_shelf_life_days=req.base_shelf_life_days,
        elapsed_hours=req.elapsed_hours,
        room_temp_c=req.room_temp_c,
        outdoor_temp_c=req.outdoor_temp_c,
        humidity_pct=req.humidity_pct,
        vision_score=req.vision_score,
    )
    mode = route_agent_mode(
        freshness=freshness,
        stock_kg=req.stock_kg,
        min_stock_kg=req.min_stock_kg,
        rain_mm=req.rain_mm,
        restock_blocked=req.restock_blocked,
    )

    rescue_plan = None
    supplier_recs: list[SupplierRecommendation] = []
    if mode == "MODE_REM":
        rescue_plan = calculate_fresh_rescue_pricing(
            hpp_idr=req.hpp_idr,
            normal_price_idr=req.normal_price_idr,
            stock_kg=req.stock_kg,
            target_discount_pct=req.target_discount_pct,
        )
    elif mode == "MODE_GAS":
        supplier_recs = rank_suppliers(DEMO_SUPPLIERS, required_kg=req.reorder_qty_kg, rain_mm=req.rain_mm)

    return EvaluateResponse(
        sku=req.sku,
        mode=mode,
        freshness=freshness,
        rescue_plan=rescue_plan,
        supplier_recommendations=supplier_recs,
    )


@app.post("/api/quant/bundle-check", response_model=BundleEvaluation)
def check_bundle_margin(req: BundleRequest) -> BundleEvaluation:
    try:
        return evaluate_bundle_pricing(items=req.items, bundle_price_idr=req.bundle_price_idr)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
