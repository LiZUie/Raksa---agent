from __future__ import annotations

import csv
import io
import os
import time
import uuid
from collections import defaultdict, deque
from datetime import datetime, timedelta, timezone
from typing import Any, Literal

from dotenv import load_dotenv
from fastapi import FastAPI, File, Form, Header, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from app.db.repository import Repository, create_repository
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
    recommend_apply_timing,
    route_agent_mode,
)
from app.services.importer import fetch_csv_from_url, parse_inventory_csv
from app.services.pdf import build_fresh_rescue_pdf, build_purchase_order_pdf
from app.services.storage import LOCAL_ARTIFACTS_DIR, store_artifact
from app.services.telegram import send_telegram_notification
from app.services.weather import DEFAULT_LAT, DEFAULT_LON, fetch_current_weather

load_dotenv()

app = FastAPI(
    title="RAKSA AI Agent API",
    version="0.2.0",
    description="Backend API, Supabase Persistence, Python Quant Engine, PDF & Telegram untuk RAKSA.",
)

raw_origins = os.getenv("FRONTEND_ORIGIN", "http://localhost:3000")
allowed_origins = sorted({o.strip() for o in raw_origins.split(",") if o.strip()} | {"http://localhost:3000"})
app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

LOCAL_ARTIFACTS_DIR.mkdir(parents=True, exist_ok=True)
app.mount("/artifacts", StaticFiles(directory=LOCAL_ARTIFACTS_DIR), name="artifacts")

repo: Repository = create_repository()


class SlidingWindowLimiter:
    """In-memory per-IP rate limiter protecting LLM and execution endpoints."""

    def __init__(self, max_requests: int = 120, window_seconds: int = 60) -> None:
        self.max_requests = max_requests
        self.window_seconds = window_seconds
        self._hits: dict[str, deque[float]] = defaultdict(deque)

    def check(self, key: str) -> None:
        now = time.monotonic()
        bucket = self._hits[key]
        while bucket and now - bucket[0] > self.window_seconds:
            bucket.popleft()
        if len(bucket) >= self.max_requests:
            raise HTTPException(status_code=429, detail="Terlalu banyak permintaan, coba beberapa detik lagi.")
        bucket.append(now)


rate_limiter = SlidingWindowLimiter(max_requests=int(os.getenv("RATE_LIMIT_PER_MIN", "120")))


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


class DraftRunRequest(BaseModel):
    batch_id: str
    vision_score: int | None = Field(default=None, ge=0, le=100)
    rain_mm_override: float | None = Field(default=None, ge=0.0)
    reorder_qty_kg: float = Field(default=30.0, gt=0)


class DecisionOverrides(BaseModel):
    discount_pct: float | None = Field(default=None, ge=0.0, le=80.0)
    bundle_name: str | None = None
    bundle_price_idr: int | None = Field(default=None, gt=0)
    bundle_items: list[BundleItemInput] | None = None
    reorder_qty_kg: float | None = Field(default=None, gt=0)
    supplier_id: str | None = None


class DecideRequest(BaseModel):
    run_id: str
    action: Literal["approve", "modify", "reject"]
    apply_timing: Literal["IMMEDIATE", "NEXT_DAY"] = "IMMEDIATE"
    scheduled_for: str | None = None
    overrides: DecisionOverrides | None = None
    reason: str | None = None


class AdjustStockRequest(BaseModel):
    sku: str
    qty_units: int | None = Field(default=None, gt=0)
    physical_units: int | None = Field(default=None, ge=0)
    qty_kg: float | None = Field(default=None, gt=0)
    physical_stock_kg: float | None = Field(default=None, ge=0)
    reason_type: Literal["SHELF_PICKUP", "RECONCILE", "VISION_SYNC"] = "SHELF_PICKUP"
    note: str | None = None


class VisionObserveRequest(BaseModel):
    sku: str
    observed_units: int = Field(ge=0)
    freshness_score: int | None = Field(default=None, ge=0, le=100)
    sync_to_shelf: bool = True
    note: str | None = None


class CheckoutItem(BaseModel):
    sku: str
    qty_units: int | None = Field(default=None, gt=0)
    qty_kg: float | None = Field(default=None, gt=0)


class CheckoutRequest(BaseModel):
    items: list[CheckoutItem] = Field(min_length=1)


