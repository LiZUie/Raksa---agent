import {
  calculateDecayMultiplier,
  formatIdr,
} from '@/lib/quant-engine';
import type {
  AgentMode,
  AgentRun,
  AgentState,
  AuditLogEntry,
  DiscussionMessage,
  FreshnessStatus,
  GasProposal,
  IotReading,
  NormalProposal,
  Product,
  ProposedPayload,
  RemProposal,
  Supplier,
  SupplierRanked,
  TraceStep,
  WeatherSnapshot,
} from '@/lib/types';

export interface BackendProductRaw {
  id: string;
  sku: string;
  name: string;
  category: string;
  unit: string;
  units_per_kg: number;
  hpp_idr: number;
  normal_price_idr: number;
  active_price_idr: number;
  promo_label: string | null;
  is_bundle: boolean;
  restock_blocked: boolean;
  min_stock_kg: number;
  base_shelf_life_days: number;
  batch_id: string | null;
  batch_code: string | null;
  stock_units: number;
  stock_kg: number;
  vision_score: number;
  freshness_status: FreshnessStatus;
  received_at?: string;
  elapsed_hours?: number;
}

export interface BackendAuditRaw {
  id: number | string;
  run_id: string | null;
  event_type: string;
  actor: string;
  summary: string;
  artifact_pdf_url: string | null;
  telegram_status: string | null;
  metadata?: Record<string, unknown>;
  created_at: string;
}

export interface BackendTelemetryRaw {
  id?: number | string;
  zone_name: string;
  temperature_c: number;
  humidity_pct: number;
  source: string;
  recorded_at: string;
}

export interface BackendAgentRunRaw {
  id: string;
  batch_id: string;
  mode: AgentMode;
  state: string;
  trace_steps: Array<{ step: string; detail: string }>;
  proposed_payload: Record<string, unknown>;
  discussion_history?: Array<Record<string, unknown>>;
  final_payload?: Record<string, unknown> | null;
  created_at: string;
  updated_at: string;
}

export interface RunOverrideDraft {
  discount_pct?: number;
  enable_bundle?: boolean;
  bundle_name?: string;
  bundle_price_idr?: number;
  bundle_partner_sku?: string;
  bundle_partner_name?: string;
  bundle_partner_hpp_idr?: number;
  reorder_qty_kg?: number;
  supplier_id?: string;
}

interface BridgeState {
  runs: Record<string, AgentRun>;
  overrides: Record<string, RunOverrideDraft>;
  docs: Record<string, string>;
  forceRain?: boolean;
}

const g = globalThis as unknown as { __raksaBridgeState?: BridgeState };

export function getBridgeState(): BridgeState {
  if (!g.__raksaBridgeState) {
    g.__raksaBridgeState = { runs: {}, overrides: {}, docs: {}, forceRain: false };
  }
  return g.__raksaBridgeState;
}

export function getBackendBaseUrl(): string | null {
  const raw =
    process.env.BACKEND_API_URL ||
    process.env.NEXT_PUBLIC_BACKEND_URL ||
    process.env.NEXT_PUBLIC_API_BASE_URL ||
    '';
  const clean = raw.trim().replace(/\/+$/, '');
  return clean.length > 0 ? clean : null;
}

export async function backendFetch<T>(
  path: string,
  init?: RequestInit
): Promise<T> {
  const base = getBackendBaseUrl();
  if (!base) {
    throw new Error('BACKEND_URL belum dikonfigurasi');
  }
  const res = await fetch(`${base}${path}`, {
    ...init,
    cache: 'no-store',
  });
  if (!res.ok) {
    const errBody = await res.json().catch(() => ({}));
    const detail =
      (errBody as { detail?: string; error?: string }).detail ||
      (errBody as { error?: string }).error ||
      `Backend HTTP ${res.status}`;
    throw new Error(detail);
  }
  return (await res.json()) as T;
}

function inferImageKey(raw: BackendProductRaw): Product['image_key'] {
  if (raw.is_bundle || raw.category.toLowerCase().includes('paket')) return 'paket';
  const n = raw.name.toLowerCase();
  if (n.includes('tomat')) return 'tomat';
  if (n.includes('bayam')) return 'bayam';
  if (n.includes('wortel')) return 'wortel';
  if (n.includes('cabai') || n.includes('paprika')) return 'paprika';
  return 'selada';
}

