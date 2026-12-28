import {
  DEFAULT_LOCATION_ID,
  describeWmoWeatherCode,
  findIndonesiaLocation,
  formatLocationLabel,
} from './indonesia-locations';
import type {
  AgentRun,
  AuditLogEntry,
  IotReading,
  Product,
  Supplier,
  VisionScanResult,
  WeatherSnapshot,
} from './types';

export interface StoredDocument {
  id: string;
  filename: string;
  title: string;
  kind: 'PO_PEMASOK' | 'PENYELAMATAN_PANGAN';
  created_at: string;
  payload: Record<string, string | number>;
}

export interface RaksaDatabase {
  products: Product[];
  suppliers: Supplier[];
  iot_telemetry: IotReading[];
  vision_scans: VisionScanResult[];
  agent_runs: AgentRun[];
  audit_logs: AuditLogEntry[];
  documents: Record<string, StoredDocument>;
  idempotency_keys: Record<string, { run_id: string; decision: string; at: string }>;
  weather: WeatherSnapshot;
}

export function createDemoProducts(): Product[] {
  return [
    {
      id: 'prod-tomat',
      sku: 'SKU-TMT-204',
      name: 'Tomat Merah Tangkai',
      category: 'Buah & Sayur Buah',
      hpp_per_kg: 11000,
      normal_price: 18000,
      active_price: 18000,
      stock_kg: 28,
      min_stock_kg: 15,
      base_shelf_life_days: 5.0,
      remaining_days: 4.2,
      freshness_score: 91,
      status: 'SEGAR',
      promo_active: false,
      promo_label: null,
      restock_blocked: false,
      po_issued: false,
      batch_code: 'LOT-204',
      entry_date: '2026-12-25',
      bay: 'Chiller B2',
      image_key: 'tomat',
    },
    {
      id: 'prod-bayam',
      sku: 'SKU-BYM-198',
      name: 'Bayam Hijau Organik',
      category: 'Sayuran Daun',
      hpp_per_kg: 9500,
      normal_price: 16000,
      active_price: 16000,
      stock_kg: 8,
      min_stock_kg: 14,
      base_shelf_life_days: 3.0,
      remaining_days: 2.6,
      freshness_score: 88,
      status: 'SEGAR',
      promo_active: false,
      promo_label: null,
      restock_blocked: false,
      po_issued: false,
      batch_code: 'LOT-198',
      entry_date: '2026-12-26',
      bay: 'Chiller A1',
      image_key: 'bayam',
    },
    {
      id: 'prod-wortel',
      sku: 'SKU-WTL-211',
      name: 'Wortel Brastagi Manis',
      category: 'Umbi & Akar',
      hpp_per_kg: 10000,
      normal_price: 16500,
      active_price: 16500,
      stock_kg: 34,
      min_stock_kg: 15,
      base_shelf_life_days: 8.0,
      remaining_days: 7.1,
      freshness_score: 95,
      status: 'SEGAR',
      promo_active: false,
      promo_label: null,
      restock_blocked: false,
      po_issued: false,
      batch_code: 'LOT-211',
      entry_date: '2026-12-25',
      bay: 'Chiller B1',
      image_key: 'wortel',
    },
    {
      id: 'prod-selada',
      sku: 'SKU-SLD-192',
      name: 'Selada Keriting Hidroponik',
      category: 'Sayuran Daun',
      hpp_per_kg: 14000,
      normal_price: 24000,
      active_price: 24000,
      stock_kg: 19,
      min_stock_kg: 10,
      base_shelf_life_days: 3.5,
      remaining_days: 1.6,
      freshness_score: 62,
      status: 'MULAI_LAYU',
      promo_active: false,
      promo_label: null,
      restock_blocked: false,
      po_issued: false,
      batch_code: 'LOT-192',
      entry_date: '2026-12-24',
      bay: 'Chiller A1',
      image_key: 'selada',
    },
    {
      id: 'prod-paprika',
      sku: 'SKU-PPK-209',
      name: 'Paprika Merah & Kuning',
      category: 'Buah & Sayur Buah',
      hpp_per_kg: 26000,
      normal_price: 42000,
      active_price: 42000,
      stock_kg: 16,
      min_stock_kg: 10,
      base_shelf_life_days: 6.0,
      remaining_days: 4.8,
      freshness_score: 89,
      status: 'SEGAR',
      promo_active: false,
      promo_label: null,
      restock_blocked: false,
      po_issued: false,
      batch_code: 'LOT-209',
      entry_date: '2026-12-25',
      bay: 'Chiller B2',
      image_key: 'paprika',
    },
  ];
}

