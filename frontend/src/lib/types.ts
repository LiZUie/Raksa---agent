export type FreshnessStatus = "SEGAR" | "MULAI_LAYU" | "KRITIS";
export type AgentMode = "NORMAL" | "MODE_GAS" | "MODE_REM";

export interface ProduceItem {
  id: string;
  sku: string;
  name: string;
  hpp_idr: number;
  normal_price_idr: number;
  active_price_idr: number;
  stock_kg: number;
  min_stock_kg: number;
  base_shelf_life_days: number;
  elapsed_hours: number;
  vision_score: number;
  restock_blocked: boolean;
}

export interface FreshnessAssessment {
  effective_freshness_score: number;
  remaining_days: number;
  decay_multiplier: number;
  status: FreshnessStatus;
}

export interface FreshRescuePlan {
  break_even_price_idr: number;
  recommended_price_idr: number;
  discount_pct: number;
  max_safe_discount_pct: number;
  estimated_net_profit_idr: number;
  recovered_cash_idr: number;
  loss_avoided_idr: number;
  within_safe_margin: boolean;
}

export interface SupplierRecommendation {
  supplier_id: string;
  supplier_name: string;
  city: string;
  distance_km: number;
  unit_price_idr: number;
  order_qty_kg: number;
  total_po_idr: number;
  score: number;
}

export interface EvaluateResponse {
  sku: string;
  mode: AgentMode;
  freshness: FreshnessAssessment;
  rescue_plan: FreshRescuePlan | null;
  supplier_recommendations: SupplierRecommendation[];
}

export interface BundleEvaluation {
  total_hpp_idr: number;
  break_even_bundle_idr: number;
  bundle_price_idr: number;
  net_profit_idr: number;
  margin_pct: number;
  is_profitable: boolean;
}