function inferCategory(raw: BackendProductRaw): Product['category'] {
  if (raw.is_bundle || raw.category.toLowerCase().includes('paket')) return 'Paket Hemat';
  const c = raw.category.toLowerCase();
  if (c.includes('daun')) return 'Sayuran Daun';
  if (c.includes('umbi')) return 'Umbi & Akar';
  return 'Buah & Sayur Buah';
}

function inferBay(raw: BackendProductRaw): string {
  const c = raw.category.toLowerCase();
  if (c.includes('paket')) return 'Display Promo';
  if (c.includes('daun')) return 'Chiller A1';
  if (c.includes('umbi')) return 'Chiller B1';
  return 'Chiller B2';
}

export function mapBackendProduct(
  raw: BackendProductRaw,
  poIssuedIds?: Set<string>
): Product {
  const elapsedDays = Number(raw.elapsed_hours || 0) / 24;
  const remainingByScore = (raw.base_shelf_life_days * Math.max(10, raw.vision_score)) / 100;
  const remainingDays = Number(
    Math.max(0.2, Math.min(raw.base_shelf_life_days - elapsedDays * 0.4, remainingByScore)).toFixed(1)
  );
  const promoActive = Boolean(raw.promo_label) || raw.active_price_idr < raw.normal_price_idr;

  return {
    id: raw.id,
    sku: raw.sku,
    name: raw.name,
    category: inferCategory(raw),
    hpp_per_kg: Number(raw.hpp_idr),
    normal_price: Number(raw.normal_price_idr),
    active_price: Number(raw.active_price_idr),
    stock_kg: Number(raw.stock_kg),
    min_stock_kg: Number(raw.min_stock_kg),
    base_shelf_life_days: Number(raw.base_shelf_life_days),
    remaining_days: remainingDays,
    freshness_score: Number(raw.vision_score),
    status: raw.freshness_status,
    promo_active: promoActive,
    promo_label: raw.promo_label,
    restock_blocked: Boolean(raw.restock_blocked),
    po_issued: poIssuedIds ? poIssuedIds.has(raw.id) : false,
    batch_code: raw.batch_code || raw.sku,
    entry_date: (raw.received_at || new Date().toISOString()).slice(0, 10),
    bay: inferBay(raw),
    image_key: inferImageKey(raw),
  };
}

export function mapBackendTelemetry(
  rows: BackendTelemetryRaw[],
  weather: WeatherSnapshot
): IotReading[] {
  return rows.map((r, idx) => ({
    id: String(r.id ?? `iot-${idx}`),
    bay: r.zone_name || 'Chiller B2',
    temperature_c: Number(r.temperature_c),
    humidity_pct: Math.round(Number(r.humidity_pct)),
    weather_condition: weather.condition,
    weather_rain_mm: weather.precipitation_mm,
    decay_multiplier: calculateDecayMultiplier(Number(r.temperature_c), Number(r.humidity_pct)),
    recorded_at: r.recorded_at || new Date().toISOString(),
  }));
}

export function registerPdfUrl(pdfUrl: string | null | undefined, runId?: string | null): string | undefined {
  if (!pdfUrl) return undefined;
  const base = getBackendBaseUrl();
  const absoluteUrl = pdfUrl.startsWith('http')
    ? pdfUrl
    : base
      ? `${base}${pdfUrl.startsWith('/') ? '' : '/'}${pdfUrl}`
      : pdfUrl;
  const filePart = pdfUrl.split('/').pop()?.replace(/\.pdf$/i, '') || '';
  const docId = filePart || (runId ? `DOC-${runId}` : `DOC-${Date.now()}`);
  getBridgeState().docs[docId] = absoluteUrl;
  return docId;
}

function mapEventType(ev: string): AuditLogEntry['event_type'] {
  if (ev.includes('IMPORT') || ev === 'DEMO_RESET') return 'IMPORT';
  if (ev.includes('VISION')) return 'VISION_SCAN';
  if (ev.includes('IOT')) return 'IOT_TELEMETRY';
  if (ev.includes('CHECKOUT') || ev.includes('ADJUST')) return 'CHECKOUT';
  if (ev.includes('REJECT')) return 'HITL_REJECT';
  if (ev.includes('EXECUTED') || ev.includes('SCHEDULED')) return 'HITL_APPROVE';
  if (ev.includes('ALERT')) return 'TELEGRAM_WEBHOOK';
  return 'AGENT_RUN';
}

