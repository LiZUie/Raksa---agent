from __future__ import annotations

import copy
import logging
import os
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from pathlib import Path
from typing import Any, Protocol

import psycopg
from psycopg.rows import dict_row
from psycopg.types.json import Json

logger = logging.getLogger("raksa.db")


def _now_utc() -> datetime:
    return datetime.now(timezone.utc)


def _iso(val: Any) -> str:
    if isinstance(val, datetime):
        return val.astimezone(timezone.utc).isoformat()
    return str(val)


def _json_safe(val: Any) -> Any:
    """Convert PostgreSQL Decimal/datetime values into JSON-serializable primitives."""
    if isinstance(val, Decimal):
        return float(val)
    if isinstance(val, datetime):
        return _iso(val)
    if isinstance(val, dict):
        return {k: _json_safe(v) for k, v in val.items()}
    if isinstance(val, list):
        return [_json_safe(v) for v in val]
    return val


def _kg_to_units(kg: float, units_per_kg: int) -> int:
    return int(round(max(0.0, kg) * max(1, units_per_kg)))


def _units_to_kg(units: int, units_per_kg: int) -> float:
    return round(max(0, units) / max(1, units_per_kg), 2)


def _price_per_unit(price_per_kg: int, units_per_kg: int) -> int:
    return int(round(price_per_kg / max(1, units_per_kg)))


def _build_seed_state() -> dict[str, Any]:
    now = _now_utc()
    products = [
        {
            "id": "prod-tomat",
            "sku": "VEG-TMT-01",
            "name": "Tomat Merah Segar",
            "category": "Sayur Buah",
            "unit": "buah",
            "units_per_kg": 8,
            "hpp_idr": 10000,
            "normal_price_idr": 16000,
            "active_price_idr": 16000,
            "promo_label": None,
            "is_bundle": False,
            "restock_blocked": False,
            "min_stock_kg": 20.0,
            "base_shelf_life_days": 5,
            "updated_at": now.isoformat(),
        },
        {
            "id": "prod-bayam",
            "sku": "VEG-BYM-02",
            "name": "Bayam Hijau Organik",
            "category": "Sayur Daun",
            "unit": "ikat",
            "units_per_kg": 4,
            "hpp_idr": 7000,
            "normal_price_idr": 12000,
            "active_price_idr": 12000,
            "promo_label": None,
            "is_bundle": False,
            "restock_blocked": False,
            "min_stock_kg": 15.0,
            "base_shelf_life_days": 2,
            "updated_at": now.isoformat(),
        },
        {
            "id": "prod-wortel",
            "sku": "VEG-WRT-03",
            "name": "Wortel Brastagi",
            "category": "Umbi",
            "unit": "buah",
            "units_per_kg": 6,
            "hpp_idr": 9000,
            "normal_price_idr": 15000,
            "active_price_idr": 15000,
            "promo_label": None,
            "is_bundle": False,
            "restock_blocked": False,
            "min_stock_kg": 18.0,
            "base_shelf_life_days": 10,
            "updated_at": now.isoformat(),
        },
        {
            "id": "prod-cabai",
            "sku": "VEG-CBI-04",
            "name": "Cabai Merah Keriting",
            "category": "Bumbu Segar",
            "unit": "pack",
            "units_per_kg": 4,
            "hpp_idr": 28000,
            "normal_price_idr": 42000,
            "active_price_idr": 42000,
            "promo_label": None,
            "is_bundle": False,
            "restock_blocked": False,
            "min_stock_kg": 12.0,
            "base_shelf_life_days": 6,
            "updated_at": now.isoformat(),
        },
        {
            "id": "prod-kangkung",
            "sku": "VEG-KNG-05",
            "name": "Kangkung Hidroponik",
            "category": "Sayur Daun",
            "unit": "ikat",
            "units_per_kg": 4,
            "hpp_idr": 6500,
            "normal_price_idr": 11000,
            "active_price_idr": 11000,
            "promo_label": None,
            "is_bundle": False,
            "restock_blocked": False,
            "min_stock_kg": 15.0,
            "base_shelf_life_days": 2,
            "updated_at": now.isoformat(),
        },
    ]
    batches = [
        {
            "id": "batch-tomat-04",
            "product_id": "prod-tomat",
            "batch_code": "B-TMT-04",
            "stock_units": 400,
            "stock_kg": 50.0,
            "received_at": (now - timedelta(days=4)).isoformat(),
            "freshness_score": 42,
            "freshness_status": "MULAI_LAYU",
            "last_scan_image_url": None,
            "updated_at": now.isoformat(),
        },
        {
            "id": "batch-bayam-09",
            "product_id": "prod-bayam",
            "batch_code": "B-BYM-09",
            "stock_units": 26,
            "stock_kg": 6.5,
            "received_at": (now - timedelta(hours=6)).isoformat(),
            "freshness_score": 91,
            "freshness_status": "SEGAR",
            "last_scan_image_url": None,
            "updated_at": now.isoformat(),
        },
        {
            "id": "batch-wortel-02",
            "product_id": "prod-wortel",
            "batch_code": "B-WRT-02",
            "stock_units": 228,
            "stock_kg": 38.0,
            "received_at": (now - timedelta(days=2)).isoformat(),
            "freshness_score": 86,
            "freshness_status": "SEGAR",
            "last_scan_image_url": None,
            "updated_at": now.isoformat(),
        },
        {
            "id": "batch-cabai-07",
            "product_id": "prod-cabai",
            "batch_code": "B-CBI-07",
            "stock_units": 88,
            "stock_kg": 22.0,
            "received_at": (now - timedelta(days=1)).isoformat(),
            "freshness_score": 88,
            "freshness_status": "SEGAR",
            "last_scan_image_url": None,
            "updated_at": now.isoformat(),
        },
        {
            "id": "batch-kangkung-11",
            "product_id": "prod-kangkung",
            "batch_code": "B-KNG-11",
            "stock_units": 72,
            "stock_kg": 18.0,
            "received_at": (now - timedelta(hours=42)).isoformat(),
            "freshness_score": 35,
            "freshness_status": "KRITIS",
            "last_scan_image_url": None,
            "updated_at": now.isoformat(),
        },
    ]
    suppliers = [
        {
            "id": "sup-lembang",
            "name": "Gapoktan Lembang Lestari",
            "city": "Bandung Barat",
            "distance_km": 58.0,
            "commodity_sku": "VEG-BYM-02",
            "unit_price_idr": 6800,
            "daily_capacity_kg": 120.0,
            "reliability_score": 0.94,
            "telegram_handle": "@gapoktan_lembang_demo",
        },
        {
            "id": "sup-puncak",
            "name": "Tani Cisarua Sejahtera",
            "city": "Bogor Puncak",
            "distance_km": 24.5,
            "commodity_sku": "VEG-BYM-02",
            "unit_price_idr": 7100,
            "daily_capacity_kg": 80.0,
            "reliability_score": 0.97,
            "telegram_handle": "@tani_cisarua_demo",
        },
        {
            "id": "sup-cianjur",
            "name": "Koperasi Hijau Cipanas",
            "city": "Cianjur",
            "distance_km": 41.0,
            "commodity_sku": "VEG-BYM-02",
            "unit_price_idr": 6950,
            "daily_capacity_kg": 150.0,
            "reliability_score": 0.90,
            "telegram_handle": "@koperasi_cipanas_demo",
        },
        {
            "id": "sup-dramaga",
            "name": "Sentra Sayur Dramaga",
            "city": "Bogor",
            "distance_km": 12.0,
            "commodity_sku": "VEG-TMT-01",
            "unit_price_idr": 9800,
            "daily_capacity_kg": 200.0,
            "reliability_score": 0.95,
            "telegram_handle": "@sentra_dramaga_demo",
        },
    ]
    telemetry = [
        {
            "id": 1,
            "zone_name": "Rak Penyimpanan Utama",
            "temperature_c": 26.5,
            "humidity_pct": 78.0,
            "source": "seed",
            "recorded_at": now.isoformat(),
        }
    ]
    return {
        "products": products,
        "batches": batches,
        "suppliers": suppliers,
        "telemetry": telemetry,
        "agent_runs": [],
        "audit_logs": [],
    }


