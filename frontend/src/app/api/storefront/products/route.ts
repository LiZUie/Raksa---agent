import { NextResponse } from 'next/server';
import {
  fetchBackendStoreSnapshot,
  getBackendBaseUrl,
  getBridgeState,
} from '@/lib/backend-bridge';
import { getDb, refreshLiveWeather } from '@/lib/store';

export const dynamic = 'force-dynamic';

export async function GET() {
  if (getBackendBaseUrl()) {
    try {
      const snap = await fetchBackendStoreSnapshot();
      const bridge = getBridgeState();
      const weather = bridge.forceRain
        ? { ...snap.weather, precipitation_mm: 12.4, condition: 'Hujan Lebat (Simulasi)', rain_risk: true }
        : snap.weather;
      return NextResponse.json({
        ok: true,
        products: snap.products,
        suppliers: snap.suppliers,
        telemetry: snap.telemetry,
        weather,
        latest_run: snap.latestRun,
        latest_scan: null,
      });
    } catch (err) {
      return NextResponse.json(
        {
          ok: false,
          error: err instanceof Error ? err.message : 'Gagal memuat data dari backend FastAPI.',
        },
        { status: 502 }
      );
    }
  }

  const db = getDb();
  const weather = await refreshLiveWeather(db.weather.rain_risk);
  return NextResponse.json({
    ok: true,
    products: db.products,
    suppliers: db.suppliers,
    telemetry: db.iot_telemetry,
    weather,
    latest_run: db.agent_runs[0] || null,
    latest_scan: db.vision_scans[0] || null,
  });
}