class ScheduledExecuteRequest(BaseModel):
    run_id: str | None = None
    force: bool = True


def _client_ip(request: Request) -> str:
    return request.client.host if request.client else "local"


def _next_morning_wib_iso() -> str:
    wib = timezone(timedelta(hours=7))
    tomorrow = (datetime.now(wib) + timedelta(days=1)).replace(hour=6, minute=0, second=0, microsecond=0)
    return tomorrow.isoformat()


def _is_schedule_due(scheduled_for: str | None) -> bool:
    if not scheduled_for:
        return False
    try:
        dt = datetime.fromisoformat(scheduled_for)
    except ValueError:
        return False
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt <= datetime.now(timezone.utc)


async def _activate_scheduled_run(run: dict[str, Any]) -> dict[str, Any]:
    """Execute a previously scheduled NEXT_DAY Mode REM run onto the storefront."""
    proposed = run.get("proposed_payload") or {}
    ctx = proposed["batch"]
    fp = dict(run.get("final_payload") or {})
    plan = fp.get("rescue_plan") or proposed.get("rescue_plan") or {}
    discount_pct = float(plan.get("discount_pct", 0.0))
    recommended_price = int(plan["recommended_price_idr"])
    promo_label = fp.get("promo_label") or f"Fresh-Rescue -{int(round(discount_pct))}%"

    mutation = repo.apply_mode_rem_mutation(
        product_id=ctx["id"],
        active_price_idr=recommended_price,
        promo_label=promo_label,
        restock_blocked=True,
        bundle_product=fp.get("bundle_draft"),
    )
    pdf_url = fp.get("pdf_url")
    tg_msg = (
        f"[RAKSA Jadwal Aktif] {ctx['name']} kini aktif promo {promo_label} "
        f"(Rp{recommended_price:,}/kg). Restock dikunci. PDF: {pdf_url or '-'}"
    )
    tg_res = await send_telegram_notification(tg_msg)
    fp["mutation"] = mutation
    fp["executed_at"] = datetime.now(timezone.utc).isoformat()
    fp["execution_telegram"] = tg_res
    updated = repo.update_agent_run(run_id=run["id"], state="EXECUTED", final_payload=fp)
    audit = repo.append_audit_log(
        run_id=run["id"],
        event_type="MODE_REM_SCHEDULED_EXECUTED",
        actor="scheduler",
        summary=f"Jadwal Mode REM aktif pada {ctx['name']}: {promo_label}, RESTOCK_BLOCKED aktif.",
        artifact_pdf_url=pdf_url,
        telegram_status=tg_res["status"],
        metadata=fp,
    )
    return {"run": updated, "audit": audit}


async def _run_due_scheduled_runs(force: bool = False, run_id: str | None = None) -> list[dict[str, Any]]:
    scheduled = repo.list_agent_runs(state="SCHEDULED")
    if not scheduled:
        return []
    results: list[dict[str, Any]] = []
    for run in scheduled:
        if run_id and run["id"] != run_id:
            continue
        scheduled_for = (run.get("final_payload") or {}).get("scheduled_for")
        if force or _is_schedule_due(scheduled_for):
            results.append(await _activate_scheduled_run(run))
    return results


def _to_supplier_candidates(rows: list[dict[str, Any]]) -> list[SupplierCandidate]:
    return [
        SupplierCandidate(
            id=r["id"],
            name=r["name"],
            city=r["city"],
            distance_km=float(r["distance_km"]),
            unit_price_idr=int(r["unit_price_idr"]),
            daily_capacity_kg=float(r["daily_capacity_kg"]),
            reliability_score=float(r["reliability_score"]),
        )
        for r in rows
    ]


