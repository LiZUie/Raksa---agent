import os

os.environ["USE_INMEMORY_DB"] = "1"

from fastapi.testclient import TestClient

from app.main import app, repo
from app.services.importer import normalize_sheets_csv_url, parse_inventory_csv
from app.services.pdf import build_fresh_rescue_pdf, build_purchase_order_pdf

client = TestClient(app)


def test_normalize_google_sheets_url():
    raw = "https://docs.google.com/spreadsheets/d/1AbCDefGhIjk/edit?gid=12345#gid=12345"
    assert normalize_sheets_csv_url(raw) == (
        "https://docs.google.com/spreadsheets/d/1AbCDefGhIjk/export?format=csv&gid=12345"
    )


def test_csv_import_and_demo_reset():
    repo.reset_demo_data()
    csv_body = (
        "sku,name,category,hpp_idr,normal_price_idr,stock_kg,min_stock_kg,base_shelf_life_days,elapsed_hours,freshness_score\n"
        "VEG-BRC-99,Brokoli Segar,Sayur Bunga,14000,22000,25,10,4,12,88\n"
    )
    res = client.post("/api/inventory/import", data={"csv_text": csv_body})
    assert res.status_code == 200
    assert res.json()["imported_count"] == 1
    skus = [p["sku"] for p in res.json()["snapshot"]["products"]]
    assert "VEG-BRC-99" in skus

    reset = client.post("/api/inventory/demo/reset")
    assert reset.status_code == 200
    assert "VEG-TMT-01" in [p["sku"] for p in reset.json()["products"]]


def test_pdf_generators_output_valid_pdf_bytes():
    po_bytes = build_purchase_order_pdf(
        run_id="run-test1234",
        sku="VEG-BYM-02",
        product_name="Bayam Hijau Organik",
        supplier_name="Tani Cisarua Sejahtera",
        supplier_city="Bogor Puncak",
        distance_km=24.5,
        order_qty_kg=30.0,
        unit_price_idr=7100,
        total_po_idr=213000,
    )
    assert po_bytes.startswith(b"%PDF")

    fr_bytes = build_fresh_rescue_pdf(
        run_id="run-test5678",
        sku="VEG-TMT-01",
        product_name="Tomat Merah Segar",
        stock_kg=50.0,
        normal_price_idr=16000,
        active_price_idr=11200,
        break_even_idr=10500,
        recovered_cash_idr=560000,
        promo_label="Fresh-Rescue -30%",
    )
    assert fr_bytes.startswith(b"%PDF")


def test_hitl_mode_rem_approve_idempotency_bundle_and_checkout():
    repo.reset_demo_data()
    client.post(
        "/api/iot/telemetry",
        json={"zone_name": "Rak Utama", "temperature_c": 32.0, "humidity_pct": 85.0},
    )
    draft = client.post("/api/agent/draft", json={"batch_id": "batch-tomat-04", "vision_score": 42})
    assert draft.status_code == 200
    run_id = draft.json()["id"]
    assert draft.json()["mode"] == "MODE_REM"
    assert draft.json()["state"] == "PENDING_APPROVAL"

    decision_payload = {
        "run_id": run_id,
        "action": "modify",
        "overrides": {
            "discount_pct": 30.0,
            "bundle_name": "Paket Sop Hemat",
            "bundle_price_idr": 15000,
            "bundle_items": [
                {"sku": "VEG-TMT-01", "name": "Tomat Merah", "hpp_idr": 10000, "qty_kg": 0.5},
                {"sku": "VEG-WRT-03", "name": "Wortel Brastagi", "hpp_idr": 9000, "qty_kg": 0.5},
            ],
        },
    }
    res = client.post("/api/agent/decide", json=decision_payload, headers={"Idempotency-Key": "idem-rem-1"})
    assert res.status_code == 200
    body = res.json()
    assert body["status"] == "executed"
    pdf_url = body["audit"]["artifact_pdf_url"]
    assert pdf_url.startswith("/artifacts/")

    # Ensure PDF artifact is genuinely downloadable from FastAPI static mount
    pdf_dl = client.get(pdf_url)
    assert pdf_dl.status_code == 200
    assert pdf_dl.content.startswith(b"%PDF")

    # Idempotency replay must not duplicate execution
    replay = client.post("/api/agent/decide", json=decision_payload, headers={"Idempotency-Key": "idem-rem-1"})
    assert replay.status_code == 200
    assert replay.json()["status"] == "idempotent_replay"

    # Storefront reflects RESTOCK_BLOCKED, active discount, and new cooking bundle
    storefront = client.get("/api/storefront/products").json()["products"]
    tomat = next(p for p in storefront if p["sku"] == "VEG-TMT-01")
    assert tomat["restock_blocked"] is True
    assert tomat["active_price_idr"] == 11200
    bundles = [p for p in storefront if p["is_bundle"]]
    assert len(bundles) == 1

    # Simulated customer checkout decrements stock and calculates savings
    checkout = client.post("/api/storefront/checkout", json={"items": [{"sku": "VEG-TMT-01", "qty_kg": 2.0}]})
    assert checkout.status_code == 200
    assert checkout.json()["receipt"]["total_idr"] == 22400
    assert checkout.json()["receipt"]["total_savings_idr"] == 9600


