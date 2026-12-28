import type {
  AgentMode,
  FreshnessStatus,
  GasProposal,
  NormalProposal,
  Product,
  RemProposal,
  Supplier,
  SupplierRanked,
} from './types';

export const OPERATIONAL_COST_PER_KG = 1200; // Rp1.200/kg handling + chilling + packaging
export const BUNDLE_PACKAGING_COST = 1000;

export function formatIdr(amount: number): string {
  const rounded = Math.round(amount);
  const sign = rounded < 0 ? '-' : '';
  const formatted = Math.abs(rounded)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${sign}Rp${formatted}`;
}

/**
 * Deterministic thermal & humidity decay multiplier.
 * Ideal cold storage: 2-6 C and 85-95% RH -> 1.0x decay.
 * Above 30 C accelerates shelf-life loss sharply per PRD 1C.
 */
export function calculateDecayMultiplier(temperatureC: number, humidityPct: number): number {
  let tempFactor = 1.0;
  if (temperatureC > 30) {
    tempFactor = 1.8 + (temperatureC - 30) * 0.14;
  } else if (temperatureC > 18) {
    tempFactor = 1.25 + (temperatureC - 18) * 0.045;
  } else if (temperatureC > 8) {
    tempFactor = 1.05 + (temperatureC - 8) * 0.02;
  } else if (temperatureC < 1) {
    tempFactor = 1.35; // chilling injury
  }

  let humidityFactor = 1.0;
  if (humidityPct < 80) {
    humidityFactor = 1 + (80 - humidityPct) * 0.018;
  } else if (humidityPct > 93) {
    humidityFactor = 1 + (humidityPct - 93) * 0.055; // condensation mold risk
  }

  return Number((tempFactor * humidityFactor).toFixed(2));
}

export function deriveFreshnessStatus(score: number): FreshnessStatus {
  if (score >= 76) return 'SEGAR';
  if (score >= 48) return 'MULAI_LAYU';
  return 'KRITIS';
}

export function recalibrateProductWithTelemetry(
  product: Product,
  temperatureC: number,
  humidityPct: number
): Product {
  const multiplier = calculateDecayMultiplier(temperatureC, humidityPct);
  const adjustedDays = Number(
    Math.max(0.3, Math.min(product.base_shelf_life_days, product.base_shelf_life_days / multiplier)).toFixed(1)
  );

  // Thermal stress penalty (ideal cold storage: 2–10°C)
  let tempPenalty = 0;
  if (temperatureC >= 30) {
    tempPenalty = Math.round((temperatureC - 26) * 3.4);
  } else if (temperatureC > 12) {
    tempPenalty = Math.round((temperatureC - 12) * 0.9);
  } else if (temperatureC < 2) {
    tempPenalty = 6; // chilling injury
  }

  // Humidity stress penalty (ideal produce RH: 80–93%)
  let humidityPenalty = 0;
  if (humidityPct < 80) {
    // Low humidity accelerates transpiration & wilting
    humidityPenalty = Math.round((80 - humidityPct) * 0.85);
  } else if (humidityPct > 93) {
    // Excess humidity causes condensation & fungal spoilage
    humidityPenalty = Math.round((humidityPct - 93) * 2.4);
  }

  const totalPenalty = tempPenalty + humidityPenalty;
  // Derive deterministic score from product's healthy baseline so both temp & humidity affect score symmetrically
  const healthyBase =
    product.base_shelf_life_days >= 6
      ? 95
      : product.base_shelf_life_days >= 4.5
      ? 90
      : product.base_shelf_life_days >= 3
      ? 87
      : 84;
  const effectiveBase =
    product.status === 'KRITIS' && totalPenalty === 0
      ? Math.max(product.freshness_score, healthyBase - 6)
      : healthyBase;

  const finalScore = Math.max(22, Math.min(98, effectiveBase - totalPenalty));

  return {
    ...product,
    remaining_days: adjustedDays,
    freshness_score: finalScore,
    status: deriveFreshnessStatus(finalScore),
  };
}

/**
 * Deterministic 3-branch router per PRD Fitur 2:
 * - MODE_REM: remaining_days <= 2 OR vision status MULAI_LAYU / KRITIS
 * - MODE_GAS: SEGAR AND (stock <= min_stock OR rainRisk with low buffer)
 * - NORMAL: healthy stock & freshness
 */
export function routeAgentMode(product: Product, rainRisk: boolean): AgentMode {
  if (
    product.remaining_days <= 2.0 ||
    product.status === 'MULAI_LAYU' ||
    product.status === 'KRITIS'
  ) {
    return 'MODE_REM';
  }
  if (
    product.status === 'SEGAR' &&
    (product.stock_kg <= product.min_stock_kg ||
      (rainRisk && product.stock_kg <= product.min_stock_kg * 1.35))
  ) {
    return 'MODE_GAS';
  }
  return 'NORMAL';
}

export function computeRemProposal(
  product: Product,
  requestedDiscountPct?: number,
  bundleConfig?: {
    enabled: boolean;
    partnerProduct: Product;
    customBundlePrice?: number;
    bundleName?: string;
  }
): RemProposal {
  const opCost = OPERATIONAL_COST_PER_KG;
  const floorPrice = product.hpp_per_kg + opCost + 500; // minimum +Rp500 positive margin above HPP + ops
  const rawMaxDiscount = Math.floor(((product.normal_price - floorPrice) / product.normal_price) * 100);
  const maxSafeDiscount = Math.max(5, Math.min(45, rawMaxDiscount));

  const defaultDiscount =
    product.status === 'KRITIS'
      ? Math.min(maxSafeDiscount, 25)
      : Math.min(maxSafeDiscount, 15);

  const clampedDiscount = Math.max(
    0,
    Math.min(maxSafeDiscount, requestedDiscountPct ?? defaultDiscount)
  );

  const proposedPrice = Math.max(
    floorPrice,
    Math.round((product.normal_price * (1 - clampedDiscount / 100)) / 100) * 100
  );
  const marginPerKg = proposedPrice - product.hpp_per_kg - opCost;
  const projectedRevenue = Math.round(proposedPrice * product.stock_kg);
  const lossIfIgnored = Math.round((product.hpp_per_kg + opCost) * product.stock_kg);
  const valueRescued = Math.round(proposedPrice * product.stock_kg);

  if (bundleConfig?.enabled) {
    const partner = bundleConfig.partnerProduct;
    // 0.5 kg primary + 0.5 kg partner + packaging
    const bundleCost = Math.round(
      product.hpp_per_kg * 0.5 + partner.hpp_per_kg * 0.5 + BUNDLE_PACKAGING_COST
    );
    const defaultBundlePrice = Math.max(
      bundleCost + 2500,
      Math.round(((product.normal_price * 0.5 + partner.normal_price * 0.5) * 0.82) / 500) * 500
    );
    const bundlePrice = bundleConfig.customBundlePrice ?? defaultBundlePrice;
    const bundleProfitPerPack = bundlePrice - bundleCost;
    const estimatedPacks = Math.max(1, Math.floor(product.stock_kg * 2));
    const bundleRescued = bundlePrice * estimatedPacks;

    return {
      mode: 'MODE_REM',
      product_id: product.id,
      product_name: product.name,
      batch_code: product.batch_code,
      stock_kg: product.stock_kg,
      hpp_per_kg: product.hpp_per_kg,
      operational_cost_per_kg: opCost,
      floor_price_per_kg: floorPrice,
      normal_price: product.normal_price,
      discount_pct: clampedDiscount,
      proposed_price: proposedPrice,
      max_safe_discount_pct: maxSafeDiscount,
      projected_margin_per_kg: marginPerKg,
      projected_revenue: bundleRescued,
      loss_if_ignored: lossIfIgnored,
      value_rescued: bundleRescued,
      is_bundle: true,
      bundle_name: bundleConfig.bundleName || `Paket Masak Hemat (${product.name} + ${partner.name})`,
      bundle_partner_name: partner.name,
      bundle_price: bundlePrice,
      bundle_cost: bundleCost,
      bundle_profit_per_pack: bundleProfitPerPack,
      restock_blocked: true,
    };
  }

  return {
    mode: 'MODE_REM',
    product_id: product.id,
    product_name: product.name,
    batch_code: product.batch_code,
    stock_kg: product.stock_kg,
    hpp_per_kg: product.hpp_per_kg,
    operational_cost_per_kg: opCost,
    floor_price_per_kg: floorPrice,
    normal_price: product.normal_price,
    discount_pct: clampedDiscount,
    proposed_price: proposedPrice,
    max_safe_discount_pct: maxSafeDiscount,
    projected_margin_per_kg: marginPerKg,
    projected_revenue: projectedRevenue,
    loss_if_ignored: lossIfIgnored,
    value_rescued: valueRescued,
    is_bundle: false,
    restock_blocked: true,
  };
}

export function computeGasProposal(
  product: Product,
  suppliers: Supplier[],
  rainRisk: boolean,
  weatherCondition: string,
  requestedQtyKg?: number,
  selectedSupplierId?: string
): GasProposal {
  const commodityKey = product.image_key;
  const candidates = suppliers.filter((s) => typeof s.prices_per_kg[commodityKey] === 'number');
  const pool = candidates.length > 0 ? candidates : suppliers;

  const prices = pool.map((s) => s.prices_per_kg[commodityKey] ?? product.hpp_per_kg);
  const minPrice = Math.min(...prices);
  const maxPrice = Math.max(...prices);
  const minDist = Math.min(...pool.map((s) => s.distance_km));
  const maxDist = Math.max(...pool.map((s) => s.distance_km));

  const ranked: SupplierRanked[] = pool
    .map((s) => {
      const unitPrice = s.prices_per_kg[commodityKey] ?? product.hpp_per_kg;
      const priceScore =
        maxPrice === minPrice ? 100 : ((maxPrice - unitPrice) / (maxPrice - minPrice)) * 100;
      const distScore =
        maxDist === minDist ? 100 : ((maxDist - s.distance_km) / (maxDist - minDist)) * 100;
      const capScore = Math.min(100, (s.daily_capacity_kg / 80) * 100) * 0.5 + s.reliability_score * 0.5;
      const composite = Number((priceScore * 0.45 + distScore * 0.30 + capScore * 0.25).toFixed(1));
      return {
        supplier_id: s.id,
        supplier_name: s.name,
        location: s.location,
        unit_price: unitPrice,
        distance_km: s.distance_km,
        daily_capacity_kg: s.daily_capacity_kg,
        lead_time_hours: s.lead_time_hours,
        composite_score: composite,
      };
    })
    .sort((a, b) => b.composite_score - a.composite_score);

  const chosen =
    ranked.find((r) => r.supplier_id === selectedSupplierId) || ranked[0];

  const bufferMultiplier = rainRisk ? 1.6 : 1.3;
  const targetStock = Math.ceil(product.min_stock_kg * bufferMultiplier);
  const deficit = Math.max(10, targetStock - product.stock_kg);
  const qty = Math.max(5, Math.min(chosen.daily_capacity_kg, requestedQtyKg ?? deficit));

  const totalPoCost = qty * chosen.unit_price;
  const expectedRetailRevenue = qty * product.normal_price;
  const expectedGrossProfit = expectedRetailRevenue - totalPoCost - qty * OPERATIONAL_COST_PER_KG;

  const weatherReason = rainRisk
    ? `Prakiraan cuaca ${weatherCondition} berpotensi memperlambat panen & distribusi; stok pengaman dinaikkan.`
    : `Stok ${product.stock_kg} kg berada di bawah batas aman (${product.min_stock_kg} kg) dengan kualitas SEGAR.`;

  return {
    mode: 'MODE_GAS',
    product_id: product.id,
    product_name: product.name,
    batch_code: product.batch_code,
    current_stock_kg: product.stock_kg,
    min_stock_kg: product.min_stock_kg,
    recommended_qty_kg: qty,
    selected_supplier_id: chosen.supplier_id,
    selected_supplier_name: chosen.supplier_name,
    unit_price: chosen.unit_price,
    total_po_cost: totalPoCost,
    expected_retail_revenue: expectedRetailRevenue,
    expected_gross_profit: expectedGrossProfit,
    weather_reason: weatherReason,
    ranked_suppliers: ranked,
  };
}

export function computeNormalProposal(product: Product): NormalProposal {
  return {
    mode: 'NORMAL',
    product_id: product.id,
    product_name: product.name,
    batch_code: product.batch_code,
    freshness_score: product.freshness_score,
    remaining_days: product.remaining_days,
    message: `Stok ${product.name} (${product.stock_kg} kg) dalam kondisi SEGAR dengan sisa daya simpan ${product.remaining_days} hari. Tidak diperlukan diskon darurat atau PO mendesak.`,
  };
}
