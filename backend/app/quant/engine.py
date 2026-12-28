from __future__ import annotations

import math
from typing import Literal
from pydantic import BaseModel, Field

FreshnessStatus = Literal["SEGAR", "MULAI_LAYU", "KRITIS"]
AgentMode = Literal["NORMAL", "MODE_GAS", "MODE_REM"]


class FreshnessAssessment(BaseModel):
    """Calibrated produce freshness state derived from batch age, telemetry, and vision."""

    effective_freshness_score: int = Field(ge=0, le=100)
    remaining_days: float = Field(ge=0.0)
    decay_multiplier: float = Field(gt=0.0)
    status: FreshnessStatus


class FreshRescuePlan(BaseModel):
    """Deterministic break-even pricing and waste-avoidance calculation for Mode REM."""

    break_even_price_idr: int
    recommended_price_idr: int
    discount_pct: float
    max_safe_discount_pct: float
    estimated_net_profit_idr: int
    recovered_cash_idr: int
    loss_avoided_idr: int
    within_safe_margin: bool


class BundleItemInput(BaseModel):
    """Single item included inside a promotional cooking bundle."""

    sku: str
    name: str
    hpp_idr: int = Field(gt=0)
    qty_kg: float = Field(gt=0)


class BundleEvaluation(BaseModel):
    """Margin evaluation for a custom bundle price requested during HITL discussion."""

    total_hpp_idr: int
    break_even_bundle_idr: int
    bundle_price_idr: int
    net_profit_idr: int
    margin_pct: float
    is_profitable: bool


class SupplierCandidate(BaseModel):
    """Local supplier record considered during Mode GAS procurement."""

    id: str
    name: str
    city: str
    distance_km: float = Field(ge=0)
    unit_price_idr: int = Field(gt=0)
    daily_capacity_kg: float = Field(gt=0)
    reliability_score: float = Field(ge=0.0, le=1.0)


class SupplierRecommendation(BaseModel):
    """Ranked supplier recommendation with estimated PO cost."""

    supplier_id: str
    supplier_name: str
    city: str
    distance_km: float
    unit_price_idr: int
    order_qty_kg: float
    total_po_idr: int
    score: float


def classify_freshness_status(score: int, remaining_days: float) -> FreshnessStatus:
    """Classify produce freshness from combined score and remaining shelf life."""
    if score < 40 or remaining_days <= 0.5:
        return "KRITIS"
    if score < 70 or remaining_days <= 1.0:
        return "MULAI_LAYU"
    return "SEGAR"


def compute_adjusted_shelf_life(
    base_shelf_life_days: int,
    elapsed_hours: float,
    room_temp_c: float,
    outdoor_temp_c: float,
    humidity_pct: float,
    vision_score: int | None = None,
) -> FreshnessAssessment:
    """Compute calibrated freshness score and remaining days using IoT and weather signals."""
    if base_shelf_life_days <= 0:
        raise ValueError("base_shelf_life_days must be positive")

    elapsed_days = max(0.0, elapsed_hours) / 24.0
    effective_temp = 0.7 * room_temp_c + 0.3 * outdoor_temp_c

    # Heat above 25C and extreme humidity accelerate produce respiration and wilting.
    temp_penalty = max(0.0, effective_temp - 25.0) * 0.06
    humidity_penalty = max(0.0, humidity_pct - 82.0) * 0.015
    decay_multiplier = round(1.0 + temp_penalty + humidity_penalty, 3)

    adjusted_elapsed_days = elapsed_days * decay_multiplier
    remaining_days = round(max(0.0, base_shelf_life_days - adjusted_elapsed_days), 2)
    age_score = max(0.0, min(100.0, (remaining_days / base_shelf_life_days) * 100.0))

    if vision_score is not None:
        clamped_vision = max(0, min(100, vision_score))
        # Trust the lower indicator slightly more so visible wilting is never masked by batch age.
        blended = min(age_score, 0.4 * age_score + 0.6 * clamped_vision)
        effective_score = int(round(blended))
    else:
        effective_score = int(round(age_score))

    status = classify_freshness_status(effective_score, remaining_days)
    return FreshnessAssessment(
        effective_freshness_score=effective_score,
        remaining_days=remaining_days,
        decay_multiplier=decay_multiplier,
        status=status,
    )