export function createDemoSuppliers(): Supplier[] {
  return [
    {
      id: 'sup-lembang',
      name: 'Koperasi Tani Lembang Segar',
      location: 'Cisarua, Bogor',
      distance_km: 14,
      daily_capacity_kg: 80,
      lead_time_hours: 3,
      reliability_score: 96,
      prices_per_kg: {
        tomat: 10800,
        bayam: 9200,
        wortel: 9800,
        selada: 13500,
        paprika: 25500,
      },
    },
    {
      id: 'sup-cipanas',
      name: 'Kebun Hortikultura Cipanas',
      location: 'Cipanas, Cianjur',
      distance_km: 32,
      daily_capacity_kg: 120,
      lead_time_hours: 5,
      reliability_score: 92,
      prices_per_kg: {
        tomat: 10200,
        bayam: 8900,
        wortel: 9400,
        selada: 13000,
        paprika: 24500,
      },
    },
    {
      id: 'sup-dramaga',
      name: 'Sentra Sayur Dramaga Mandiri',
      location: 'Dramaga, IPB Bogor',
      distance_km: 6,
      daily_capacity_kg: 45,
      lead_time_hours: 1.5,
      reliability_score: 94,
      prices_per_kg: {
        tomat: 11200,
        bayam: 9500,
        wortel: 10200,
        selada: 14200,
        paprika: 26800,
      },
    },
  ];
}

function createInitialTelemetry(): IotReading[] {
  const now = Date.now();
  return [
    {
      id: 'iot-1',
      bay: 'Chiller B2',
      temperature_c: 4.2,
      humidity_pct: 89,
      weather_condition: 'Cerah Berawan',
      weather_rain_mm: 0.0,
      decay_multiplier: 1.0,
      recorded_at: new Date(now - 5 * 3600_000).toISOString(),
    },
    {
      id: 'iot-2',
      bay: 'Chiller B2',
      temperature_c: 4.8,
      humidity_pct: 88,
      weather_condition: 'Berawan',
      weather_rain_mm: 0.2,
      decay_multiplier: 1.0,
      recorded_at: new Date(now - 4 * 3600_000).toISOString(),
    },
    {
      id: 'iot-3',
      bay: 'Chiller B2',
      temperature_c: 5.5,
      humidity_pct: 86,
      weather_condition: 'Berawan',
      weather_rain_mm: 0.4,
      decay_multiplier: 1.0,
      recorded_at: new Date(now - 3 * 3600_000).toISOString(),
    },
    {
      id: 'iot-4',
      bay: 'Chiller B2',
      temperature_c: 6.1,
      humidity_pct: 85,
      weather_condition: 'Gerimis Ringan',
      weather_rain_mm: 1.4,
      decay_multiplier: 1.0,
      recorded_at: new Date(now - 2 * 3600_000).toISOString(),
    },
    {
      id: 'iot-5',
      bay: 'Chiller B2',
      temperature_c: 5.2,
      humidity_pct: 88,
      weather_condition: 'Cerah Berawan',
      weather_rain_mm: 0.0,
      decay_multiplier: 1.0,
      recorded_at: new Date(now - 3600_000).toISOString(),
    },
  ];
}

