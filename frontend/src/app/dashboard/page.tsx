import type { Metadata } from 'next';
import { CommandCenter } from '@/components/CommandCenter';

export const metadata: Metadata = {
  title: 'RAKSA Command Center | Workspace Operasional',
  description:
    'Workspace operasional RAKSA dengan navigasi sidebar, Vision Freshness Scanner, Simulator IoT, Agen LangGraph HITL, Toko Sayur Live, dan Audit PO PDF.',
};

export default function DashboardPage() {
  return <CommandCenter />;
}
