import { NextResponse } from 'next/server';
import {
  backendFetch,
  getBackendBaseUrl,
  mapBackendAuditLog,
  type BackendAuditRaw,
} from '@/lib/backend-bridge';
import { getDb } from '@/lib/store';

export const dynamic = 'force-dynamic';

export async function GET() {
  if (getBackendBaseUrl()) {
    try {
      const data = await backendFetch<{ logs: BackendAuditRaw[] }>('/api/audit-logs');
      return NextResponse.json({
        ok: true,
        audit_logs: (data.logs || []).map(mapBackendAuditLog),
        documents: [],
      });
    } catch (err) {
      return NextResponse.json(
        { ok: false, error: err instanceof Error ? err.message : 'Gagal memuat audit logs.' },
        { status: 502 }
      );
    }
  }

  const db = getDb();
  return NextResponse.json({
    ok: true,
    audit_logs: db.audit_logs,
    documents: Object.values(db.documents),
  });
}