export function mapBackendAuditLog(raw: BackendAuditRaw): AuditLogEntry {
  const docId = registerPdfUrl(raw.artifact_pdf_url, raw.run_id);
  const meta = raw.metadata || {};
  const modeVal = typeof meta.mode === 'string' ? (meta.mode as AgentMode) : undefined;
  const detailParts = [
    raw.telegram_status ? `Telegram: ${raw.telegram_status}` : null,
    raw.run_id ? `Run: ${raw.run_id}` : null,
  ].filter(Boolean);

  return {
    id: String(raw.id),
    timestamp: raw.created_at || new Date().toISOString(),
    event_type: mapEventType(raw.event_type),
    actor: raw.actor,
    mode: modeVal,
    summary: raw.summary,
    details: detailParts.length > 0 ? detailParts.join(' · ') : raw.event_type,
    pdf_doc_id: docId,
    telegram_status: raw.telegram_status || undefined,
  };
}

export function mapBackendWeather(raw: {
  source?: string;
  temperature_c?: number;
  rain_mm?: number;
}): WeatherSnapshot {
  const rain = Number(raw.rain_mm ?? 0);
  const rainRisk = rain >= 1.5;
  return {
    location_id: 'bogor-jawa-barat',
    city: 'Bogor, Jawa Barat',
    province: 'Jawa Barat',
    temperature_c: Number((raw.temperature_c ?? 28.0).toFixed(1)),
    precipitation_mm: Number(rain.toFixed(1)),
    condition: rainRisk ? 'Hujan' : 'Cerah Berawan',
    rain_risk: rainRisk,
    source: raw.source === 'open-meteo' ? 'open-meteo' : 'fallback',
    fetched_at: new Date().toISOString(),
  };
}