function createInitialDb(): RaksaDatabase {
  const now = new Date().toISOString();
  return {
    products: createDemoProducts(),
    suppliers: createDemoSuppliers(),
    iot_telemetry: createInitialTelemetry(),
    vision_scans: [],
    agent_runs: [],
    audit_logs: [
      {
        id: 'aud-init',
        timestamp: now,
        event_type: 'IMPORT',
        actor: 'Sistem Pilot',
        summary: 'Dataset pilot Toko Tani Mandiri dimuat otomatis',
        details: '5 komoditas segar, 3 pemasok lokal Bogor-Cianjur, dan 5 riwayat telemetri IoT siap diuji tanpa login.',
      },
    ],
    documents: {},
    idempotency_keys: {},
    weather: {
      location_id: DEFAULT_LOCATION_ID,
      city: 'Bogor, Jawa Barat',
      province: 'Jawa Barat',
      temperature_c: 28.4,
      humidity_pct: 78,
      precipitation_mm: 0.4,
      condition: 'Berawan Cerah',
      rain_risk: false,
      source: 'fallback',
      fetched_at: now,
    },
  };
}

declare global {
  // eslint-disable-next-line no-var
  var __RAKSA_DB__: RaksaDatabase | undefined;
}

export function getDb(): RaksaDatabase {
  if (!globalThis.__RAKSA_DB__) {
    globalThis.__RAKSA_DB__ = createInitialDb();
  }
  return globalThis.__RAKSA_DB__;
}

export function resetDb(): RaksaDatabase {
  globalThis.__RAKSA_DB__ = createInitialDb();
  return globalThis.__RAKSA_DB__;
}

export function appendAudit(entry: Omit<AuditLogEntry, 'id' | 'timestamp'>): AuditLogEntry {
  const db = getDb();
  const full: AuditLogEntry = {
    id: `aud-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    timestamp: new Date().toISOString(),
    ...entry,
  };
  db.audit_logs.unshift(full);
  return full;
}

export async function refreshLiveWeather(
  forceRain = false,
  locationId?: string
): Promise<WeatherSnapshot> {
  const db = getDb();
  const targetId = locationId || db.weather.location_id || DEFAULT_LOCATION_ID;
  const loc = findIndonesiaLocation(targetId);
  const fullCity = formatLocationLabel(loc);

  if (forceRain) {
    db.weather = {
      location_id: loc.id,
      city: fullCity,
      province: loc.province,
      temperature_c: 24.1,
      humidity_pct: 94,
      precipitation_mm: 8.6,
      condition: 'Hujan Lebat (Simulasi)',
      rain_risk: true,
      source: 'fallback',
      fetched_at: new Date().toISOString(),
    };
    return db.weather;
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${loc.lat}&longitude=${loc.lon}&current=temperature_2m,relative_humidity_2m,precipitation,rain,weather_code&timezone=auto`;
    const res = await fetch(url, { signal: controller.signal, cache: 'no-store' });
    clearTimeout(timer);
    if (res.ok) {
      const data = (await res.json()) as {
        current?: {
          temperature_2m?: number;
          relative_humidity_2m?: number;
          precipitation?: number;
          rain?: number;
          weather_code?: number;
        };
      };
      const temp = Number((data.current?.temperature_2m ?? 28.0).toFixed(1));
      const rh = Math.round(Number(data.current?.relative_humidity_2m ?? 76));
      const rain = Number((data.current?.precipitation ?? data.current?.rain ?? 0).toFixed(1));
      const weatherCode = data.current?.weather_code;
      const rainRisk = rain >= 1.5 || (weatherCode !== undefined && weatherCode >= 61);
      db.weather = {
        location_id: loc.id,
        city: fullCity,
        province: loc.province,
        temperature_c: temp,
        humidity_pct: rh,
        precipitation_mm: rain,
        condition: describeWmoWeatherCode(weatherCode, rain),
        rain_risk: rainRisk,
        source: 'open-meteo',
        fetched_at: new Date().toISOString(),
      };
      return db.weather;
    }
  } catch {
    // Graceful fallback while still updating selected location label
  }

  if (db.weather.location_id !== loc.id) {
    db.weather = {
      ...db.weather,
      location_id: loc.id,
      city: fullCity,
      province: loc.province,
      fetched_at: new Date().toISOString(),
    };
  }
  return db.weather;
}
