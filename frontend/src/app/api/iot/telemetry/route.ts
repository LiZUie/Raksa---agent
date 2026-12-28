import { NextResponse } from 'next/server';
import { appendAudit, getDb, refreshLiveWeather } from '@/lib/store';
import { calculateDecayMultiplier, recalibrateProductWithTelemetry } from '@/lib/quant-engine';

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      bay?: string;
      temperature_c?: number;
      humidity_pct?: number;
      force_rain?: boolean;
      target_product_id?: string;
    };

    const tempC = Number(body.temperature_c ?? 5.0);
    const humidityPct = Number(body.humidity_pct ?? 88);
    if (Number.isNaN(tempC) || Number.isNaN(humidityPct)) {
      return NextResponse.json(
        { ok: false, error: 'Suhu dan kelembapan harus berupa angka valid.' },
        { status: 400 }
      );
    }

    const bay = body.bay || 'Chiller B2';
    const weather = await refreshLiveWeather(Boolean(body.force_rain));
    const multiplier = calculateDecayMultiplier(tempC, humidityPct);

    const db = getDb();
    const reading = {
      id: `iot-${Date.now()}`,
      bay,
      temperature_c: Number(tempC.toFixed(1)),
      humidity_pct: Math.round(humidityPct),
      weather_condition: weather.condition,
      weather_rain_mm: weather.precipitation_mm,
      decay_multiplier: multiplier,
      recorded_at: new Date().toISOString(),
    };

    db.iot_telemetry.push(reading);
    if (db.iot_telemetry.length > 18) {
      db.iot_telemetry = db.iot_telemetry.slice(-18);
    }

    // Recalibrate matching bay (or target product) batches
    db.products = db.products.map((p) => {
      if (p.category === 'Paket Hemat') return p;
      const shouldUpdate = body.target_product_id
        ? p.id === body.target_product_id
        : p.bay === bay || tempC >= 28 || humidityPct <= 60 || humidityPct >= 96;
      if (!shouldUpdate) return p;
      return recalibrateProductWithTelemetry(p, tempC, humidityPct);
    });

    appendAudit({
      event_type: 'IOT_TELEMETRY',
      actor: `Sensor ${bay}`,
      summary: `Telemetri ${bay}: ${reading.temperature_c}°C, ${reading.humidity_pct}% RH (laju susut ${multiplier}x)`,
      details: `Cuaca ${weather.city}: ${weather.condition} (${weather.precipitation_mm} mm). Umur simpan batch diperbarui otomatis.`,
    });

    return NextResponse.json({
      ok: true,
      reading,
      weather,
      products: db.products,
      telemetry: db.iot_telemetry,
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Gagal menyimpan telemetri IoT.' },
      { status: 500 }
    );
  }
}
