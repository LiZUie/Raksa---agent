import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import type { StoredDocument } from './store';

function sanitizeAscii(text: string): string {
  return String(text)
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export async function renderOfficialPdfBytes(doc: StoredDocument): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([595.28, 841.89]); // A4
  const fontBold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await pdf.embedFont(StandardFonts.Helvetica);
  const fontMono = await pdf.embedFont(StandardFonts.Courier);

  const forest = rgb(0.03, 0.125, 0.082);
  const lime = rgb(0.83, 0.96, 0.26);
  const ink = rgb(0.06, 0.1, 0.08);
  const muted = rgb(0.35, 0.41, 0.38);
  const rule = rgb(0.84, 0.88, 0.85);

  // Header band
  page.drawRectangle({ x: 0, y: 742, width: 595.28, height: 100, color: forest });
  page.drawCircle({ x: 54, y: 794, size: 12, color: lime });
  page.drawText('RAKSA', { x: 76, y: 787, size: 22, font: fontBold, color: rgb(1, 1, 1) });
  page.drawText('Smart Fresh-Produce Vision, IoT Telemetry & Pricing Co-Pilot', {
    x: 76,
    y: 768,
    size: 9.5,
    font: fontRegular,
    color: rgb(0.75, 0.84, 0.79),
  });

  const badgeText = doc.kind === 'PO_PEMASOK' ? 'PURCHASE ORDER RESMI' : 'LAPORAN PENYELAMATAN PANGAN';
  page.drawText(badgeText, { x: 382, y: 792, size: 9.5, font: fontBold, color: lime });
  page.drawText(`Doc ID: ${sanitizeAscii(doc.id)}`, {
    x: 382,
    y: 775,
    size: 8.5,
    font: fontMono,
    color: rgb(0.82, 0.89, 0.85),
  });

  // Title & Metadata
  let y = 704;
  page.drawText(sanitizeAscii(doc.title), { x: 48, y, size: 17, font: fontBold, color: ink });
  y -= 20;
  page.drawText(`Toko Pilot: Toko Tani Mandiri   |   Diterbitkan: ${sanitizeAscii(doc.created_at)}`, {
    x: 48,
    y,
    size: 9.5,
    font: fontRegular,
    color: muted,
  });

  y -= 18;
  page.drawLine({ start: { x: 48, y }, end: { x: 547, y }, thickness: 1, color: rule });

  // Structured Key-Value Payload Table
  y -= 26;
  page.drawText('RINGKASAN KEPUTUSAN TERVERIFIKASI (PYTHON QUANT ENGINE + HITL)', {
    x: 48,
    y,
    size: 9.5,
    font: fontBold,
    color: forest,
  });

  y -= 20;
  for (const [key, val] of Object.entries(doc.payload)) {
    page.drawLine({ start: { x: 48, y: y + 14 }, end: { x: 547, y: y + 14 }, thickness: 0.6, color: rule });
    page.drawText(sanitizeAscii(key), { x: 48, y, size: 10, font: fontMono, color: muted });
    page.drawText(sanitizeAscii(String(val)), { x: 250, y, size: 10.5, font: fontBold, color: ink });
    y -= 28;
  }

  page.drawLine({ start: { x: 48, y: y + 14 }, end: { x: 547, y: y + 14 }, thickness: 1, color: rule });

  // Governance Signature Block
  y -= 26;
  page.drawRectangle({
    x: 48,
    y: y - 58,
    width: 499,
    height: 70,
    color: rgb(0.96, 0.97, 0.95),
    borderColor: rule,
    borderWidth: 1,
  });
  page.drawText('STATUS TATA KELOLA HITL: DISETUJUI OPERATOR', {
    x: 64,
    y: y - 12,
    size: 9.5,
    font: fontBold,
    color: forest,
  });
  page.drawText(
    'Seluruh angka HPP, margin, dan nilai pembelian dihitung secara deterministik oleh Quant Engine.',
    { x: 64, y: y - 30, size: 9, font: fontRegular, color: muted }
  );
  page.drawText('Dokumen ini diterbitkan otomatis oleh RAKSA Command Center setelah persetujuan manusia.', {
    x: 64,
    y: y - 44,
    size: 9,
    font: fontRegular,
    color: muted,
  });

  // Footer
  page.drawText('RAKSA V1 - Tech League 2026 | SDG 12 Responsible Consumption & Production', {
    x: 48,
    y: 38,
    size: 8.5,
    font: fontRegular,
    color: muted,
  });

  return pdf.save();
}