async def _build_draft_for_batch(
    batch_id: str,
    vision_score: int | None = None,
    rain_mm_override: float | None = None,
    reorder_qty_kg: float = 30.0,
) -> dict[str, Any]:
    ctx = repo.get_batch_context(batch_id)
    if not ctx:
        raise HTTPException(status_code=404, detail=f"Batch {batch_id} tidak ditemukan.")

    snapshot = repo.get_inventory_snapshot()
    latest_iot = snapshot["latest_telemetry"]
    weather = await fetch_current_weather()
    rain_mm = rain_mm_override if rain_mm_override is not None else float(weather["rain_mm"])

    eff_vision = vision_score if vision_score is not None else int(ctx["vision_score"])
    freshness = compute_adjusted_shelf_life(
        base_shelf_life_days=int(ctx["base_shelf_life_days"]),
        elapsed_hours=float(ctx["elapsed_hours"]),
        room_temp_c=float(latest_iot["temperature_c"]),
        outdoor_temp_c=float(weather["temperature_c"]),
        humidity_pct=float(latest_iot["humidity_pct"]),
        vision_score=eff_vision,
    )
    mode = route_agent_mode(
        freshness=freshness,
        stock_kg=float(ctx["stock_kg"]),
        min_stock_kg=float(ctx["min_stock_kg"]),
        rain_mm=rain_mm,
        restock_blocked=bool(ctx["restock_blocked"]),
    )

    proposed_payload: dict[str, Any] = {
        "batch": ctx,
        "weather": {**weather, "rain_mm": rain_mm},
        "iot": latest_iot,
        "freshness": freshness.model_dump(),
        "mode": mode,
        "recommended_timing": recommend_apply_timing(freshness) if mode == "MODE_REM" else "IMMEDIATE",
    }
    if mode == "MODE_REM":
        plan = calculate_fresh_rescue_pricing(
            hpp_idr=int(ctx["hpp_idr"]),
            normal_price_idr=int(ctx["normal_price_idr"]),
            stock_kg=float(ctx["stock_kg"]),
        )
        proposed_payload["rescue_plan"] = plan.model_dump()
        proposed_payload["promo_label"] = f"Fresh-Rescue -{int(round(plan.discount_pct))}%"
    elif mode == "MODE_GAS":
        suppliers = _to_supplier_candidates(repo.get_suppliers_for_sku(ctx["sku"]))
        recs = rank_suppliers(suppliers, required_kg=reorder_qty_kg, rain_mm=rain_mm)
        proposed_payload["supplier_recommendations"] = [r.model_dump() for r in recs]

    trace_steps = [
        {"step": "iot_weather", "detail": f"Suhu rak {latest_iot['temperature_c']}°C, cuaca {weather['source']} ({rain_mm} mm hujan)"},
        {"step": "quant_freshness", "detail": f"Skor efektif {freshness.effective_freshness_score}%, sisa {freshness.remaining_days} hari ({freshness.status})"},
        {"step": "routing", "detail": f"Rute keputusan: {mode}"},
    ]
    state = "NORMAL" if mode == "NORMAL" else "PENDING_APPROVAL"
    run_id = f"run-{uuid.uuid4().hex[:10]}"
    return repo.create_agent_run(
        run_id=run_id,
        batch_id=batch_id,
        mode=mode,
        state=state,
        trace_steps=trace_steps,
        proposed_payload=proposed_payload,
    )


async def _check_proactive_alerts(
    trigger_source: str,
    target_skus: list[str] | None = None,
    shrinkage_pct: float = 0.0,
    shrinkage_units: int = 0,
) -> list[dict[str, Any]]:
    """Proactively draft HITL runs and notify owner when stock, unit shrinkage, or IoT crosses thresholds."""
    snapshot = repo.get_inventory_snapshot()
    latest_iot = snapshot["latest_telemetry"]
    room_temp = float(latest_iot["temperature_c"])
    humidity = float(latest_iot["humidity_pct"])
    iot_anomaly = room_temp >= 30.0 or humidity >= 88.0

    pending_batches = {r["batch_id"]: r for r in repo.list_agent_runs(state="PENDING_APPROVAL")}
    candidates = [
        p for p in snapshot["products"]
        if p.get("batch_id") and (target_skus is None or p["sku"] in target_skus)
    ]

    alerts: list[dict[str, Any]] = []
    for item in candidates:
        batch_id = item["batch_id"]
        low_stock = float(item["stock_kg"]) <= float(item["min_stock_kg"]) and not bool(item["restock_blocked"])
        wilting = item["freshness_status"] in ("MULAI_LAYU", "KRITIS") or int(item["vision_score"]) < 70
        shrink_anomaly = shrinkage_pct >= 15.0 or shrinkage_units >= 5

        if not (iot_anomaly or low_stock or wilting or shrink_anomaly):
            continue

        run = pending_batches.get(batch_id)
        if not run:
            draft = await _build_draft_for_batch(batch_id=batch_id)
            if draft["state"] != "PENDING_APPROVAL" and not shrink_anomaly:
                continue
            run = draft
            if run["state"] == "PENDING_APPROVAL":
                pending_batches[batch_id] = run

        reasons: list[str] = []
        if iot_anomaly:
            reasons.append(f"suhu/kelembapan ruang {room_temp}°C/{humidity}%")
        if shrink_anomaly:
            reasons.append(f"selisih jumlah rak {shrinkage_units} {item['unit']} ({shrinkage_pct}%)")
        if low_stock:
            reasons.append(f"stok tersisa {item['stock_units']} {item['unit']} ({item['stock_kg']} kg)")
        if wilting:
            reasons.append(f"status {item['freshness_status']} ({item['vision_score']}%)")

        alert_mode = "AUDIT_SELISIH" if (shrink_anomaly and run["state"] != "PENDING_APPROVAL") else run["mode"]
        summary = (
            f"[Peringatan Proaktif {alert_mode}] {item['name']} ({item['sku']}): "
            f"{', '.join(reasons)}. Menunggu tinjauan & persetujuan pemilik."
        )
        tg_res = await send_telegram_notification(summary)
        audit = repo.append_audit_log(
            run_id=run["id"],
            event_type="PROACTIVE_ALERT",
            actor="raksa_agent",
            summary=summary,
            telegram_status=tg_res["status"],
            metadata={"trigger": trigger_source, "sku": item["sku"], "mode": alert_mode},
        )
        alerts.append({"run_id": run["id"], "sku": item["sku"], "mode": alert_mode, "summary": summary, "audit": audit})
    return alerts


