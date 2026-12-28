import type { Metadata } from 'next';
import { getDb } from '@/lib/store';
import { LandingFrontPage } from '@/components/LandingFrontPage';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'RAKSA Beranda | Pantau Kesegaran & Margin Toko Segar',
  description:
    'Ringkasan nilai stok terpantau, daftar prioritas komoditas segar, kondisi ruang dingin, dan akses cepat ke seluruh fitur RAKSA.',
};

export default function BerandaPage() {
  const db = getDb();
  return (
    <LandingFrontPage
      initialProducts={db.products}
      initialTelemetry={db.iot_telemetry}
      initialWeather={db.weather}
      initialAuditLogs={db.audit_logs}
    />
  );
}
