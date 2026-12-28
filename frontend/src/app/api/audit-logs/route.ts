import { NextResponse } from 'next/server';
import { getDb } from '@/lib/store';

export const dynamic = 'force-dynamic';

export async function GET() {
  const db = getDb();
  return NextResponse.json({
    ok: true,
    audit_logs: db.audit_logs,
    documents: Object.values(db.documents),
  });
}