@app.get("/health")
def health_check() -> dict[str, str]:
    return {"status": "ok", "service": "raksa-backend", "db": repo.backend_kind}


@app.get("/api/inventory/demo")
async def get_demo_inventory() -> dict[str, Any]:
    await _run_due_scheduled_runs(force=False)
    return repo.get_inventory_snapshot()


@app.post("/api/inventory/demo/reset")
def reset_demo_inventory() -> dict[str, Any]:
    snapshot = repo.reset_demo_data()
    repo.append_audit_log(
        run_id=None,
        event_type="DEMO_RESET",
        actor="operator",
        summary="Dataset demo direset ulang ke kondisi awal.",
    )
    return {"status": "reset", **snapshot}


@app.post("/api/inventory/import")
async def import_inventory(
    file: UploadFile | None = File(default=None),
    sheets_url: str | None = Form(default=None),
    csv_text: str | None = Form(default=None),
) -> dict[str, Any]:
    """Import produce batches from uploaded CSV file, Google Sheets URL, or raw CSV text."""
    raw_csv: str | None = None
    source_label = "csv_text"

    if file is not None:
        raw_bytes = await file.read()
        raw_csv = raw_bytes.decode("utf-8-sig")
        source_label = f"upload:{file.filename or 'inventory.csv'}"
    elif sheets_url:
        try:
            raw_csv = await fetch_csv_from_url(sheets_url)
            source_label = "google_sheets"
        except Exception as exc:
            raise HTTPException(status_code=400, detail=f"Gagal mengunduh CSV dari tautan: {exc}") from exc
    elif csv_text:
        raw_csv = csv_text

    if not raw_csv:
        raise HTTPException(status_code=400, detail="Kirim file CSV, sheets_url, atau csv_text.")

    try:
        rows = parse_inventory_csv(raw_csv)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    result = repo.upsert_inventory_rows(rows)
    repo.append_audit_log(
        run_id=None,
        event_type="INVENTORY_IMPORT",
        actor="operator",
        summary=f"Import {result['imported_count']} baris komoditas dari {source_label}.",
    )
    return {"status": "imported", **result, "snapshot": repo.get_inventory_snapshot()}


