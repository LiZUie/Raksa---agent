from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_health_and_demo_inventory():
    res = client.get("/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"

    inv = client.get("/api/inventory/demo")
    assert inv.status_code == 200
    assert len(inv.json()["products"]) >= 3


def test_iot_telemetry_and_quant_evaluate_mode_rem():
    iot = client.post(
        "/api/iot/telemetry",
        json={"zone_name": "Rak Sayur Buah", "temperature_c": 32.0, "humidity_pct": 85.0},
    )
    assert iot.status_code == 200
    assert iot.json()["telemetry"]["temperature_c"] == 32.0

    eval_res = client.post(
        "/api/quant/evaluate",
        json={
            "sku": "VEG-TMT-01",
            "hpp_idr": 10000,
            "normal_price_idr": 16000,
            "stock_kg": 50.0,
            "min_stock_kg": 20.0,
            "base_shelf_life_days": 5,
            "elapsed_hours": 96.0,
            "room_temp_c": 32.0,
            "outdoor_temp_c": 30.0,
            "humidity_pct": 85.0,
            "vision_score": 42,
        },
    )
    assert eval_res.status_code == 200
    body = eval_res.json()
    assert body["mode"] == "MODE_REM"
    assert body["rescue_plan"]["within_safe_margin"] is True


def test_bundle_check_endpoint():
    res = client.post(
        "/api/quant/bundle-check",
        json={
            "items": [
                {"sku": "VEG-TMT-01", "name": "Tomat", "hpp_idr": 10000, "qty_kg": 0.5},
                {"sku": "VEG-WRT-03", "name": "Wortel", "hpp_idr": 9000, "qty_kg": 0.5},
            ],
            "bundle_price_idr": 15000,
        },
    )
    assert res.status_code == 200
    assert res.json()["is_profitable"] is True
    assert res.json()["net_profit_idr"] == 5025
