import type { Metadata } from 'next';
import { PlatformExperience } from '@/components/platform/PlatformExperience';

export const metadata: Metadata = {
  title: 'RAKSA Platform | Smart Fresh-Produce Vision, IoT Telemetry & Agentic Pricing',
  description:
    'Pengalaman interaktif RAKSA bersama maskot Raka: Freshness Intelligence, Waste Risk & Prevention, Scroll-Based Workflow, Command Center, dan Signal-to-Decision Pipeline.',
};

export default function PlatformLandingPage() {
  return <PlatformExperience />;
}