@app.post("/api/inventory/adjust")
async def adjust_inventory_stock(req: AdjustStockRequest, request: Request) -> dict[str, Any]:
    """Record shelf pickup or unit reconciliation so shelf count and checkout stock stay identical."""
    rate_limiter.check(_client_ip(request))
    delta_units = -abs(req.qty_units) if (req.qty_units is not None and req.physical_units is None) else None
    delta_kg = -abs(req.qty_kg) if (req.qty_kg is not None and req.physical_stock_kg is None and delta_units is None and req.physical_units is None) else None
    try:
        adj = repo.adjust_batch_stock(
            sku=req.sku,
            delta_units=delta_units,
            physical_units=req.physical_units,
            delta_kg=delta_kg,
            physical_stock_kg=req.physical_stock_kg,
            reason_type=req.reason_type,
            note=req.note,
        )
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    alerts = await _check_proactive_alerts(
        trigger_source=req.reason_type,
        target_skus=[req.sku],
        shrinkage_pct=float(adj["shrinkage_pct"]),
        shrinkage_units=int(adj["shrinkage_units"]),
    )
    return {
        "status": "adjusted",
        "adjustment": adj,
        "proactive_alerts": alerts,
        "products": repo.list_storefront_products(),
    }


@app.post("/api/vision/observe")
async def observe_shelf_units(req: VisionObserveRequest, request: Request) -> dict[str, Any]:
    """Sync camera-detected shelf item count with checkout inventory and alert on unit leakage."""
    rate_limiter.check(_client_ip(request))
    products = repo.list_storefront_products()
    target = next((p for p in products if p["sku"] == req.sku), None)
    if not target:
        raise HTTPException(status_code=404, detail=f"SKU {req.sku} tidak ditemukan.")

    old_units = int(target["stock_units"])
    missing_units = max(0, old_units - req.observed_units)
    missing_pct = round((missing_units / old_units) * 100.0, 1) if old_units > 0 and missing_units > 0 else 0.0

    adjustment = None
    if req.sync_to_shelf:
        adjustment = repo.adjust_batch_stock(
            sku=req.sku,
            physical_units=req.observed_units,
            reason_type="VISION_SYNC",
            note=req.note or f"Kamera mendeteksi {req.observed_units} {target['unit']} di rak",
            freshness_score_override=req.freshness_score,
        )

    alerts = await _check_proactive_alerts(
        trigger_source="vision_observe",
        target_skus=[req.sku],
        shrinkage_pct=missing_pct,
        shrinkage_units=missing_units,
    )
    return {
        "status": "observed",
        "sku": req.sku,
        "unit": target["unit"],
        "system_units_before": old_units,
        "observed_units": req.observed_units,
        "missing_units": missing_units,
        "missing_pct": missing_pct,
        "synced_to_checkout": req.sync_to_shelf,
        "adjustment": adjustment,
        "proactive_alerts": alerts,
        "products": repo.list_storefront_products(),
    }


@app.post("/api/iot/telemetry")
async def ingest_iot_telemetry(payload: TelemetryInput) -> dict[str, Any]:
    entry = repo.record_telemetry(
        zone_name=payload.zone_name,
        temperature_c=payload.temperature_c,
        humidity_pct=payload.humidity_pct,
        source=payload.source,
    )
    alerts = await _check_proactive_alerts(trigger_source="iot_telemetry")
    return {"status": "recorded", "telemetry": entry, "proactive_alerts": alerts}


@app.get("/api/iot/telemetry")
def get_iot_telemetry_history(limit: int = 30) -> dict[str, Any]:
    return {"history": repo.list_telemetry(limit=min(max(limit, 1), 100))}


@app.get("/api/weather/current")
async def get_current_weather(lat: float = DEFAULT_LAT, lon: float = DEFAULT_LON) -> dict[str, Any]:
    return await fetch_current_weather(lat=lat, lon=lon)


@app.post("/api/quant/evaluate", response_model=EvaluateResponse)
def evaluate_produce(req: EvaluateRequest, request: Request) -> EvaluateResponse:
    rate_limiter.check(_client_ip(request))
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
        suppliers = _to_supplier_candidates(repo.get_suppliers_for_sku(req.sku))
        supplier_recs = rank_suppliers(suppliers, required_kg=req.reorder_qty_kg, rain_mm=req.rain_mm)

    return EvaluateResponse(
        sku=req.sku,
        mode=mode,
        freshness=freshness,
        rescue_plan=rescue_plan,
        supplier_recommendations=supplier_recs,
    )


@app.post("/api/quant/bundle-check", response_model=BundleEvaluation)
def check_bundle_margin(req: BundleRequest, request: Request) -> BundleEvaluation:
    rate_limiter.check(_client_ip(request))
    try:
        return evaluate_bundle_pricing(items=req.items, bundle_price_idr=req.bundle_price_idr)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.post("/api/agent/draft")