def _enrich_product_row(product: dict[str, Any], batch: dict[str, Any] | None) -> dict[str, Any]:
    now = _now_utc()
    elapsed_hours = 0.0
    if batch and batch.get("received_at"):
        rec = batch["received_at"]
        rec_dt = rec if isinstance(rec, datetime) else datetime.fromisoformat(str(rec))
        if rec_dt.tzinfo is None:
            rec_dt = rec_dt.replace(tzinfo=timezone.utc)
        elapsed_hours = round(max(0.0, (now - rec_dt).total_seconds() / 3600.0), 1)

    units_per_kg = int(product.get("units_per_kg") or 6)
    stock_kg = float(batch["stock_kg"]) if batch else 0.0
    stock_units = int(batch["stock_units"]) if (batch and batch.get("stock_units") is not None) else _kg_to_units(stock_kg, units_per_kg)

    return {
        "id": product["id"],
        "sku": product["sku"],
        "name": product["name"],
        "category": product["category"],
        "unit": product["unit"],
        "units_per_kg": units_per_kg,
        "hpp_idr": int(product["hpp_idr"]),
        "normal_price_idr": int(product["normal_price_idr"]),
        "active_price_idr": int(product["active_price_idr"]),
        "unit_hpp_idr": _price_per_unit(int(product["hpp_idr"]), units_per_kg),
        "unit_normal_price_idr": _price_per_unit(int(product["normal_price_idr"]), units_per_kg),
        "unit_active_price_idr": _price_per_unit(int(product["active_price_idr"]), units_per_kg),
        "promo_label": product.get("promo_label"),
        "is_bundle": bool(product.get("is_bundle", False)),
        "restock_blocked": bool(product.get("restock_blocked", False)),
        "min_stock_kg": float(product["min_stock_kg"]),
        "min_stock_units": _kg_to_units(float(product["min_stock_kg"]), units_per_kg),
        "base_shelf_life_days": int(product["base_shelf_life_days"]),
        "batch_id": batch["id"] if batch else None,
        "batch_code": batch["batch_code"] if batch else None,
        "stock_units": stock_units,
        "stock_kg": stock_kg,
        "elapsed_hours": elapsed_hours,
        "vision_score": int(batch["freshness_score"]) if batch else 100,
        "freshness_status": batch["freshness_status"] if batch else "SEGAR",
        "last_scan_image_url": batch.get("last_scan_image_url") if batch else None,
    }


class Repository(Protocol):
    backend_kind: str

    def get_inventory_snapshot(self) -> dict[str, Any]: ...
    def get_batch_context(self, batch_id: str) -> dict[str, Any] | None: ...
    def get_suppliers_for_sku(self, sku: str) -> list[dict[str, Any]]: ...
    def upsert_inventory_rows(self, rows: list[dict[str, Any]]) -> dict[str, Any]: ...
    def reset_demo_data(self) -> dict[str, Any]: ...
    def record_telemetry(self, zone_name: str, temperature_c: float, humidity_pct: float, source: str) -> dict[str, Any]: ...
    def list_telemetry(self, limit: int = 30) -> list[dict[str, Any]]: ...
    def create_agent_run(
        self,
        run_id: str,
        batch_id: str,
        mode: str,
        state: str,
        trace_steps: list[dict[str, Any]],
        proposed_payload: dict[str, Any],
    ) -> dict[str, Any]: ...
    def get_agent_run(self, run_id: str) -> dict[str, Any] | None: ...
    def get_agent_run_by_idempotency(self, idempotency_key: str) -> dict[str, Any] | None: ...
    def list_agent_runs(self, state: str | None = None) -> list[dict[str, Any]]: ...
    def adjust_batch_stock(
        self,
        sku: str,
        delta_units: int | None = None,
        physical_units: int | None = None,
        delta_kg: float | None = None,
        physical_stock_kg: float | None = None,
        reason_type: str = "SHELF_PICKUP",
        note: str | None = None,
        freshness_score_override: int | None = None,
    ) -> dict[str, Any]: ...
    def update_agent_run(
        self,
        run_id: str,
        state: str | None = None,
        idempotency_key: str | None = None,
        proposed_payload: dict[str, Any] | None = None,
        discussion_history: list[dict[str, Any]] | None = None,
        final_payload: dict[str, Any] | None = None,
    ) -> dict[str, Any]: ...
    def apply_mode_rem_mutation(
        self,
        product_id: str,
        active_price_idr: int,
        promo_label: str,
        restock_blocked: bool,
        bundle_product: dict[str, Any] | None = None,
    ) -> dict[str, Any]: ...
    def apply_mode_gas_mutation(self, batch_id: str, added_kg: float) -> dict[str, Any]: ...
    def list_storefront_products(self) -> list[dict[str, Any]]: ...
    def checkout_storefront(self, items: list[dict[str, Any]]) -> dict[str, Any]: ...
    def append_audit_log(
        self,
        run_id: str | None,
        event_type: str,
        actor: str,
        summary: str,
        artifact_pdf_url: str | None = None,
        telegram_status: str | None = None,
        metadata: dict[str, Any] | None = None,
    ) -> dict[str, Any]: ...
    def list_audit_logs(self, limit: int = 100) -> list[dict[str, Any]]: ...