def test_hitl_mode_gas_approve_and_audit_csv_export():
    repo.reset_demo_data()
    draft = client.post(
        "/api/agent/draft",
        json={"batch_id": "batch-bayam-09", "vision_score": 92, "rain_mm_override": 15.0, "reorder_qty_kg": 30.0},
    )
    assert draft.status_code == 200
    assert draft.json()["mode"] == "MODE_GAS"
    run_id = draft.json()["id"]

    res = client.post(
        "/api/agent/decide",
        json={"run_id": run_id, "action": "approve", "overrides": {"reorder_qty_kg": 30.0}},
        headers={"Idempotency-Key": "idem-gas-1"},
    )
    assert res.status_code == 200
    assert res.json()["run"]["state"] == "EXECUTED"
    assert res.json()["audit"]["telegram_status"] == "SIMULATED_LOG"

    csv_export = client.get("/api/audit-logs/export")
    assert csv_export.status_code == 200
    assert "MODE_GAS_EXECUTED" in csv_export.text


def test_hitl_reject_keeps_storefront_unchanged():
    repo.reset_demo_data()
    draft = client.post("/api/agent/draft", json={"batch_id": "batch-tomat-04", "vision_score": 42})
    run_id = draft.json()["id"]

    rej = client.post(
        "/api/agent/decide",
        json={"run_id": run_id, "action": "reject", "reason": "Masih ada pesanan katering harga normal"},
        headers={"Idempotency-Key": "idem-rej-1"},
    )
    assert rej.status_code == 200
    assert rej.json()["status"] == "rejected"

    storefront = client.get("/api/storefront/products").json()["products"]
    tomat = next(p for p in storefront if p["sku"] == "VEG-TMT-01")
    assert tomat["restock_blocked"] is False
    assert tomat["active_price_idr"] == 16000


def test_shelf_pickup_reconcile_and_proactive_alerts_stay_consistent():
    repo.reset_demo_data()

    # Shelf pickup of 5 kg from Wortel (38 kg -> 33 kg)
    pickup = client.post(
        "/api/inventory/adjust",
        json={"sku": "VEG-WRT-03", "qty_kg": 5.0, "reason_type": "SHELF_PICKUP", "note": "Diambil pembeli toko"},
    )
    assert pickup.status_code == 200
    assert pickup.json()["adjustment"]["new_stock_kg"] == 33.0

    # Over-deduction is rejected so stock never goes negative
    invalid = client.post(
        "/api/inventory/adjust",
        json={"sku": "VEG-WRT-03", "qty_kg": 100.0, "reason_type": "SHELF_PICKUP"},
    )
    assert invalid.status_code == 400

    # Reconcile drops Wortel sharply (33 kg -> 10 kg = 69.7% shrinkage, below min_stock 18 kg) -> triggers proactive alert
    reconcile = client.post(
        "/api/inventory/adjust",
        json={"sku": "VEG-WRT-03", "physical_stock_kg": 10.0, "reason_type": "RECONCILE", "note": "Susut opname rak"},
    )
    assert reconcile.status_code == 200
    assert reconcile.json()["adjustment"]["new_stock_kg"] == 10.0
    assert reconcile.json()["adjustment"]["shrinkage_pct"] >= 60.0
    assert len(reconcile.json()["proactive_alerts"]) >= 1

    # Storefront product reflects exact reconciled stock_kg = 10.0
    wortel = next(p for p in reconcile.json()["products"] if p["sku"] == "VEG-WRT-03")
    assert wortel["stock_kg"] == 10.0


def test_iot_spike_triggers_proactive_alerts_and_next_day_scheduling():
    repo.reset_demo_data()
    iot = client.post(
        "/api/iot/telemetry",
        json={"zone_name": "Chiller B2", "temperature_c": 33.0, "humidity_pct": 89.0},
    )
    assert iot.status_code == 200
    assert len(iot.json()["proactive_alerts"]) >= 1

    alerts_res = client.get("/api/alerts")
    assert alerts_res.status_code == 200
    pending = alerts_res.json()["pending_runs"]
    tomat_run = next(r for r in pending if r["batch_id"] == "batch-tomat-04")

    # Schedule Mode REM for next morning instead of changing today's storefront price immediately
    sched = client.post(
        "/api/agent/decide",
        json={"run_id": tomat_run["id"], "action": "approve", "apply_timing": "NEXT_DAY"},
        headers={"Idempotency-Key": "idem-sched-1"},
    )
    assert sched.status_code == 200
    assert sched.json()["status"] == "scheduled"
    assert sched.json()["run"]["state"] == "SCHEDULED"

    # Today's storefront price stays unchanged until scheduled rollout
    storefront = client.get("/api/storefront/products").json()["products"]
    tomat = next(p for p in storefront if p["sku"] == "VEG-TMT-01")
    assert tomat["active_price_idr"] == 16000
    assert tomat["restock_blocked"] is False


