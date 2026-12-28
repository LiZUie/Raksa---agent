import { NextResponse } from 'next/server';
import { getDb, refreshLiveWeather } from '@/lib/store';

export const dynamic = 'force-dynamic';

export async function GET() {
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