class InMemoryRepository:
    """Zero-config repository backed by seeded in-memory state for local runs and pytest."""

    backend_kind = "in-memory"

    def __init__(self) -> None:
        self._state = _build_seed_state()

    def _latest_batch_map(self) -> dict[str, dict[str, Any]]:
        mapping: dict[str, dict[str, Any]] = {}
        for batch in self._state["batches"]:
            mapping[batch["product_id"]] = batch
        return mapping

    def get_inventory_snapshot(self) -> dict[str, Any]:
        batch_map = self._latest_batch_map()
        enriched = [_enrich_product_row(p, batch_map.get(p["id"])) for p in self._state["products"]]
        return {
            "products": enriched,
            "latest_telemetry": copy.deepcopy(self._state["telemetry"][-1]),
            "telemetry_history": copy.deepcopy(self._state["telemetry"][-20:]),
            "suppliers": copy.deepcopy(self._state["suppliers"]),
        }

    def get_batch_context(self, batch_id: str) -> dict[str, Any] | None:
        batch = next((b for b in self._state["batches"] if b["id"] == batch_id), None)
        if not batch:
            return None
        product = next((p for p in self._state["products"] if p["id"] == batch["product_id"]), None)
        if not product:
            return None
        return _enrich_product_row(product, batch)

    def get_suppliers_for_sku(self, sku: str) -> list[dict[str, Any]]:
        matched = [s for s in self._state["suppliers"] if s["commodity_sku"] == sku]
        return copy.deepcopy(matched or self._state["suppliers"])

    def upsert_inventory_rows(self, rows: list[dict[str, Any]]) -> dict[str, Any]:
        now = _now_utc()
        imported_count = 0
        for row in rows:
            sku = row["sku"].strip()
            existing_prod = next((p for p in self._state["products"] if p["sku"] == sku), None)
            prod_id = existing_prod["id"] if existing_prod else f"prod-{sku.lower()}"
            units_per_kg = int(row.get("units_per_kg") or (existing_prod["units_per_kg"] if existing_prod else 6))
            prod_payload = {
                "id": prod_id,
                "sku": sku,
                "name": row["name"],
                "category": row.get("category") or "Sayur Segar",
                "unit": row.get("unit") or "buah",
                "units_per_kg": units_per_kg,
                "hpp_idr": int(row["hpp_idr"]),
                "normal_price_idr": int(row["normal_price_idr"]),
                "active_price_idr": int(row.get("active_price_idr") or row["normal_price_idr"]),
                "promo_label": None,
                "is_bundle": False,
                "restock_blocked": False,
                "min_stock_kg": float(row.get("min_stock_kg", 15.0)),
                "base_shelf_life_days": int(row.get("base_shelf_life_days", 4)),
                "updated_at": now.isoformat(),
            }
            if existing_prod:
                existing_prod.update(prod_payload)
            else:
                self._state["products"].append(prod_payload)

            elapsed_hours = float(row.get("elapsed_hours", 0.0))
            freshness_score = int(row.get("freshness_score", 90))
            status = (
                "KRITIS" if freshness_score < 40 else "MULAI_LAYU" if freshness_score < 70 else "SEGAR"
            )
            batch_code = row.get("batch_code") or f"B-{sku}"
            existing_batch = next((b for b in self._state["batches"] if b["batch_code"] == batch_code), None)
            stock_kg = float(row["stock_kg"])
            batch_payload = {
                "id": existing_batch["id"] if existing_batch else f"batch-{sku.lower()}",
                "product_id": prod_id,
                "batch_code": batch_code,
                "stock_units": _kg_to_units(stock_kg, units_per_kg),
                "stock_kg": stock_kg,
                "received_at": (now - timedelta(hours=elapsed_hours)).isoformat(),
                "freshness_score": freshness_score,
                "freshness_status": status,
                "last_scan_image_url": None,
                "updated_at": now.isoformat(),
            }
            if existing_batch:
                existing_batch.update(batch_payload)
            else:
                self._state["batches"].append(batch_payload)
            imported_count += 1
        return {"imported_count": imported_count}

    def reset_demo_data(self) -> dict[str, Any]:
        self._state = _build_seed_state()
        return self.get_inventory_snapshot()

    def record_telemetry(self, zone_name: str, temperature_c: float, humidity_pct: float, source: str) -> dict[str, Any]:
        entry = {
            "id": len(self._state["telemetry"]) + 1,
            "zone_name": zone_name,
            "temperature_c": float(temperature_c),
            "humidity_pct": float(humidity_pct),
            "source": source,
            "recorded_at": _now_utc().isoformat(),
        }
        self._state["telemetry"].append(entry)
        if len(self._state["telemetry"]) > 100:
            self._state["telemetry"].pop(0)
        return copy.deepcopy(entry)

    def list_telemetry(self, limit: int = 30) -> list[dict[str, Any]]:
        return copy.deepcopy(self._state["telemetry"][-limit:])

    def create_agent_run(
        self,
        run_id: str,
        batch_id: str,
        mode: str,
        state: str,
        trace_steps: list[dict[str, Any]],
        proposed_payload: dict[str, Any],
    ) -> dict[str, Any]:
        now = _now_utc().isoformat()
        row = {
            "id": run_id,
            "batch_id": batch_id,
            "mode": mode,
            "state": state,
            "idempotency_key": None,
            "trace_steps": copy.deepcopy(trace_steps),
            "proposed_payload": copy.deepcopy(proposed_payload),
            "discussion_history": [],
            "final_payload": None,
            "created_at": now,
            "updated_at": now,
        }
        self._state["agent_runs"].append(row)
        return copy.deepcopy(row)

    def get_agent_run(self, run_id: str) -> dict[str, Any] | None:
        found = next((r for r in self._state["agent_runs"] if r["id"] == run_id), None)
        return copy.deepcopy(found) if found else None

    def get_agent_run_by_idempotency(self, idempotency_key: str) -> dict[str, Any] | None:
        found = next((r for r in self._state["agent_runs"] if r.get("idempotency_key") == idempotency_key), None)
        return copy.deepcopy(found) if found else None

    def list_agent_runs(self, state: str | None = None) -> list[dict[str, Any]]:
        runs = [r for r in self._state["agent_runs"] if state is None or r["state"] == state]
        return copy.deepcopy(list(reversed(runs)))

    def adjust_batch_stock(
        self,
        sku: str,
        delta_units: int | None = None,
        physical_units: int | None = None,
        delta_kg: float | None = None,
        physical_stock_kg: float | None = None,
        reason_type: str = "SHELF_PICKUP",
        note: str | None = None,
        freshness_score_override: int | None = None,
    ) -> dict[str, Any]:
        product = next((p for p in self._state["products"] if p["sku"] == sku), None)
        if not product:
            raise KeyError(f"SKU {sku} tidak ditemukan")
        batch = self._latest_batch_map().get(product["id"])
        if not batch:
            raise KeyError(f"Batch untuk SKU {sku} tidak ditemukan")

        units_per_kg = int(product.get("units_per_kg") or 6)
        old_units = int(batch.get("stock_units") if batch.get("stock_units") is not None else _kg_to_units(float(batch["stock_kg"]), units_per_kg))
        old_stock = float(batch["stock_kg"])

        if physical_units is not None:
            new_units = int(physical_units)
            actual_delta_units = new_units - old_units
        elif delta_units is not None:
            actual_delta_units = int(delta_units)
            new_units = old_units + actual_delta_units
        elif physical_stock_kg is not None:
            new_units = _kg_to_units(float(physical_stock_kg), units_per_kg)
            actual_delta_units = new_units - old_units
        elif delta_kg is not None:
            actual_delta_units = -_kg_to_units(abs(float(delta_kg)), units_per_kg) if delta_kg < 0 else _kg_to_units(float(delta_kg), units_per_kg)
            new_units = old_units + actual_delta_units
        else:
            raise ValueError("Sertakan qty_units/physical_units atau qty_kg/physical_stock_kg")

        if new_units < 0:
            raise ValueError(f"Stok {product['name']} tidak mencukupi (tersisa {old_units} {product['unit']})")

        new_stock = _units_to_kg(new_units, units_per_kg)
        batch["stock_units"] = new_units
        batch["stock_kg"] = new_stock
        if freshness_score_override is not None:
            score = max(0, min(100, int(freshness_score_override)))
            batch["freshness_score"] = score
            batch["freshness_status"] = "KRITIS" if score < 40 else "MULAI_LAYU" if score < 70 else "SEGAR"
        batch["updated_at"] = _now_utc().isoformat()

        shrinkage_units = max(0, -actual_delta_units)
        shrinkage_pct = round((shrinkage_units / old_units) * 100.0, 1) if old_units > 0 and actual_delta_units < 0 else 0.0
        event_map = {"RECONCILE": "STOCK_RECONCILED", "VISION_SYNC": "VISION_STOCK_SYNCED"}
        event_type = event_map.get(reason_type, "SHELF_PICKUP")
        summary = (
            f"{product['name']} ({sku}) {reason_type.lower()}: {old_units} -> {new_units} {product['unit']}"
            + (f" ({note})" if note else "")
        )
        audit = self.append_audit_log(
            run_id=None,
            event_type=event_type,
            actor="vision_camera" if reason_type == "VISION_SYNC" else "operator",
            summary=summary,
            metadata={
                "sku": sku,
                "batch_id": batch["id"],
                "unit": product["unit"],
                "old_units": old_units,
                "new_units": new_units,
                "delta_units": actual_delta_units,
                "shrinkage_units": shrinkage_units,
                "old_stock_kg": old_stock,
                "new_stock_kg": new_stock,
                "shrinkage_pct": shrinkage_pct,
                "reason_type": reason_type,
            },
        )
        return {
            "sku": sku,
            "name": product["name"],
            "unit": product["unit"],
            "batch_id": batch["id"],
            "old_units": old_units,
            "new_units": new_units,
            "delta_units": actual_delta_units,
            "shrinkage_units": shrinkage_units,
            "old_stock_kg": old_stock,
            "new_stock_kg": new_stock,
            "delta_kg": round(new_stock - old_stock, 2),
            "shrinkage_pct": shrinkage_pct,
            "reason_type": reason_type,
            "audit": audit,
        }

    def update_agent_run(
        self,
        run_id: str,
        state: str | None = None,
        idempotency_key: str | None = None,
        proposed_payload: dict[str, Any] | None = None,
        discussion_history: list[dict[str, Any]] | None = None,
        final_payload: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        run = next((r for r in self._state["agent_runs"] if r["id"] == run_id), None)
        if not run:
            raise KeyError(f"Agent run {run_id} not found")
        if state is not None:
            run["state"] = state
        if idempotency_key is not None:
            run["idempotency_key"] = idempotency_key
        if proposed_payload is not None:
            run["proposed_payload"] = copy.deepcopy(proposed_payload)
        if discussion_history is not None:
            run["discussion_history"] = copy.deepcopy(discussion_history)
        if final_payload is not None:
            run["final_payload"] = copy.deepcopy(final_payload)
        run["updated_at"] = _now_utc().isoformat()
        return copy.deepcopy(run)

    def apply_mode_rem_mutation(
        self,
        product_id: str,
        active_price_idr: int,
        promo_label: str,
        restock_blocked: bool,
        bundle_product: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        product = next((p for p in self._state["products"] if p["id"] == product_id), None)
        if not product:
            raise KeyError(f"Product {product_id} not found")
        product["active_price_idr"] = int(active_price_idr)
        product["promo_label"] = promo_label
        product["restock_blocked"] = bool(restock_blocked)
        product["updated_at"] = _now_utc().isoformat()

        created_bundle = None
        if bundle_product:
            existing_bundle = next((p for p in self._state["products"] if p["sku"] == bundle_product["sku"]), None)
            now = _now_utc()
            b_id = existing_bundle["id"] if existing_bundle else bundle_product["id"]
            b_row = {
                "id": b_id,
                "sku": bundle_product["sku"],
                "name": bundle_product["name"],
                "category": "Paket Masak",
                "unit": "paket",
                "units_per_kg": 1,
                "hpp_idr": int(bundle_product["hpp_idr"]),
                "normal_price_idr": int(bundle_product["normal_price_idr"]),
                "active_price_idr": int(bundle_product["active_price_idr"]),
                "promo_label": bundle_product["promo_label"],
                "is_bundle": True,
                "restock_blocked": True,
                "min_stock_kg": 5.0,
                "base_shelf_life_days": 2,
                "updated_at": now.isoformat(),
            }
            if existing_bundle:
                existing_bundle.update(b_row)
            else:
                self._state["products"].append(b_row)
                self._state["batches"].append(
                    {
                        "id": f"batch-{bundle_product['sku'].lower()}",
                        "product_id": b_id,
                        "batch_code": f"B-{bundle_product['sku']}",
                        "stock_units": int(round(float(bundle_product.get("stock_qty", 15.0)))),
                        "stock_kg": float(bundle_product.get("stock_qty", 15.0)),
                        "received_at": now.isoformat(),
                        "freshness_score": 78,
                        "freshness_status": "SEGAR",
                        "last_scan_image_url": None,
                        "updated_at": now.isoformat(),
                    }
                )
            created_bundle = copy.deepcopy(b_row)

        return {"product": copy.deepcopy(product), "bundle": created_bundle}

    def apply_mode_gas_mutation(self, batch_id: str, added_kg: float) -> dict[str, Any]:
        batch = next((b for b in self._state["batches"] if b["id"] == batch_id), None)
        if not batch:
            raise KeyError(f"Batch {batch_id} not found")
        product = next((p for p in self._state["products"] if p["id"] == batch["product_id"]), None)
        units_per_kg = int(product.get("units_per_kg") or 6) if product else 6
        added_units = _kg_to_units(float(added_kg), units_per_kg)
        new_units = int(batch.get("stock_units") or _kg_to_units(float(batch["stock_kg"]), units_per_kg)) + added_units
        batch["stock_units"] = new_units
        batch["stock_kg"] = _units_to_kg(new_units, units_per_kg)
        batch["freshness_status"] = "SEGAR"
        batch["freshness_score"] = max(int(batch["freshness_score"]), 92)
        batch["updated_at"] = _now_utc().isoformat()
        return copy.deepcopy(batch)

    def list_storefront_products(self) -> list[dict[str, Any]]:
        batch_map = self._latest_batch_map()
        return [_enrich_product_row(p, batch_map.get(p["id"])) for p in self._state["products"]]

    def checkout_storefront(self, items: list[dict[str, Any]]) -> dict[str, Any]:
        batch_map = self._latest_batch_map()
        line_items = []
        total_idr = 0
        total_savings_idr = 0
        resolved: list[tuple[dict[str, Any], dict[str, Any], int, int]] = []

        for req_item in items:
            sku = req_item["sku"]
            product = next((p for p in self._state["products"] if p["sku"] == sku), None)
            if not product:
                raise KeyError(f"SKU {sku} tidak ditemukan")
            batch = batch_map.get(product["id"])
            units_per_kg = int(product.get("units_per_kg") or 6)
            qty_units = (
                int(req_item["qty_units"])
                if req_item.get("qty_units") is not None
                else _kg_to_units(float(req_item["qty_kg"]), units_per_kg)
            )
            current_units = int(batch.get("stock_units") if (batch and batch.get("stock_units") is not None) else (_kg_to_units(float(batch["stock_kg"]), units_per_kg) if batch else 0))
            if not batch or current_units < qty_units:
                raise ValueError(f"Stok {product['name']} tidak mencukupi")
            resolved.append((product, batch, qty_units, units_per_kg))

        for product, batch, qty_units, units_per_kg in resolved:
            current_units = int(batch.get("stock_units") if batch.get("stock_units") is not None else _kg_to_units(float(batch["stock_kg"]), units_per_kg))
            new_units = current_units - qty_units
            batch["stock_units"] = new_units
            batch["stock_kg"] = _units_to_kg(new_units, units_per_kg)
            batch["updated_at"] = _now_utc().isoformat()

            unit_active = _price_per_unit(int(product["active_price_idr"]), units_per_kg)
            unit_normal = _price_per_unit(int(product["normal_price_idr"]), units_per_kg)
            line_total = unit_active * qty_units
            line_savings = max(0, (unit_normal - unit_active) * qty_units)
            total_idr += line_total
            total_savings_idr += line_savings
            line_items.append(
                {
                    "sku": product["sku"],
                    "name": product["name"],
                    "unit": product["unit"],
                    "qty_units": qty_units,
                    "qty_kg": _units_to_kg(qty_units, units_per_kg),
                    "unit_price_idr": unit_active,
                    "line_total_idr": line_total,
                    "savings_idr": line_savings,
                }
            )

        receipt = {
            "order_id": f"ORD-{int(_now_utc().timestamp())}",
            "items": line_items,
            "total_idr": total_idr,
            "total_savings_idr": total_savings_idr,
            "created_at": _now_utc().isoformat(),
        }
        self.append_audit_log(
            run_id=None,
            event_type="STOREFRONT_CHECKOUT",
            actor="customer_demo",
            summary=f"Checkout simulasi {receipt['order_id']} senilai Rp{total_idr:,} (hemat Rp{total_savings_idr:,})",
            metadata=receipt,
        )
        return receipt

    def append_audit_log(
        self,
        run_id: str | None,
        event_type: str,
        actor: str,
        summary: str,
        artifact_pdf_url: str | None = None,
        telegram_status: str | None = None,
        metadata: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        entry = {
            "id": len(self._state["audit_logs"]) + 1,
            "run_id": run_id,
            "event_type": event_type,
            "actor": actor,
            "summary": summary,
            "artifact_pdf_url": artifact_pdf_url,
            "telegram_status": telegram_status,
            "metadata": copy.deepcopy(metadata or {}),
            "created_at": _now_utc().isoformat(),
        }
        self._state["audit_logs"].append(entry)
        return copy.deepcopy(entry)

    def list_audit_logs(self, limit: int = 100) -> list[dict[str, Any]]:
        return copy.deepcopy(list(reversed(self._state["audit_logs"][-limit:])))


class PostgresRepository:
    """Persistent PostgreSQL repository targeting Supabase or local Docker PostgreSQL."""

    backend_kind = "postgresql"

    def __init__(self, dsn: str) -> None:
        self._dsn = dsn

    def _connect(self) -> psycopg.Connection:
        return psycopg.connect(self._dsn, row_factory=dict_row)

    def ensure_schema(self) -> None:
        schema_path = Path(__file__).with_name("schema.sql")
        seed_path = Path(__file__).with_name("seed.sql")
        with self._connect() as conn:
            conn.execute(schema_path.read_text(encoding="utf-8"))
            count = conn.execute("SELECT COUNT(*) AS cnt FROM products").fetchone()
            if count and count["cnt"] == 0:
                conn.execute(seed_path.read_text(encoding="utf-8"))
            conn.commit()

    def get_inventory_snapshot(self) -> dict[str, Any]:
        with self._connect() as conn:
            products = conn.execute("SELECT * FROM products ORDER BY is_bundle ASC, name ASC").fetchall()
            batches = conn.execute(
                "SELECT DISTINCT ON (product_id) * FROM inventory_batches ORDER BY product_id, received_at DESC"
            ).fetchall()
            telemetry = conn.execute(
                "SELECT * FROM iot_telemetry ORDER BY recorded_at DESC LIMIT 20"
            ).fetchall()
            suppliers = conn.execute("SELECT * FROM suppliers ORDER BY distance_km ASC").fetchall()

        batch_map = {b["product_id"]: b for b in batches}
        enriched = [_enrich_product_row(p, batch_map.get(p["id"])) for p in products]
        telemetry_asc = [
            {**t, "temperature_c": float(t["temperature_c"]), "humidity_pct": float(t["humidity_pct"]), "recorded_at": _iso(t["recorded_at"])}
            for t in reversed(telemetry)
        ]
        latest = telemetry_asc[-1] if telemetry_asc else {
            "zone_name": "Rak Penyimpanan Utama",
            "temperature_c": 26.5,
            "humidity_pct": 78.0,
            "source": "default",
            "recorded_at": _now_utc().isoformat(),
        }
        clean_suppliers = [
            {
                **s,
                "distance_km": float(s["distance_km"]),
                "daily_capacity_kg": float(s["daily_capacity_kg"]),
                "reliability_score": float(s["reliability_score"]),
            }
            for s in suppliers
        ]
        return {
            "products": enriched,
            "latest_telemetry": latest,
            "telemetry_history": telemetry_asc,
            "suppliers": clean_suppliers,
        }

    def get_batch_context(self, batch_id: str) -> dict[str, Any] | None:
        with self._connect() as conn:
            batch = conn.execute("SELECT * FROM inventory_batches WHERE id = %s", (batch_id,)).fetchone()
            if not batch:
                return None
            product = conn.execute("SELECT * FROM products WHERE id = %s", (batch["product_id"],)).fetchone()
            if not product:
                return None
        return _enrich_product_row(product, batch)

    def get_suppliers_for_sku(self, sku: str) -> list[dict[str, Any]]:
        with self._connect() as conn:
            rows = conn.execute("SELECT * FROM suppliers WHERE commodity_sku = %s", (sku,)).fetchall()
            if not rows:
                rows = conn.execute("SELECT * FROM suppliers").fetchall()
        return [
            {
                **s,
                "distance_km": float(s["distance_km"]),
                "daily_capacity_kg": float(s["daily_capacity_kg"]),
                "reliability_score": float(s["reliability_score"]),
            }
            for s in rows
        ]

    def upsert_inventory_rows(self, rows: list[dict[str, Any]]) -> dict[str, Any]:
        now = _now_utc()
        imported_count = 0
        with self._connect() as conn:
            for row in rows:
                sku = row["sku"].strip()
                prod_id = f"prod-{sku.lower()}"
                units_per_kg = int(row.get("units_per_kg") or 6)
                conn.execute(
                    """
                    INSERT INTO products (
                        id, sku, name, category, unit, units_per_kg, hpp_idr, normal_price_idr,
                        active_price_idr, min_stock_kg, base_shelf_life_days, updated_at
                    )
                    VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, NOW())
                    ON CONFLICT (sku) DO UPDATE SET
                        name = EXCLUDED.name,
                        category = EXCLUDED.category,
                        unit = EXCLUDED.unit,
                        units_per_kg = EXCLUDED.units_per_kg,
                        hpp_idr = EXCLUDED.hpp_idr,
                        normal_price_idr = EXCLUDED.normal_price_idr,
                        min_stock_kg = EXCLUDED.min_stock_kg,
                        base_shelf_life_days = EXCLUDED.base_shelf_life_days,
                        updated_at = NOW()
                    """,
                    (
                        prod_id,
                        sku,
                        row["name"],
                        row.get("category") or "Sayur Segar",
                        row.get("unit") or "buah",
                        units_per_kg,
                        int(row["hpp_idr"]),
                        int(row["normal_price_idr"]),
                        int(row.get("active_price_idr") or row["normal_price_idr"]),
                        float(row.get("min_stock_kg", 15.0)),
                        int(row.get("base_shelf_life_days", 4)),
                    ),
                )
                actual_prod = conn.execute("SELECT id, units_per_kg FROM products WHERE sku = %s", (sku,)).fetchone()
                actual_prod_id = actual_prod["id"]
                actual_upk = int(actual_prod["units_per_kg"])
                elapsed_hours = float(row.get("elapsed_hours", 0.0))
                freshness_score = int(row.get("freshness_score", 90))
                status = (
                    "KRITIS" if freshness_score < 40 else "MULAI_LAYU" if freshness_score < 70 else "SEGAR"
                )
                batch_code = row.get("batch_code") or f"B-{sku}"
                batch_id = f"batch-{sku.lower()}"
                stock_kg = float(row["stock_kg"])
                stock_units = _kg_to_units(stock_kg, actual_upk)
                conn.execute(
                    """
                    INSERT INTO inventory_batches (
                        id, product_id, batch_code, stock_units, stock_kg, received_at,
                        freshness_score, freshness_status, updated_at
                    )
                    VALUES (%s, %s, %s, %s, %s, %s, %s, %s, NOW())
                    ON CONFLICT (batch_code) DO UPDATE SET
                        stock_units = EXCLUDED.stock_units,
                        stock_kg = EXCLUDED.stock_kg,
                        received_at = EXCLUDED.received_at,
                        freshness_score = EXCLUDED.freshness_score,
                        freshness_status = EXCLUDED.freshness_status,
                        updated_at = NOW()
                    """,
                    (
                        batch_id,
                        actual_prod_id,
                        batch_code,
                        stock_units,
                        stock_kg,
                        now - timedelta(hours=elapsed_hours),
                        freshness_score,
                        status,
                    ),
                )
                imported_count += 1
            conn.commit()
        return {"imported_count": imported_count}

    def reset_demo_data(self) -> dict[str, Any]:
        seed_path = Path(__file__).with_name("seed.sql")
        with self._connect() as conn:
            conn.execute("TRUNCATE audit_logs, agent_runs, iot_telemetry, inventory_batches, products, suppliers RESTART IDENTITY CASCADE")
            conn.execute(seed_path.read_text(encoding="utf-8"))
            conn.commit()
        return self.get_inventory_snapshot()

    def record_telemetry(self, zone_name: str, temperature_c: float, humidity_pct: float, source: str) -> dict[str, Any]:
        with self._connect() as conn:
            row = conn.execute(
                """
                INSERT INTO iot_telemetry (zone_name, temperature_c, humidity_pct, source)
                VALUES (%s, %s, %s, %s)
                RETURNING *
                """,
                (zone_name, temperature_c, humidity_pct, source),
            ).fetchone()
            conn.commit()
        return {
            **row,
            "temperature_c": float(row["temperature_c"]),
            "humidity_pct": float(row["humidity_pct"]),
            "recorded_at": _iso(row["recorded_at"]),
        }

    def list_telemetry(self, limit: int = 30) -> list[dict[str, Any]]:
        with self._connect() as conn:
            rows = conn.execute(
                "SELECT * FROM iot_telemetry ORDER BY recorded_at DESC LIMIT %s", (limit,)
            ).fetchall()
        return [
            {
                **r,
                "temperature_c": float(r["temperature_c"]),
                "humidity_pct": float(r["humidity_pct"]),
                "recorded_at": _iso(r["recorded_at"]),
            }
            for r in reversed(rows)
        ]

    def create_agent_run(
        self,
        run_id: str,
        batch_id: str,
        mode: str,
        state: str,
        trace_steps: list[dict[str, Any]],
        proposed_payload: dict[str, Any],
    ) -> dict[str, Any]:
        with self._connect() as conn:
            row = conn.execute(
                """
                INSERT INTO agent_runs (id, batch_id, mode, state, trace_steps, proposed_payload)
                VALUES (%s, %s, %s, %s, %s, %s)
                RETURNING *
                """,
                (run_id, batch_id, mode, state, Json(_json_safe(trace_steps)), Json(_json_safe(proposed_payload))),
            ).fetchone()
            conn.commit()
        row["created_at"] = _iso(row["created_at"])
        row["updated_at"] = _iso(row["updated_at"])
        return row

    def get_agent_run(self, run_id: str) -> dict[str, Any] | None:
        with self._connect() as conn:
            row = conn.execute("SELECT * FROM agent_runs WHERE id = %s", (run_id,)).fetchone()
        if row:
            row["created_at"] = _iso(row["created_at"])
            row["updated_at"] = _iso(row["updated_at"])
        return row

    def get_agent_run_by_idempotency(self, idempotency_key: str) -> dict[str, Any] | None:
        with self._connect() as conn:
            row = conn.execute(
                "SELECT * FROM agent_runs WHERE idempotency_key = %s", (idempotency_key,)
            ).fetchone()
        if row:
            row["created_at"] = _iso(row["created_at"])
            row["updated_at"] = _iso(row["updated_at"])
        return row

    def list_agent_runs(self, state: str | None = None) -> list[dict[str, Any]]:
        with self._connect() as conn:
            if state is None:
                rows = conn.execute("SELECT * FROM agent_runs ORDER BY created_at DESC LIMIT 50").fetchall()
            else:
                rows = conn.execute(
                    "SELECT * FROM agent_runs WHERE state = %s ORDER BY created_at DESC LIMIT 50",
                    (state,),
                ).fetchall()
        return [{**r, "created_at": _iso(r["created_at"]), "updated_at": _iso(r["updated_at"])} for r in rows]

    def adjust_batch_stock(
        self,
        sku: str,
        delta_units: int | None = None,
        physical_units: int | None = None,
        delta_kg: float | None = None,
        physical_stock_kg: float | None = None,
        reason_type: str = "SHELF_PICKUP",
        note: str | None = None,
        freshness_score_override: int | None = None,
    ) -> dict[str, Any]:
        with self._connect() as conn:
            row = conn.execute(
                """
                SELECT p.id, p.sku, p.name, p.unit, p.units_per_kg,
                       b.id AS batch_id, b.stock_units, b.stock_kg, b.freshness_score, b.freshness_status
                FROM products p
                JOIN inventory_batches b ON b.product_id = p.id
                WHERE p.sku = %s
                ORDER BY b.received_at DESC
                LIMIT 1
                FOR UPDATE
                """,
                (sku,),
            ).fetchone()
            if not row:
                raise KeyError(f"SKU {sku} tidak ditemukan")

            units_per_kg = int(row["units_per_kg"])
            old_units = int(row["stock_units"])
            old_stock = float(row["stock_kg"])

            if physical_units is not None:
                new_units = int(physical_units)
                actual_delta_units = new_units - old_units
            elif delta_units is not None:
                actual_delta_units = int(delta_units)
                new_units = old_units + actual_delta_units
            elif physical_stock_kg is not None:
                new_units = _kg_to_units(float(physical_stock_kg), units_per_kg)
                actual_delta_units = new_units - old_units
            elif delta_kg is not None:
                actual_delta_units = -_kg_to_units(abs(float(delta_kg)), units_per_kg) if delta_kg < 0 else _kg_to_units(float(delta_kg), units_per_kg)
                new_units = old_units + actual_delta_units
            else:
                raise ValueError("Sertakan qty_units/physical_units atau qty_kg/physical_stock_kg")

            if new_units < 0:
                raise ValueError(f"Stok {row['name']} tidak mencukupi (tersisa {old_units} {row['unit']})")

            new_stock = _units_to_kg(new_units, units_per_kg)
            new_score = int(row["freshness_score"])
            new_status = row["freshness_status"]
            if freshness_score_override is not None:
                new_score = max(0, min(100, int(freshness_score_override)))
                new_status = "KRITIS" if new_score < 40 else "MULAI_LAYU" if new_score < 70 else "SEGAR"

            conn.execute(
                """
                UPDATE inventory_batches
                SET stock_units = %s, stock_kg = %s, freshness_score = %s, freshness_status = %s, updated_at = NOW()
                WHERE id = %s
                """,
                (new_units, new_stock, new_score, new_status, row["batch_id"]),
            )
            conn.commit()

        shrinkage_units = max(0, -actual_delta_units)
        shrinkage_pct = round((shrinkage_units / old_units) * 100.0, 1) if old_units > 0 and actual_delta_units < 0 else 0.0
        event_map = {"RECONCILE": "STOCK_RECONCILED", "VISION_SYNC": "VISION_STOCK_SYNCED"}
        event_type = event_map.get(reason_type, "SHELF_PICKUP")
        summary = (
            f"{row['name']} ({sku}) {reason_type.lower()}: {old_units} -> {new_units} {row['unit']}"
            + (f" ({note})" if note else "")
        )
        audit = self.append_audit_log(
            run_id=None,
            event_type=event_type,
            actor="vision_camera" if reason_type == "VISION_SYNC" else "operator",
            summary=summary,
            metadata={
                "sku": sku,
                "batch_id": row["batch_id"],
                "unit": row["unit"],
                "old_units": old_units,
                "new_units": new_units,
                "delta_units": actual_delta_units,
                "shrinkage_units": shrinkage_units,
                "old_stock_kg": old_stock,
                "new_stock_kg": new_stock,
                "shrinkage_pct": shrinkage_pct,
                "reason_type": reason_type,
            },
        )
        return {
            "sku": sku,
            "name": row["name"],
            "unit": row["unit"],
            "batch_id": row["batch_id"],
            "old_units": old_units,
            "new_units": new_units,
            "delta_units": actual_delta_units,
            "shrinkage_units": shrinkage_units,
            "old_stock_kg": old_stock,
            "new_stock_kg": new_stock,
            "delta_kg": round(new_stock - old_stock, 2),
            "shrinkage_pct": shrinkage_pct,
            "reason_type": reason_type,
            "audit": audit,
        }

    def update_agent_run(
        self,
        run_id: str,
        state: str | None = None,
        idempotency_key: str | None = None,
        proposed_payload: dict[str, Any] | None = None,
        discussion_history: list[dict[str, Any]] | None = None,
        final_payload: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        updates: list[str] = ["updated_at = NOW()"]
        params: list[Any] = []
        if state is not None:
            updates.append("state = %s")
            params.append(state)
        if idempotency_key is not None:
            updates.append("idempotency_key = %s")
            params.append(idempotency_key)
        if proposed_payload is not None:
            updates.append("proposed_payload = %s")
            params.append(Json(_json_safe(proposed_payload)))
        if discussion_history is not None:
            updates.append("discussion_history = %s")
            params.append(Json(_json_safe(discussion_history)))
        if final_payload is not None:
            updates.append("final_payload = %s")
            params.append(Json(_json_safe(final_payload)))
        params.append(run_id)
        with self._connect() as conn:
            row = conn.execute(
                f"UPDATE agent_runs SET {', '.join(updates)} WHERE id = %s RETURNING *",
                tuple(params),
            ).fetchone()
            conn.commit()
        if not row:
            raise KeyError(f"Agent run {run_id} not found")
        row["created_at"] = _iso(row["created_at"])
        row["updated_at"] = _iso(row["updated_at"])
        return row

    def apply_mode_rem_mutation(
        self,
        product_id: str,
        active_price_idr: int,
        promo_label: str,
        restock_blocked: bool,
        bundle_product: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        with self._connect() as conn:
            product = conn.execute(
                """
                UPDATE products
                SET active_price_idr = %s, promo_label = %s, restock_blocked = %s, updated_at = NOW()
                WHERE id = %s
                RETURNING *
                """,
                (active_price_idr, promo_label, restock_blocked, product_id),
            ).fetchone()
            if not product:
                raise KeyError(f"Product {product_id} not found")

            created_bundle = None
            if bundle_product:
                created_bundle = conn.execute(
                    """
                    INSERT INTO products (
                        id, sku, name, category, unit, units_per_kg, hpp_idr, normal_price_idr,
                        active_price_idr, promo_label, is_bundle, restock_blocked, min_stock_kg, base_shelf_life_days
                    )
                    VALUES (%s, %s, %s, 'Paket Masak', 'paket', 1, %s, %s, %s, %s, TRUE, TRUE, 5.0, 2)
                    ON CONFLICT (sku) DO UPDATE SET
                        name = EXCLUDED.name,
                        hpp_idr = EXCLUDED.hpp_idr,
                        normal_price_idr = EXCLUDED.normal_price_idr,
                        active_price_idr = EXCLUDED.active_price_idr,
                        promo_label = EXCLUDED.promo_label,
                        updated_at = NOW()
                    RETURNING *
                    """,
                    (
                        bundle_product["id"],
                        bundle_product["sku"],
                        bundle_product["name"],
                        int(bundle_product["hpp_idr"]),
                        int(bundle_product["normal_price_idr"]),
                        int(bundle_product["active_price_idr"]),
                        bundle_product["promo_label"],
                    ),
                ).fetchone()
                bundle_units = int(round(float(bundle_product.get("stock_qty", 15.0))))
                conn.execute(
                    """
                    INSERT INTO inventory_batches (
                        id, product_id, batch_code, stock_units, stock_kg, received_at, freshness_score, freshness_status
                    )
                    VALUES (%s, %s, %s, %s, %s, NOW(), 78, 'SEGAR')
                    ON CONFLICT (batch_code) DO UPDATE SET
                        stock_units = EXCLUDED.stock_units,
                        stock_kg = EXCLUDED.stock_kg,
                        updated_at = NOW()
                    """,
                    (
                        f"batch-{bundle_product['sku'].lower()}",
                        created_bundle["id"],
                        f"B-{bundle_product['sku']}",
                        bundle_units,
                        float(bundle_units),
                    ),
                )
            conn.commit()
        return _json_safe({"product": product, "bundle": created_bundle})

    def apply_mode_gas_mutation(self, batch_id: str, added_kg: float) -> dict[str, Any]:
        with self._connect() as conn:
            row = conn.execute(
                """
                SELECT b.id, b.stock_units, p.units_per_kg
                FROM inventory_batches b
                JOIN products p ON p.id = b.product_id
                WHERE b.id = %s
                FOR UPDATE
                """,
                (batch_id,),
            ).fetchone()
            if not row:
                raise KeyError(f"Batch {batch_id} not found")
            units_per_kg = int(row["units_per_kg"])
            new_units = int(row["stock_units"]) + _kg_to_units(float(added_kg), units_per_kg)
            new_kg = _units_to_kg(new_units, units_per_kg)
            batch = conn.execute(
                """
                UPDATE inventory_batches
                SET stock_units = %s,
                    stock_kg = %s,
                    freshness_status = 'SEGAR',
                    freshness_score = GREATEST(freshness_score, 92),
                    updated_at = NOW()
                WHERE id = %s
                RETURNING *
                """,
                (new_units, new_kg, batch_id),
            ).fetchone()
            conn.commit()
        batch["stock_kg"] = float(batch["stock_kg"])
        return _json_safe(batch)

    def list_storefront_products(self) -> list[dict[str, Any]]:
        return self.get_inventory_snapshot()["products"]

    def checkout_storefront(self, items: list[dict[str, Any]]) -> dict[str, Any]:
        line_items = []
        total_idr = 0
        total_savings_idr = 0

        with self._connect() as conn:
            for req_item in items:
                sku = req_item["sku"]
                row = conn.execute(
                    """
                    SELECT p.id, p.sku, p.name, p.unit, p.units_per_kg, p.normal_price_idr, p.active_price_idr,
                           b.id AS batch_id, b.stock_units, b.stock_kg
                    FROM products p
                    JOIN inventory_batches b ON b.product_id = p.id
                    WHERE p.sku = %s
                    ORDER BY b.received_at DESC
                    LIMIT 1
                    FOR UPDATE
                    """,
                    (sku,),
                ).fetchone()
                if not row:
                    raise KeyError(f"SKU {sku} tidak ditemukan")

                units_per_kg = int(row["units_per_kg"])
                qty_units = (
                    int(req_item["qty_units"])
                    if req_item.get("qty_units") is not None
                    else _kg_to_units(float(req_item["qty_kg"]), units_per_kg)
                )
                current_units = int(row["stock_units"])
                if current_units < qty_units:
                    raise ValueError(f"Stok {row['name']} tidak mencukupi")

                new_units = current_units - qty_units
                new_kg = _units_to_kg(new_units, units_per_kg)
                conn.execute(
                    "UPDATE inventory_batches SET stock_units = %s, stock_kg = %s, updated_at = NOW() WHERE id = %s",
                    (new_units, new_kg, row["batch_id"]),
                )
                unit_active = _price_per_unit(int(row["active_price_idr"]), units_per_kg)
                unit_normal = _price_per_unit(int(row["normal_price_idr"]), units_per_kg)
                line_total = unit_active * qty_units
                line_savings = max(0, (unit_normal - unit_active) * qty_units)
                total_idr += line_total
                total_savings_idr += line_savings
                line_items.append(
                    {
                        "sku": sku,
                        "name": row["name"],
                        "unit": row["unit"],
                        "qty_units": qty_units,
                        "qty_kg": _units_to_kg(qty_units, units_per_kg),
                        "unit_price_idr": unit_active,
                        "line_total_idr": line_total,
                        "savings_idr": line_savings,
                    }
                )
            conn.commit()

        receipt = {
            "order_id": f"ORD-{int(_now_utc().timestamp())}",
            "items": line_items,
            "total_idr": total_idr,
            "total_savings_idr": total_savings_idr,
            "created_at": _now_utc().isoformat(),
        }
        self.append_audit_log(
            run_id=None,
            event_type="STOREFRONT_CHECKOUT",
            actor="customer_demo",
            summary=f"Checkout simulasi {receipt['order_id']} senilai Rp{total_idr:,} (hemat Rp{total_savings_idr:,})",
            metadata=receipt,
        )
        return receipt

    def append_audit_log(
        self,
        run_id: str | None,
        event_type: str,
        actor: str,
        summary: str,
        artifact_pdf_url: str | None = None,
        telegram_status: str | None = None,
        metadata: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        with self._connect() as conn:
            row = conn.execute(
                """
                INSERT INTO audit_logs (
                    run_id, event_type, actor, summary, artifact_pdf_url, telegram_status, metadata
                )
                VALUES (%s, %s, %s, %s, %s, %s, %s)
                RETURNING *
                """,
                (run_id, event_type, actor, summary, artifact_pdf_url, telegram_status, Json(_json_safe(metadata or {}))),
            ).fetchone()
            conn.commit()
        row["created_at"] = _iso(row["created_at"])
        return row

    def list_audit_logs(self, limit: int = 100) -> list[dict[str, Any]]:
        with self._connect() as conn:
            rows = conn.execute(
                "SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT %s", (limit,)
            ).fetchall()
        return [{**r, "created_at": _iso(r["created_at"])} for r in rows]


def create_repository() -> Repository:
    """Create PostgreSQL repository if DATABASE_URL is configured and reachable, else in-memory."""
    force_mem = os.getenv("USE_INMEMORY_DB", "").lower() in ("1", "true", "yes")
    dsn = os.getenv("DATABASE_URL", "").strip()
    if force_mem or not dsn:
        return InMemoryRepository()
    try:
        repo = PostgresRepository(dsn)
        repo.ensure_schema()
        return repo
    except Exception as exc:
        logger.warning("PostgreSQL tidak tersedia (%s), beralih ke InMemoryRepository.", exc)
        return InMemoryRepository()
