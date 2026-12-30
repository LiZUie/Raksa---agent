import { NextResponse } from 'next/server';
import {
  backendFetch,
  getBackendBaseUrl,
  getBridgeState,
  mapBackendAuditLog,
  type BackendAuditRaw,
} from '@/lib/backend-bridge';
import { renderOfficialPdfBytes } from '@/lib/pdf-generator';
import { getDb } from '@/lib/store';

export const dynamic = 'force-dynamic';

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const base = getBackendBaseUrl();

  if (base) {
    const bridge = getBridgeState();
    let pdfUrl = bridge.docs[id];
    if (!pdfUrl) {
      try {
        const auditData = await backendFetch<{ logs: BackendAuditRaw[] }>('/api/audit-logs');
        for (const raw of auditData.logs || []) {
          mapBackendAuditLog(raw);
        }
        pdfUrl = bridge.docs[id];
        if (!pdfUrl) {
          const match = (auditData.logs || []).find((l) => l.artifact_pdf_url?.includes(id));
          if (match?.artifact_pdf_url) {
            pdfUrl = match.artifact_pdf_url.startsWith('http')
              ? match.artifact_pdf_url
              : `${base}${match.artifact_pdf_url.startsWith('/') ? '' : '/'}${match.artifact_pdf_url}`;
          }
        }
      } catch {
        // Ignore lookup error and return 404 below if unresolved
      }
    }

    if (pdfUrl) {
      const pdfRes = await fetch(pdfUrl, { cache: 'no-store' });
      if (pdfRes.ok) {
        const bytes = await pdfRes.arrayBuffer();
        return new NextResponse(Buffer.from(bytes), {
          status: 200,
          headers: {
            'Content-Type': 'application/pdf',
            'Content-Disposition': `attachment; filename="${id}.pdf"`,
            'Cache-Control': 'no-store',
          },
        });
      }
    }
    return NextResponse.json({ ok: false, error: 'Dokumen PDF tidak ditemukan.' }, { status: 404 });
  }

  const db = getDb();
  const doc = db.documents[id];
  if (!doc) {
    return NextResponse.json({ ok: false, error: 'Dokumen PDF tidak ditemukan.' }, { status: 404 });
  }

  const pdfBytes = await renderOfficialPdfBytes(doc);
  return new NextResponse(Buffer.from(pdfBytes), {
    status: 200,
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${doc.filename}"`,
      'Cache-Control': 'no-store',
    },
  });
}
