import type { Metadata } from 'next';
import { PlatformExperience } from '@/components/platform/PlatformExperience';

export const metadata: Metadata = {
  title: 'RAKSA | Smart Fresh-Produce Vision, IoT Telemetry & Pricing Co-Pilot',
  description:
    'Platform operasional cerdas untuk toko sayur dan buah segar: pemindaian kesegaran visi komputer, telemetri IoT ruang pendingin, dan persetujuan harga otomatis.',
};

export default function HomePage() {
  return <PlatformExperience />;
}
