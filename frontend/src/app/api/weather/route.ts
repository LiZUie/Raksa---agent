import { NextResponse } from 'next/server';
import { refreshLiveWeather } from '@/lib/store';
import { INDONESIA_LOCATIONS } from '@/lib/indonesia-locations';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const locationId = searchParams.get('locationId') || undefined;
  const weather = await refreshLiveWeather(false, locationId);
  return NextResponse.json({
    ok: true,
    weather,
    locations: INDONESIA_LOCATIONS,
  });
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { locationId?: string; forceRain?: boolean };
    const weather = await refreshLiveWeather(Boolean(body.forceRain), body.locationId);
    return NextResponse.json({
      ok: true,
      weather,
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Gagal memperbarui cuaca lokasi.' },
      { status: 500 }
    );
  }
}