export function buildFrontendAgentRun(
  rawRun: BackendAgentRunRaw,
  product: Product,
  extra?: {
    override?: RunOverrideDraft;
    discussionMessages?: DiscussionMessage[];
    pdfUrl?: string | null;
    telegramStatus?: string | null;
    rescuePlanOverride?: {
      discount_pct: number;
      recommended_price_idr: number;
      break_even_price_idr: number;
      max_safe_discount_pct: number;
      estimated_net_profit_idr?: number;
      recovered_cash_idr: number;
      loss_avoided_idr?: number;
    };
    bundlePreview?: {
      bundle_name: string;
      partner_name: string;
      bundle_price: number;
      bundle_cost: number;
      bundle_profit_per_pack: number;
    };
    supplierRecsOverride?: Array<{
      supplier_id: string;
      supplier_name: string;
      city: string;
      distance_km: number;
      unit_price_idr: number;
      daily_capacity_kg?: number;
      reliability_score?: number;
      score?: number;
      order_qty_kg: number;
      total_po_idr: number;
    }>;
  }
): AgentRun {
  const proposedRaw = rawRun.proposed_payload || {};
  const finalRaw = rawRun.final_payload || {};
  const ov = extra?.override || {};
  const batchCtx = (proposedRaw.batch || {}) as Record<string, unknown>;
  const weatherRaw = (proposedRaw.weather || {}) as Record<string, unknown>;
  const freshnessRaw = (proposedRaw.freshness || {}) as Record<string, unknown>;
  const mode = rawRun.mode;
  const nowIso = rawRun.updated_at || new Date().toISOString();

  let proposedPayload: ProposedPayload;

  if (mode === 'MODE_REM') {
    const plan =
      extra?.rescuePlanOverride ||
      (finalRaw.rescue_plan as Record<string, unknown> | undefined) ||
      (proposedRaw.rescue_plan as Record<string, unknown> | undefined) ||
      {};
    const hpp = Number(batchCtx.hpp_idr ?? product.hpp_per_kg);
    const normal = Number(batchCtx.normal_price_idr ?? product.normal_price);
    const stockKg = Number(batchCtx.stock_kg ?? product.stock_kg);
    const opCost = Math.round(hpp * 0.1);
    const floor = Number(plan.break_even_price_idr ?? hpp + opCost);
    const discountPct = Number(plan.discount_pct ?? ov.discount_pct ?? 25);
    const proposedPrice = Number(
      plan.recommended_price_idr ?? Math.round((normal * (1 - discountPct / 100)) / 100) * 100
    );
    const maxSafe = Number(
      plan.max_safe_discount_pct ?? Math.max(0, Number((((normal - floor) / normal) * 100).toFixed(1)))
    );

    const rem: RemProposal = {
      mode: 'MODE_REM',
      product_id: product.id,
      product_name: product.name,
      batch_code: product.batch_code,
      stock_kg: stockKg,
      hpp_per_kg: hpp,
      operational_cost_per_kg: opCost,
      floor_price_per_kg: floor,
      normal_price: normal,
      discount_pct: discountPct,
      proposed_price: proposedPrice,
      max_safe_discount_pct: maxSafe,
      projected_margin_per_kg: proposedPrice - floor,
      projected_revenue: Number(plan.recovered_cash_idr ?? Math.round(proposedPrice * stockKg)),
      loss_if_ignored: Math.round(hpp * stockKg),
      value_rescued: Number(plan.loss_avoided_idr ?? plan.recovered_cash_idr ?? Math.round(proposedPrice * stockKg)),
      is_bundle: Boolean(extra?.bundlePreview || ov.enable_bundle),
      bundle_name: extra?.bundlePreview?.bundle_name ?? ov.bundle_name,
      bundle_partner_name: extra?.bundlePreview?.partner_name ?? ov.bundle_partner_name,
      bundle_price: extra?.bundlePreview?.bundle_price ?? ov.bundle_price_idr,
      bundle_cost: extra?.bundlePreview?.bundle_cost,
      bundle_profit_per_pack: extra?.bundlePreview?.bundle_profit_per_pack,
      restock_blocked: true,
    };
    proposedPayload = rem;
  } else if (mode === 'MODE_GAS') {
    const rawRecs = (
      extra?.supplierRecsOverride ||
      (proposedRaw.supplier_recommendations as Array<Record<string, unknown>> | undefined) ||
      []
    );
    const ranked: SupplierRanked[] = rawRecs.map((r) => ({
      supplier_id: String(r.supplier_id),
      supplier_name: String(r.supplier_name),
      location: String(r.city ?? 'Jawa Barat'),
      unit_price: Number(r.unit_price_idr ?? 7000),
      distance_km: Number(r.distance_km ?? 25),
      daily_capacity_kg: Number(r.daily_capacity_kg ?? 100),
      lead_time_hours: Math.max(2, Math.round(Number(r.distance_km ?? 25) / 15)),
      composite_score: Number(((Number(r.score ?? 0.9)) * (Number(r.score ?? 0) <= 1 ? 100 : 1)).toFixed(1)),
    }));
    const selectedId = ov.supplier_id || ranked[0]?.supplier_id || 'sup-puncak';
    const selected = ranked.find((r) => r.supplier_id === selectedId) || ranked[0];
    const qtyKg = Number(ov.reorder_qty_kg ?? rawRecs[0]?.order_qty_kg ?? 30);
    const unitPrice = selected?.unit_price ?? 7000;
    const totalPo = Math.round(qtyKg * unitPrice);
    const expectedRev = Math.round(qtyKg * product.normal_price);
    const rainMm = Number(weatherRaw.rain_mm ?? 0);

    const gas: GasProposal = {
      mode: 'MODE_GAS',
      product_id: product.id,
      product_name: product.name,
      batch_code: product.batch_code,
      current_stock_kg: product.stock_kg,
      min_stock_kg: product.min_stock_kg,
      recommended_qty_kg: qtyKg,
      selected_supplier_id: selected?.supplier_id || selectedId,
      selected_supplier_name: selected?.supplier_name || 'Pemasok Lokal Terdekat',
      unit_price: unitPrice,
      total_po_cost: totalPo,
      expected_retail_revenue: expectedRev,
      expected_gross_profit: expectedRev - totalPo,
      weather_reason:
        rainMm >= 1.5
          ? `Cuaca hujan (${rainMm} mm): jarak & keandalan pemasok diprioritaskan.`
          : 'Cuaca kondusif: rute pengadaan reguler memprioritaskan harga terbaik & keandalan.',
      ranked_suppliers: ranked,
    };
    proposedPayload = gas;
  } else {
    const normal: NormalProposal = {
      mode: 'NORMAL',
      product_id: product.id,
      product_name: product.name,
      batch_code: product.batch_code,
      message: `${product.name} dalam kondisi segar (${freshnessRaw.effective_freshness_score ?? product.freshness_score}%) dan stok aman (${product.stock_kg} kg).`,
      freshness_score: Number(freshnessRaw.effective_freshness_score ?? product.freshness_score),
      remaining_days: Number(freshnessRaw.remaining_days ?? product.remaining_days),
    };
    proposedPayload = normal;
  }

  const trace: TraceStep[] = (rawRun.trace_steps || []).map((t, i) => ({
    id: `step-${rawRun.id}-${i}`,
    node: t.step,
    title: `${i + 1}. ${t.step.replace(/_/g, ' ').toUpperCase()}`,
    detail: t.detail,
    status: i === (rawRun.trace_steps?.length || 1) - 1 && rawRun.state === 'PENDING_APPROVAL' ? 'paused' : 'done',
    timestamp: nowIso,
  }));

  const defaultInitMsg: DiscussionMessage = {
    id: `msg-init-${rawRun.id}`,
    role: 'agent',
    text:
      proposedPayload.mode === 'MODE_REM'
        ? `Mode REM aktif untuk ${product.name} (${product.batch_code}). Rekomendasi diskon ${proposedPayload.discount_pct}% menjadi ${formatIdr(proposedPayload.proposed_price)}/kg (margin +${formatIdr(proposedPayload.projected_margin_per_kg)}/kg di atas batas aman modal).`
        : proposedPayload.mode === 'MODE_GAS'
          ? `Mode GAS aktif untuk ${product.name}. Pemasok terbaik: ${proposedPayload.selected_supplier_name} (${formatIdr(proposedPayload.unit_price)}/kg). Draf PO ${proposedPayload.recommended_qty_kg} kg siap ditinjau.`
          : proposedPayload.message,
    timestamp: nowIso,
  };

  const uiState: AgentState =
    rawRun.state === 'NORMAL'
      ? 'ANALYZED'
      : rawRun.state === 'SCHEDULED'
        ? 'PENDING_APPROVAL'
        : (rawRun.state as AgentState);

  const resolvedPdfUrl = extra?.pdfUrl || (finalRaw.pdf_url as string | undefined) || null;
  const pdfDocId = registerPdfUrl(resolvedPdfUrl, rawRun.id) || null;
  const tgStatus = extra?.telegramStatus || ((finalRaw.telegram as Record<string, unknown> | undefined)?.status as string | undefined);

  return {
    id: rawRun.id,
    product_id: product.id,
    mode,
    state: uiState,
    trace,
    proposed_payload: proposedPayload,
    discussions: extra?.discussionMessages && extra.discussionMessages.length > 0 ? extra.discussionMessages : [defaultInitMsg],
    pdf_doc_id: pdfDocId,
    telegram_log: tgStatus ? `Telegram Bot API: ${tgStatus}` : null,
    created_at: rawRun.created_at || nowIso,
    updated_at: nowIso,
  };
}

