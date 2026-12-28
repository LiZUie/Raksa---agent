import { NextResponse } from 'next/server';
import { getDb } from '@/lib/store';
import { renderOfficialPdfBytes } from '@/lib/pdf-generator';

export const dynamic = 'force-dynamic';

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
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
