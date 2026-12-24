from app.quant.engine import (
    BundleItemInput,
    SupplierCandidate,
    calculate_fresh_rescue_pricing,
    compute_adjusted_shelf_life,
    evaluate_bundle_pricing,
    rank_suppliers,
    route_agent_mode,
)


def test_hot_room_accelerates_decay_and_routes_to_mode_rem():
    freshness = compute_adjusted_shelf_life(
        base_shelf_life_days=5,
        elapsed_hours=96,
        room_temp_c=32.0,
        outdoor_temp_c=31.0,
        humidity_pct=86.0,
        vision_score=42,
    )
    assert freshness.decay_multiplier > 1.0
    assert freshness.status in ("MULAI_LAYU", "KRITIS")
    mode = route_agent_mode(freshness=freshness, stock_kg=50.0, min_stock_kg=20.0)
    assert mode == "MODE_REM"


def test_fresh_rescue_pricing_stays_above_break_even_by_default():
    plan = calculate_fresh_rescue_pricing(
        hpp_idr=10000,
        normal_price_idr=16000,
        stock_kg=50.0,
    )
    assert plan.break_even_price_idr == 10500
    assert plan.within_safe_margin is True
    assert plan.recommended_price_idr >= plan.break_even_price_idr
    assert plan.estimated_net_profit_idr >= 0


def test_excessive_manual_discount_flags_unsafe_margin():
    plan = calculate_fresh_rescue_pricing(
        hpp_idr=10000,
        normal_price_idr=16000,
        stock_kg=50.0,
        target_discount_pct=50.0,
    )
    assert plan.recommended_price_idr == 8000
    assert plan.within_safe_margin is False
    assert plan.estimated_net_profit_idr < 0


def test_bundle_pricing_for_soup_pack_discussion():
    # 0.5 kg tomat (5.000) + 0.5 kg wortel (4.500) = HPP 9.500 -> break-even 9.975
    eval_res = evaluate_bundle_pricing(
        items=[
            BundleItemInput(sku="VEG-TMT-01", name="Tomat Merah", hpp_idr=10000, qty_kg=0.5),
            BundleItemInput(sku="VEG-WRT-03", name="Wortel Brastagi", hpp_idr=9000, qty_kg=0.5),
        ],
        bundle_price_idr=15000,
    )
    assert eval_res.total_hpp_idr == 9500
    assert eval_res.break_even_bundle_idr == 9975
    assert eval_res.net_profit_idr == 5025
    assert eval_res.is_profitable is True


def test_heavy_rain_favors_nearest_reliable_supplier_and_triggers_mode_gas():
    freshness = compute_adjusted_shelf_life(
        base_shelf_life_days=2,
        elapsed_hours=4,
        room_temp_c=25.0,
        outdoor_temp_c=25.0,
        humidity_pct=78.0,
        vision_score=92,
    )
    assert freshness.status == "SEGAR"
    mode = route_agent_mode(freshness=freshness, stock_kg=19.0, min_stock_kg=15.0, rain_mm=18.0)
    assert mode == "MODE_GAS"

    candidates = [
        SupplierCandidate(
            id="far-cheap",
            name="Pemasok Jauh",
            city="Bandung",
            distance_km=60.0,
            unit_price_idr=6800,
            daily_capacity_kg=100.0,
            reliability_score=0.90,
        ),
        SupplierCandidate(
            id="near-reliable",
            name="Pemasok Dekat",
            city="Bogor",
            distance_km=12.0,
            unit_price_idr=7100,
            daily_capacity_kg=100.0,
            reliability_score=0.97,
        ),
    ]
    ranked = rank_suppliers(candidates, required_kg=30.0, rain_mm=18.0)
    assert ranked[0].supplier_id == "near-reliable"