export async function fetchBackendStoreSnapshot() {
  const [invData, auditData, alertsData, weatherRaw] = await Promise.all([
    backendFetch<{
      products: BackendProductRaw[];
      latest_telemetry?: BackendTelemetryRaw;
      telemetry_history?: BackendTelemetryRaw[];
    }>('/api/inventory/demo'),
    backendFetch<{ logs: BackendAuditRaw[] }>('/api/audit-logs'),
    backendFetch<{ pending_runs: BackendAgentRunRaw[] }>('/api/alerts'),
    backendFetch<{ source?: string; temperature_c?: number; rain_mm?: number }>('/api/weather/current'),
  ]);

  const weather = mapBackendWeather(weatherRaw);
  const products = (invData.products || []).map((p) => mapBackendProduct(p));
  const telemetry = mapBackendTelemetry(invData.telemetry_history || [], weather);
  const auditLogs = (auditData.logs || []).map(mapBackendAuditLog);

  const bridge = getBridgeState();
  const pendingRaw = alertsData.pending_runs || [];
  let latestRun: AgentRun | null = null;
  if (pendingRaw.length > 0) {
    const first = pendingRaw[0];
    const prod =
      products.find((p) => invData.products.find((raw) => raw.id === p.id && raw.batch_id === first.batch_id)) ||
      products[0];
    if (prod) {
      latestRun =
        bridge.runs[first.id] ||
        buildFrontendAgentRun(first, prod, { override: bridge.overrides[first.id] });
      bridge.runs[first.id] = latestRun;
    }
  }

  return {
    products,
    rawProducts: invData.products || [],
    suppliers: [] as Supplier[],
    telemetry,
    weather,
    auditLogs,
    latestRun,
  };
}