def calculate_fresh_rescue_pricing(
    hpp_idr: int,
    normal_price_idr: int,
    stock_kg: float,
    ops_buffer_pct: float = 0.05,
    target_discount_pct: float | None = None,
) -> FreshRescuePlan:
    """Compute safe Fresh-Rescue discount pricing above break-even HPP."""
    if hpp_idr <= 0 or normal_price_idr <= 0 or stock_kg < 0:
        raise ValueError("Invalid HPP, normal price, or stock quantity")

    break_even_price = int(math.ceil(hpp_idr * (1.0 + max(0.0, ops_buffer_pct))))
    raw_max_discount = ((normal_price_idr - break_even_price) / normal_price_idr) * 100.0
    max_safe_discount_pct = round(max(0.0, raw_max_discount), 1)

    if target_discount_pct is None:
        # Target 75% of available margin headroom so clearance is attractive without risking a loss.
        chosen_discount = round(min(max_safe_discount_pct, max(10.0, max_safe_discount_pct * 0.75)), 1)
    else:
        chosen_discount = round(max(0.0, min(80.0, target_discount_pct)), 1)

    recommended_price = int(round(normal_price_idr * (1.0 - chosen_discount / 100.0) / 100.0) * 100)
    within_safe_margin = recommended_price >= break_even_price

    recovered_cash = int(round(recommended_price * stock_kg))
    total_cost = int(round(break_even_price * stock_kg))
    net_profit = recovered_cash - total_cost
    loss_avoided = int(round(hpp_idr * stock_kg)) if within_safe_margin else max(0, recovered_cash)

    return FreshRescuePlan(
        break_even_price_idr=break_even_price,
        recommended_price_idr=recommended_price,
        discount_pct=chosen_discount,
        max_safe_discount_pct=max_safe_discount_pct,
        estimated_net_profit_idr=net_profit,
        recovered_cash_idr=recovered_cash,
        loss_avoided_idr=loss_avoided,
        within_safe_margin=within_safe_margin,
    )


def evaluate_bundle_pricing(
    items: list[BundleItemInput],
    bundle_price_idr: int,
    ops_buffer_pct: float = 0.05,
) -> BundleEvaluation:
    """Evaluate profitability of a proposed cooking bundle during HITL discussion."""
    if not items or bundle_price_idr <= 0:
        raise ValueError("Bundle requires at least one item and a positive price")

    total_hpp = int(round(sum(item.hpp_idr * item.qty_kg for item in items)))
    break_even = int(math.ceil(total_hpp * (1.0 + max(0.0, ops_buffer_pct))))
    net_profit = bundle_price_idr - break_even
    margin_pct = round((net_profit / bundle_price_idr) * 100.0, 2)

    return BundleEvaluation(
        total_hpp_idr=total_hpp,
        break_even_bundle_idr=break_even,
        bundle_price_idr=bundle_price_idr,
        net_profit_idr=net_profit,
        margin_pct=margin_pct,
        is_profitable=net_profit >= 0,
    )


def rank_suppliers(
    suppliers: list[SupplierCandidate],
    required_kg: float,
    rain_mm: float = 0.0,
) -> list[SupplierRecommendation]:
    """Rank suppliers by price, distance (penalized during heavy rain), and reliability."""
    if required_kg <= 0:
        raise ValueError("required_kg must be positive")

    eligible = [s for s in suppliers if s.daily_capacity_kg >= required_kg]
    if not eligible:
        return []

    max_price = max(s.unit_price_idr for s in eligible)
    max_dist = max((s.distance_km for s in eligible), default=1.0) or 1.0
    rain_weight = 0.35 if rain_mm >= 10.0 else 0.20
    price_weight = 0.55 if rain_mm < 10.0 else 0.40
    reliability_weight = round(1.0 - price_weight - rain_weight, 2)

    ranked: list[SupplierRecommendation] = []
    for sup in eligible:
        price_score = 1.0 - (sup.unit_price_idr / max_price) * 0.5
        dist_score = 1.0 - (sup.distance_km / max_dist)
        composite = round(
            (price_weight * price_score) + (rain_weight * dist_score) + (reliability_weight * sup.reliability_score),
            4,
        )
        ranked.append(
            SupplierRecommendation(
                supplier_id=sup.id,
                supplier_name=sup.name,
                city=sup.city,
                distance_km=sup.distance_km,
                unit_price_idr=sup.unit_price_idr,
                order_qty_kg=required_kg,
                total_po_idr=int(round(sup.unit_price_idr * required_kg)),
                score=composite,
            )
        )

    ranked.sort(key=lambda item: item.score, reverse=True)
    return ranked


def route_agent_mode(
    freshness: FreshnessAssessment,
    stock_kg: float,
    min_stock_kg: float,
    rain_mm: float = 0.0,
    restock_blocked: bool = False,
) -> AgentMode:
    """Route a produce batch deterministically to MODE_REM, MODE_GAS, or NORMAL."""
    if freshness.status in ("MULAI_LAYU", "KRITIS") or freshness.remaining_days <= 1.0:
        return "MODE_REM"
    if restock_blocked:
        return "NORMAL"

    supply_risk_multiplier = 1.4 if rain_mm >= 10.0 else 1.0
    if stock_kg <= min_stock_kg * supply_risk_multiplier:
        return "MODE_GAS"
    return "NORMAL"


def recommend_apply_timing(freshness: FreshnessAssessment) -> Literal["IMMEDIATE", "NEXT_DAY"]:
    """Recommend immediate markdown for critical produce, or next-morning rollout when slightly more stable."""
    if freshness.status == "KRITIS" or freshness.remaining_days <= 1.0:
        return "IMMEDIATE"
    return "NEXT_DAY"
