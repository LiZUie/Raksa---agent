from __future__ import annotations

import csv
import io
import re
from typing import Any

import httpx

REQUIRED_COLUMNS = {"sku", "name", "hpp_idr", "normal_price_idr", "stock_kg"}


def normalize_sheets_csv_url(url: str) -> str:
    """Convert a Google Sheets view/edit URL into a direct CSV export URL."""
    clean = url.strip()
    if "docs.google.com/spreadsheets/d/" not in clean:
        return clean
    match = re.search(r"/spreadsheets/d/([a-zA-Z0-9_-]+)", clean)
    if not match:
        raise ValueError("URL Google Sheets tidak valid")
    sheet_id = match.group(1)
    gid_match = re.search(r"[?&#]gid=(\d+)", clean)
    gid_param = f"&gid={gid_match.group(1)}" if gid_match else ""
    return f"https://docs.google.com/spreadsheets/d/{sheet_id}/export?format=csv{gid_param}"


def parse_inventory_csv(csv_text: str) -> list[dict[str, Any]]:
    """Parse and validate produce batch inventory rows from CSV text."""
    stripped = csv_text.strip()
    if not stripped:
        raise ValueError("Berkas CSV kosong")

    reader = csv.DictReader(io.StringIO(stripped))
    if not reader.fieldnames:
        raise ValueError("Header CSV tidak ditemukan")

    normalized_headers = {h.strip().lower() for h in reader.fieldnames if h}
    missing = REQUIRED_COLUMNS - normalized_headers
    if missing:
        raise ValueError(f"Kolom wajib tidak lengkap: {', '.join(sorted(missing))}")

    rows: list[dict[str, Any]] = []
    for idx, raw_row in enumerate(reader, start=2):
        row = {k.strip().lower(): (v.strip() if isinstance(v, str) else "") for k, v in raw_row.items() if k}
        sku = row.get("sku", "")
        name = row.get("name", "")
        if not sku or not name:
            raise ValueError(f"Baris {idx}: sku dan name wajib diisi")

        try:
            hpp_idr = int(float(row["hpp_idr"]))
            normal_price_idr = int(float(row["normal_price_idr"]))
            stock_kg = float(row["stock_kg"])
            min_stock_kg = float(row.get("min_stock_kg") or 15.0)
            base_shelf_life_days = int(float(row.get("base_shelf_life_days") or 4))
            elapsed_hours = float(row.get("elapsed_hours") or 0.0)
            freshness_score = int(float(row.get("freshness_score") or 90))
            units_per_kg = int(float(row.get("units_per_kg") or 6))
        except ValueError as exc:
            raise ValueError(f"Baris {idx}: format angka tidak valid") from exc

        if hpp_idr <= 0 or normal_price_idr <= 0 or stock_kg < 0 or units_per_kg <= 0:
            raise ValueError(f"Baris {idx}: nilai harga, konversi unit, dan stok tidak boleh negatif/nol")

        rows.append(
            {
                "sku": sku,
                "name": name,
                "category": row.get("category") or "Sayur Segar",
                "unit": row.get("unit") or "buah",
                "units_per_kg": units_per_kg,
                "hpp_idr": hpp_idr,
                "normal_price_idr": normal_price_idr,
                "active_price_idr": int(float(row["active_price_idr"])) if row.get("active_price_idr") else normal_price_idr,
                "min_stock_kg": min_stock_kg,
                "base_shelf_life_days": max(1, base_shelf_life_days),
                "batch_code": row.get("batch_code") or f"B-{sku}",
                "stock_kg": stock_kg,
                "elapsed_hours": max(0.0, elapsed_hours),
                "freshness_score": max(0, min(100, freshness_score)),
            }
        )

    if not rows:
        raise ValueError("Tidak ada baris data pada CSV")
    return rows


async def fetch_csv_from_url(url: str) -> str:
    """Download CSV text from a direct CSV or Google Sheets link."""
    export_url = normalize_sheets_csv_url(url)
    async with httpx.AsyncClient(timeout=8.0, follow_redirects=True) as client:
        resp = await client.get(export_url)
        resp.raise_for_status()
        return resp.text