async def create_agent_draft(req: DraftRunRequest, request: Request) -> dict[str, Any]:
    """Create a PENDING_APPROVAL checkpoint run for a batch using IoT, weather, and Quant Engine."""
    rate_limiter.check(_client_ip(request))
    return await _build_draft_for_batch(
        batch_id=req.batch_id,
        vision_score=req.vision_score,
        rain_mm_override=req.rain_mm_override,
        reorder_qty_kg=req.reorder_qty_kg,
    )


@app.get("/api/agent/runs/{run_id}")
def get_agent_run_status(run_id: str) -> dict[str, Any]:
    run = repo.get_agent_run(run_id)
    if not run:
        raise HTTPException(status_code=404, detail=f"Run {run_id} tidak ditemukan.")
    return run


@app.post("/api/agent/decide")
async def decide_agent_run(
    req: DecideRequest,
    request: Request,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
) -> dict[str, Any]:
    """Execute or reject a PENDING_APPROVAL agent run with Idempotency-Key protection."""
    rate_limiter.check(_client_ip(request))
    if not idempotency_key:
        raise HTTPException(status_code=400, detail="Header Idempotency-Key wajib disertakan.")

    existing = repo.get_agent_run_by_idempotency(idempotency_key)
    if existing:
        return {"status": "idempotent_replay", "run": existing}

    run = repo.get_agent_run(req.run_id)
    if not run:
        raise HTTPException(status_code=404, detail=f"Run {req.run_id} tidak ditemukan.")
    if run["state"] != "PENDING_APPROVAL":
        raise HTTPException(status_code=409, detail=f"Run berada pada status {run['state']}, tidak dapat diproses ulang.")

    if req.action == "reject":
        reason_text = req.reason or "Ditolak oleh pengelola pada gerbang HITL."
        updated = repo.update_agent_run(
            run_id=run["id"],
            state="REJECTED",
            idempotency_key=idempotency_key,
            final_payload={"action": "reject", "reason": reason_text},
        )
        audit = repo.append_audit_log(
            run_id=run["id"],
            event_type="HITL_REJECTED",
            actor="owner",
            summary=f"Keputusan {run['mode']} ditolak: {reason_text}",
            metadata={"reason": reason_text},
        )
        return {"status": "rejected", "run": updated, "audit": audit}

    proposed = run["proposed_payload"]
    ctx = proposed["batch"]
    mode = run["mode"]
    overrides = req.overrides or DecisionOverrides()

    if mode == "MODE_REM":
        plan = calculate_fresh_rescue_pricing(
            hpp_idr=int(ctx["hpp_idr"]),
            normal_price_idr=int(ctx["normal_price_idr"]),
            stock_kg=float(ctx["stock_kg"]),
            target_discount_pct=overrides.discount_pct
            if overrides.discount_pct is not None
            else proposed.get("rescue_plan", {}).get("discount_pct"),
        )
        if not plan.within_safe_margin:
            raise HTTPException(
                status_code=400,
                detail=f"Harga promo {plan.recommended_price_idr} berada di bawah batas aman HPP {plan.break_even_price_idr}.",
            )

        bundle_payload = None
        if overrides.bundle_items and overrides.bundle_price_idr:
            bundle_eval = evaluate_bundle_pricing(overrides.bundle_items, overrides.bundle_price_idr)
            if not bundle_eval.is_profitable:
                raise HTTPException(status_code=400, detail="Harga paket masak berada di bawah batas aman HPP.")
            bundle_name = overrides.bundle_name or f"Paket Hemat {ctx['name']}"
            bundle_payload = {
                "id": f"prod-bnd-{run['id'][-4:]}",
                "sku": f"BND-{ctx['sku'][-3:]}-{run['id'][-3:].upper()}",
                "name": bundle_name,
                "hpp_idr": bundle_eval.total_hpp_idr,
                "normal_price_idr": sum(int(ctx["normal_price_idr"] * i.qty_kg) for i in overrides.bundle_items),
                "active_price_idr": bundle_eval.bundle_price_idr,
                "promo_label": "Paket Fresh-Rescue",
                "stock_qty": max(5.0, min(20.0, float(ctx["stock_kg"]))),
            }

        promo_label = f"Fresh-Rescue -{int(round(plan.discount_pct))}%"
        pdf_bytes = build_fresh_rescue_pdf(
            run_id=run["id"],
            sku=ctx["sku"],
            product_name=ctx["name"],
            stock_kg=float(ctx["stock_kg"]),
            normal_price_idr=int(ctx["normal_price_idr"]),
            active_price_idr=plan.recommended_price_idr,
            break_even_idr=plan.break_even_price_idr,
            recovered_cash_idr=plan.recovered_cash_idr,
            promo_label=promo_label if req.apply_timing == "IMMEDIATE" else f"{promo_label} (Terjadwal Besok)",
        )
        pdf_url = await store_artifact(f"fresh_rescue_{run['id']}.pdf", pdf_bytes)

        if req.apply_timing == "NEXT_DAY":
            scheduled_at = req.scheduled_for or _next_morning_wib_iso()
            tg_msg = (
                f"[RAKSA Jadwal Besok] {ctx['name']} dijadwalkan diskon {plan.discount_pct}% "
                f"(Rp{plan.recommended_price_idr:,}/kg) mulai {scheduled_at}. PDF: {pdf_url}"
            )
            tg_res = await send_telegram_notification(tg_msg)
            final_payload = {
                "action": req.action,
                "apply_timing": "NEXT_DAY",
                "scheduled_for": scheduled_at,
                "rescue_plan": plan.model_dump(),
                "promo_label": promo_label,
                "bundle_draft": bundle_payload,
                "pdf_url": pdf_url,
                "telegram": tg_res,
            }
            updated = repo.update_agent_run(
                run_id=run["id"],
                state="SCHEDULED",
                idempotency_key=idempotency_key,
                final_payload=final_payload,
            )
            audit = repo.append_audit_log(
                run_id=run["id"],
                event_type="MODE_REM_SCHEDULED",
                actor="owner",
                summary=f"Mode REM dijadwalkan untuk besok ({scheduled_at}) pada {ctx['name']}: harga hari ini tetap normal.",
                artifact_pdf_url=pdf_url,
                telegram_status=tg_res["status"],
                metadata=final_payload,
            )
            return {"status": "scheduled", "run": updated, "audit": audit}

        mutation = repo.apply_mode_rem_mutation(
            product_id=ctx["id"],
            active_price_idr=plan.recommended_price_idr,
            promo_label=promo_label,
            restock_blocked=True,
            bundle_product=bundle_payload,
        )
        tg_msg = (
            f"[RAKSA Fresh-Rescue] {ctx['name']} ({ctx['stock_kg']} kg) aktif diskon {plan.discount_pct}% "
            f"menjadi Rp{plan.recommended_price_idr:,}/kg. Restock dikunci. PDF: {pdf_url}"
        )
        tg_res = await send_telegram_notification(tg_msg)
        final_payload = {
            "action": req.action,
            "apply_timing": "IMMEDIATE",
            "rescue_plan": plan.model_dump(),
            "mutation": mutation,
            "pdf_url": pdf_url,
            "telegram": tg_res,
        }
        summary = f"Mode REM disetujui untuk {ctx['name']}: {promo_label}, RESTOCK_BLOCKED aktif."

    elif mode == "MODE_GAS":
        suppliers = _to_supplier_candidates(repo.get_suppliers_for_sku(ctx["sku"]))
        qty = overrides.reorder_qty_kg or 30.0
        rain_mm = float(proposed.get("weather", {}).get("rain_mm", 0.0))
        recs = rank_suppliers(suppliers, required_kg=qty, rain_mm=rain_mm)
        if not recs:
            raise HTTPException(status_code=400, detail="Tidak ada pemasok dengan kapasitas harian mencukupi.")
        selected = next((r for r in recs if r.supplier_id == overrides.supplier_id), recs[0])

        batch_updated = repo.apply_mode_gas_mutation(batch_id=ctx["batch_id"], added_kg=selected.order_qty_kg)
        pdf_bytes = build_purchase_order_pdf(
            run_id=run["id"],
            sku=ctx["sku"],
            product_name=ctx["name"],
            supplier_name=selected.supplier_name,
            supplier_city=selected.city,
            distance_km=selected.distance_km,
            order_qty_kg=selected.order_qty_kg,
            unit_price_idr=selected.unit_price_idr,
            total_po_idr=selected.total_po_idr,
        )
        pdf_url = await store_artifact(f"po_{run['id']}.pdf", pdf_bytes)
        tg_msg = (
            f"[RAKSA PO Resmi] {selected.supplier_name}: pesan {selected.order_qty_kg:.1f} kg {ctx['name']} "
            f"(Rp{selected.total_po_idr:,}). Dokumen PO: {pdf_url}"
        )
        tg_res = await send_telegram_notification(tg_msg)
        final_payload = {
            "action": req.action,
            "supplier": selected.model_dump(),
            "batch": batch_updated,
            "pdf_url": pdf_url,
            "telegram": tg_res,
        }
        summary = f"Mode GAS disetujui: PO {selected.order_qty_kg:.1f} kg {ctx['name']} ke {selected.supplier_name}."
    else:
        raise HTTPException(status_code=400, detail=f"Mode {mode} tidak memerlukan eksekusi HITL.")

    updated = repo.update_agent_run(
        run_id=run["id"],
        state="EXECUTED",
        idempotency_key=idempotency_key,
        final_payload=final_payload,
    )
    audit = repo.append_audit_log(
        run_id=run["id"],
        event_type=f"{mode}_EXECUTED",
        actor="owner",
        summary=summary,
        artifact_pdf_url=pdf_url,
        telegram_status=tg_res["status"],
        metadata=final_payload,
    )
    return {"status": "executed", "run": updated, "audit": audit}