def test_unit_sync_between_shelf_checkout_and_vision_observe():
    repo.reset_demo_data()
    # Wortel: 38.0 kg * 6 buah/kg = 228 buah, Rp2.500/buah
    storefront = client.get("/api/storefront/products").json()["products"]
    wortel = next(p for p in storefront if p["sku"] == "VEG-WRT-03")
    assert wortel["unit"] == "buah"
    assert wortel["units_per_kg"] == 6
    assert wortel["stock_units"] == 228
    assert wortel["unit_active_price_idr"] == 2500

    # Shelf pickup of 10 buah (228 -> 218 buah)
    pickup = client.post(
        "/api/inventory/adjust",
        json={"sku": "VEG-WRT-03", "qty_units": 10, "reason_type": "SHELF_PICKUP"},
    )
    assert pickup.status_code == 200
    assert pickup.json()["adjustment"]["new_units"] == 218

    # Storefront checkout of 8 buah (218 -> 210 buah = 35.0 kg)
    co = client.post(
        "/api/storefront/checkout",
        json={"items": [{"sku": "VEG-WRT-03", "qty_units": 8}]},
    )
    assert co.status_code == 200
    assert co.json()["receipt"]["total_idr"] == 20000
    wortel_after_co = next(p for p in co.json()["products"] if p["sku"] == "VEG-WRT-03")
    assert wortel_after_co["stock_units"] == 210
    assert wortel_after_co["stock_kg"] == 35.0

    # Vision camera sees only 170 buah on shelf (missing 40 buah = 19.0% leakage) -> syncs CO & triggers alert
    obs = client.post(
        "/api/vision/observe",
        json={"sku": "VEG-WRT-03", "observed_units": 170, "freshness_score": 68, "sync_to_shelf": True},
    )
    assert obs.status_code == 200
    assert obs.json()["missing_units"] == 40
    assert obs.json()["missing_pct"] == 19.0
    assert len(obs.json()["proactive_alerts"]) >= 1
    assert "selisih jumlah rak 40 buah" in obs.json()["proactive_alerts"][0]["summary"]
    wortel_synced = next(p for p in obs.json()["products"] if p["sku"] == "VEG-WRT-03")
    assert wortel_synced["stock_units"] == 170
    assert wortel_synced["freshness_status"] == "MULAI_LAYU"


def test_next_day_scheduled_promo_executes_when_due_or_triggered():
    repo.reset_demo_data()
    draft = client.post("/api/agent/draft", json={"batch_id": "batch-tomat-04", "vision_score": 42})
    run_id = draft.json()["id"]

    # Schedule for a past timestamp -> auto-executes on storefront fetch
    sched = client.post(
        "/api/agent/decide",
        json={
            "run_id": run_id,
            "action": "approve",
            "apply_timing": "NEXT_DAY",
            "scheduled_for": "2025-01-01T06:00:00+07:00",
        },
        headers={"Idempotency-Key": "idem-sched-due-1"},
    )
    assert sched.status_code == 200
    assert sched.json()["run"]["state"] == "SCHEDULED"

    products = client.get("/api/storefront/products").json()["products"]
    tomat = next(p for p in products if p["sku"] == "VEG-TMT-01")
    assert tomat["active_price_idr"] < 16000
    assert tomat["restock_blocked"] is True
    assert client.get(f"/api/agent/runs/{run_id}").json()["state"] == "EXECUTED"

    # Future schedule stays inactive until force-triggered via /api/agent/scheduled/run
    repo.reset_demo_data()
    draft2 = client.post("/api/agent/draft", json={"batch_id": "batch-kangkung-11", "vision_score": 35})
    run2_id = draft2.json()["id"]
    sched2 = client.post(
        "/api/agent/decide",
        json={
            "run_id": run2_id,
            "action": "approve",
            "apply_timing": "NEXT_DAY",
            "scheduled_for": "2099-01-01T06:00:00+07:00",
        },
        headers={"Idempotency-Key": "idem-sched-future-1"},
    )
    assert sched2.status_code == 200
    trigger = client.post("/api/agent/scheduled/run", json={"run_id": run2_id, "force": True})
    assert trigger.status_code == 200
    assert trigger.json()["executed_count"] == 1
    kangkung = next(p for p in trigger.json()["products"] if p["sku"] == "VEG-KNG-05")
    assert kangkung["active_price_idr"] < 11000
    assert kangkung["restock_blocked"] is True
