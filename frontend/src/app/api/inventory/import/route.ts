import { NextResponse } from 'next/server';
import { appendAudit, getDb, resetDb } from '@/lib/store';
import { deriveFreshnessStatus } from '@/lib/quant-engine';
import type { Product } from '@/lib/types';

function parseCsvRows(csvText: string): Product[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];

  const products: Product[] = [];
  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i].split(',').map((c) => c.trim().replace(/^"|"$/g, ''));
    if (cols.length < 6) continue;
    const [name, stockStr, hppStr, priceStr, entryDate, shelfStr, bay = 'Chiller B2'] = cols;
    const stock = Math.max(1, Number(stockStr) || 15);
    const hpp = Math.max(1000, Number(hppStr) || 10000);
    const normalPrice = Math.max(hpp + 2000, Number(priceStr) || Math.round(hpp * 1.55));
    const shelf = Math.max(1, Number(shelfStr) || 4);
    const lower = name.toLowerCase();
    const imageKey: Product['image_key'] = lower.includes('tomat')
      ? 'tomat'
      : lower.includes('bayam')
      ? 'bayam'
      : lower.includes('wortel')
      ? 'wortel'
      : lower.includes('paprika')
      ? 'paprika'
      : 'selada';

    const score = shelf <= 2 ? 58 : 88;
    products.push({
      id: `prod-csv-${i}-${Date.now().toString(36)}`,
      sku: `SKU-CSV-${100 + i}`,
      name,
      category:
        imageKey === 'bayam' || imageKey === 'selada'
          ? 'Sayuran Daun'
          : imageKey === 'wortel'
          ? 'Umbi & Akar'
          : 'Buah & Sayur Buah',
      hpp_per_kg: hpp,
      normal_price: normalPrice,
      active_price: normalPrice,
      stock_kg: stock,
      min_stock_kg: 12,
      base_shelf_life_days: shelf,
      remaining_days: Number(Math.max(1, shelf - 0.5).toFixed(1)),
      freshness_score: score,
      status: deriveFreshnessStatus(score),
      promo_active: false,
      promo_label: null,
      restock_blocked: false,
      po_issued: false,
      batch_code: `LOT-CSV-${200 + i}`,
      entry_date: entryDate || new Date().toISOString().slice(0, 10),
      bay,
      image_key: imageKey,
    });
  }
  return products;
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      mode?: 'demo' | 'csv' | 'sheets';
      csvText?: string;
      sheetsUrl?: string;
    };

    if (body.mode === 'demo') {
      const db = resetDb();
      return NextResponse.json({
        ok: true,
        imported_count: db.products.length,
        products: db.products,
        message: 'Dataset demo Toko Tani Mandiri berhasil dimuat ulang.',
      });
    }

    let rawCsv = body.csvText || '';

    if (body.mode === 'sheets' && body.sheetsUrl) {
      let fetchUrl = body.sheetsUrl.trim();
      const match = fetchUrl.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
      if (match && !fetchUrl.includes('output=csv') && !fetchUrl.includes('format=csv')) {
        fetchUrl = `https://docs.google.com/spreadsheets/d/${match[1]}/export?format=csv`;
      }
      const res = await fetch(fetchUrl);
      if (!res.ok) {
        return NextResponse.json(
          { ok: false, error: 'Gagal mengambil Google Sheets CSV. Pastikan tautan dapat diakses publik.' },
          { status: 400 }
        );
      }
      rawCsv = await res.text();
    }

    const parsed = parseCsvRows(rawCsv);
    if (parsed.length === 0) {
      return NextResponse.json(
        {
          ok: false,
          error:
            'Format CSV tidak valid. Gunakan header: nama,stok_kg,hpp,harga_jual,tanggal_masuk,umur_simpan_hari,ruang',
        },
        { status: 400 }
      );
    }

    const db = getDb();
    db.products = parsed;
    appendAudit({
      event_type: 'IMPORT',
      actor: 'Pengelola Toko',
      summary: `Import ${parsed.length} produk dari ${body.mode === 'sheets' ? 'Google Sheets' : 'file CSV'}`,
      details: parsed.map((p) => `${p.name} (${p.stock_kg} kg)`).join(', '),
    });

    return NextResponse.json({
      ok: true,
      imported_count: parsed.length,
      products: db.products,
      message: `${parsed.length} komoditas berhasil diimpor ke Command Center.`,
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Gagal memproses import inventori.' },
      { status: 500 }
    );
  }
}