@app.post("/api/agent/scheduled/run")
async def execute_scheduled_runs(
    request: Request,
    req: ScheduledExecuteRequest | None = None,
) -> dict[str, Any]:
    """Execute due NEXT_DAY scheduled runs automatically or force-trigger them for demo."""
    rate_limiter.check(_client_ip(request))
    payload = req or ScheduledExecuteRequest()
    executed = await _run_due_scheduled_runs(force=payload.force, run_id=payload.run_id)
    if payload.run_id and not executed:
        raise HTTPException(status_code=404, detail=f"Jadwal run {payload.run_id} tidak ditemukan atau sudah dieksekusi.")
    return {
        "status": "completed",
        "executed_count": len(executed),
        "executed": executed,
        "products": repo.list_storefront_products(),
    }


@app.get("/api/storefront/products")
async def get_storefront_products() -> dict[str, Any]:
    await _run_due_scheduled_runs(force=False)
    return {"products": repo.list_storefront_products()}


@app.post("/api/storefront/checkout")
async def checkout_storefront(req: CheckoutRequest) -> dict[str, Any]:
    for item in req.items:
        if item.qty_units is None and item.qty_kg is None:
            raise HTTPException(status_code=400, detail=f"Sertakan qty_units atau qty_kg untuk {item.sku}.")
    try:
        receipt = repo.checkout_storefront([item.model_dump() for item in req.items])
        alerts = await _check_proactive_alerts(
            trigger_source="storefront_checkout",
            target_skus=[item.sku for item in req.items],
        )
        return {
            "status": "paid_simulated",
            "receipt": receipt,
            "proactive_alerts": alerts,
            "products": repo.list_storefront_products(),
        }
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


