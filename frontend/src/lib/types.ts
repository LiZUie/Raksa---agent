export type FreshnessStatus = 'SEGAR' | 'MULAI_LAYU' | 'KRITIS';
export type AgentMode = 'MODE_REM' | 'MODE_GAS' | 'NORMAL';
export type AgentState =
  | 'IDLE'
  | 'SCANNED'
  | 'ANALYZED'
  | 'PENDING_APPROVAL'
  | 'EXECUTED'
  | 'REJECTED';

export interface Product {
  id: string;
  sku: string;
  name: string;
  category: 'Sayuran Daun' | 'Buah & Sayur Buah' | 'Umbi & Akar' | 'Paket Hemat';
  hpp_per_kg: number;
  normal_price: number;
  active_price: number;
  stock_kg: number;
  min_stock_kg: number;
  base_shelf_life_days: number;
  remaining_days: number;
  freshness_score: number;
  status: FreshnessStatus;
  promo_active: boolean;
  promo_label: string | null;
  bundle_items?: string[];
  restock_blocked: boolean;
  po_issued: boolean;
  batch_code: string;
  entry_date: string;
  bay: string;
  image_key: 'tomat' | 'bayam' | 'wortel' | 'paprika' | 'selada' | 'paket';
}

export interface Supplier {
  id: string;
  name: string;
  location: string;
  distance_km: number;
  daily_capacity_kg: number;
  lead_time_hours: number;
  reliability_score: number;
  prices_per_kg: Record<string, number>;
}

export interface IotReading {
  id: string;
  bay: string;
  temperature_c: number;
  humidity_pct: number;
  weather_condition: string;
  weather_rain_mm: number;
  decay_multiplier: number;
  recorded_at: string;
}

export interface BoundingBox {
  label: string;
  x: number; // normalized 0..1
  y: number;
  w: number;
  h: number;
  freshness_score: number;
  status: FreshnessStatus;
  reason: string;
}

export interface VisionScanResult {
  id: string;
  sample_key: string;
  product_id: string;
  product_name: string;
  overall_score: number;
  status: FreshnessStatus;
  summary: string;
  boxes: BoundingBox[];
  source: 'gemini_vision' | 'deterministic_sample' | 'pixel_heuristic';
  scanned_at: string;
}

export interface RemProposal {
  mode: 'MODE_REM';
  product_id: string;
  product_name: string;
  batch_code: string;
  stock_kg: number;
  hpp_per_kg: number;
  operational_cost_per_kg: number;
  floor_price_per_kg: number;
  normal_price: number;
  discount_pct: number;
  proposed_price: number;
  max_safe_discount_pct: number;
  projected_margin_per_kg: number;
  projected_revenue: number;
  loss_if_ignored: number;
  value_rescued: number;
  is_bundle: boolean;
  bundle_name?: string;
  bundle_partner_name?: string;
  bundle_price?: number;
  bundle_cost?: number;
  bundle_profit_per_pack?: number;
  restock_blocked: boolean;
}

export interface SupplierRanked {
  supplier_id: string;
  supplier_name: string;
  location: string;
  unit_price: number;
  distance_km: number;
  daily_capacity_kg: number;
  lead_time_hours: number;
  composite_score: number;
}

export interface GasProposal {
  mode: 'MODE_GAS';
  product_id: string;
  product_name: string;
  batch_code: string;
  current_stock_kg: number;
  min_stock_kg: number;
  recommended_qty_kg: number;
  selected_supplier_id: string;
  selected_supplier_name: string;
  unit_price: number;
  total_po_cost: number;
  expected_retail_revenue: number;
  expected_gross_profit: number;
  weather_reason: string;
  ranked_suppliers: SupplierRanked[];
}

export interface NormalProposal {
  mode: 'NORMAL';
  product_id: string;
  product_name: string;
  batch_code: string;
  message: string;
  freshness_score: number;
  remaining_days: number;
}

export type ProposedPayload = RemProposal | GasProposal | NormalProposal;

export interface DiscussionMessage {
  id: string;
  role: 'operator' | 'agent';
  text: string;
  quant_note?: string;
  timestamp: string;
}

export interface TraceStep {
  id: string;
  node: string;
  title: string;
  detail: string;
  status: 'done' | 'active' | 'paused';
  timestamp: string;
}

export interface AgentRun {
  id: string;
  product_id: string;
  mode: AgentMode;
  state: AgentState;
  trace: TraceStep[];
  proposed_payload: ProposedPayload;
  discussions: DiscussionMessage[];
  pdf_doc_id: string | null;
  telegram_log: string | null;
  created_at: string;
  updated_at: string;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  event_type:
    | 'IMPORT'
    | 'VISION_SCAN'
    | 'IOT_TELEMETRY'
    | 'AGENT_RUN'
    | 'HITL_DISCUSS'
    | 'HITL_APPROVE'
    | 'HITL_REJECT'
    | 'TELEGRAM_WEBHOOK'
    | 'CHECKOUT';
  actor: string;
  mode?: AgentMode;
  summary: string;
  details: string;
  pdf_doc_id?: string;
  telegram_status?: string;
}

export interface WeatherSnapshot {
  location_id?: string;
  city: string;
  province?: string;
  temperature_c: number;
  humidity_pct?: number;
  precipitation_mm: number;
  condition: string;
  rain_risk: boolean;
  source: 'open-meteo' | 'fallback';
  fetched_at: string;
}

export interface CartItem {
  product: Product;
  qty: number;
}