@app.get("/api/alerts")
async def get_proactive_alerts() -> dict[str, Any]:
    await _run_due_scheduled_runs(force=False)
    logs = [log for log in repo.list_audit_logs(limit=100) if log["event_type"] == "PROACTIVE_ALERT"]
    return {
        "pending_runs": repo.list_agent_runs(state="PENDING_APPROVAL"),
        "scheduled_runs": repo.list_agent_runs(state="SCHEDULED"),
        "proactive_alerts": logs[:20],
    }


@app.get("/api/audit-logs")
def get_audit_logs(limit: int = 100) -> dict[str, Any]:
    return {"logs": repo.list_audit_logs(limit=min(max(limit, 1), 200))}


@app.get("/api/audit-logs/export")
def export_audit_logs_csv() -> StreamingResponse:
    logs = repo.list_audit_logs(limit=200)
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["id", "run_id", "event_type", "actor", "summary", "artifact_pdf_url", "telegram_status", "created_at"])
    for log in logs:
        writer.writerow([
            log["id"],
            log["run_id"] or "",
            log["event_type"],
            log["actor"],
            log["summary"],
            log["artifact_pdf_url"] or "",
            log["telegram_status"] or "",
            log["created_at"],
        ])
    buf.seek(0)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=raksa_audit_logs.csv"},
    )
