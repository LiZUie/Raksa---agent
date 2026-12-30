import { NextResponse } from 'next/server';
import {
  backendFetch,
  getBackendBaseUrl,
  mapBackendProduct,
  type BackendProductRaw,
} from '@/lib/backend-bridge';
import { deriveFreshnessStatus } from '@/lib/quant-engine';
import { appendAudit, getDb } from '@/lib/store';
import type { BoundingBox, VisionScanResult } from '@/lib/types';

const SAMPLE_SCANS: Record<
  string,
  {
    product_id: string;
    product_name: string;
    overall_score: number;
    summary: string;
    boxes: BoundingBox[];
  }
> = {
  tomat_segar: {
    product_id: 'prod-tomat',
    product_name: 'Tomat Merah Tangkai',
    overall_score: 92,
    summary: 'Permukaan kulit kencang, warna merah merata, tangkai hijau segar tanpa bercak memar.',
    boxes: [
      {
        label: 'Tomat Merah #1',
        x: 0.14,
        y: 0.22,
        w: 0.34,
        h: 0.44,
        freshness_score: 94,
        status: 'SEGAR',
        reason: 'Kulit mengilap kencang, kelopak hijau segar',
      },
      {
        label: 'Tomat Merah #2',
        x: 0.52,
        y: 0.30,
        w: 0.34,
        h: 0.44,
        freshness_score: 90,
        status: 'SEGAR',
        reason: 'Matang merata, layak pajang reguler 4+ hari',
      },
    ],
  },
  tomat_layu: {
    product_id: 'prod-tomat',
    product_name: 'Tomat Merah Tangkai',
    overall_score: 54,
    summary: 'Terdeteksi kerutan kulit awal dan bercak lunak di area tangkai. Disarankan Mode REM segera.',
    boxes: [
      {
        label: 'Tomat Mulai Lunak',
        x: 0.16,
        y: 0.20,
        w: 0.36,
        h: 0.46,
        freshness_score: 52,
        status: 'MULAI_LAYU',
        reason: 'Kulit mulai mengerut, pelunakan di bahu buah',
      },
      {
        label: 'Tomat Tangkai Kering',
        x: 0.54,
        y: 0.28,
        w: 0.32,
        h: 0.44,
        freshness_score: 56,
        status: 'MULAI_LAYU',
        reason: 'Tangkai mengering, jendela jual tersisa < 2 hari',
      },
    ],
  },
  bayam_layu: {
    product_id: 'prod-bayam',
    product_name: 'Bayam Hijau Organik',
    overall_score: 56,
    summary: 'Tepi daun bayam mulai menguning dan kehilangan turgor akibat kelembapan tidak stabil.',
    boxes: [
      {
        label: 'Ikat Bayam #1',
        x: 0.12,
        y: 0.18,
        w: 0.42,
        h: 0.56,
        freshness_score: 54,
        status: 'MULAI_LAYU',
        reason: 'Dehidrasi tepi daun, perlu diskon cepat',
      },
      {
        label: 'Ikat Bayam #2',
        x: 0.56,
        y: 0.24,
        w: 0.32,
        h: 0.50,
        freshness_score: 59,
        status: 'MULAI_LAYU',
        reason: 'Batang melunak, masih aman dikonsumsi hari ini',
      },
    ],
  },
  rak_kritis: {
    product_id: 'prod-kangkung',
    product_name: 'Kangkung Hidroponik',
    overall_score: 36,
    summary: 'Kondisi KRITIS: pencokelatan tepi daun dan layu berat pada rak campuran. Wajib penyelamatan cepat.',
    boxes: [
      {
        label: 'Sayur Daun Layu Berat',
        x: 0.10,
        y: 0.16,
        w: 0.38,
        h: 0.58,
        freshness_score: 34,
        status: 'KRITIS',
        reason: 'Pencokelatan tepi daun, risiko busuk < 24 jam',
      },
      {
        label: 'Tomat Memar Rak',
        x: 0.52,
        y: 0.26,
        w: 0.36,
        h: 0.48,
        freshness_score: 39,
        status: 'KRITIS',
        reason: 'Bercak memar tekan, pisahkan untuk paket masak',
      },
    ],
  },
};

async function tryGeminiVision(imageDataUrl: string, productName: string): Promise<VisionScanResult | null> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !imageDataUrl.includes('base64,')) return null;

  try {
    const [meta, base64] = imageDataUrl.split('base64,');
    const mimeType = meta.match(/data:(.*?);/)?.[1] || 'image/jpeg';

    const prompt = `Analisis kesegaran bahan pangan segar (${productName}) pada foto ini. Balas HANYA JSON valid tanpa markdown dengan struktur:
{"overall_score": 0-100, "summary": "ringkasan visual singkat bahasa Indonesia", "boxes": [{"label": "nama objek", "x": 0.1, "y": 0.2, "w": 0.35, "h": 0.4, "freshness_score": 0-100, "reason": "alasan visual singkat"}]}`;

    const visionModel = process.env.GEMINI_VISION_MODEL || 'gemini-2.5-flash';
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${visionModel}:generateContent?key=${apiKey}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: prompt },
                { inline_data: { mime_type: mimeType, data: base64 } },
              ],
            },
          ],
          generationConfig: { responseMimeType: 'application/json' },
        }),
      }
    );

    if (!res.ok) return null;
    const json = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const rawText = json.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) return null;

    const parsed = JSON.parse(rawText) as {
      overall_score: number;
      summary: string;
      boxes: Array<{
        label: string;
        x: number;
        y: number;
        w: number;
        h: number;
        freshness_score: number;
        reason: string;
      }>;
    };

    const score = Math.max(0, Math.min(100, Math.round(parsed.overall_score || 75)));
    return {
      id: `scan-${Date.now()}`,
      sample_key: 'custom_upload',
      product_id: 'prod-tomat',
      product_name: productName,
      overall_score: score,
      status: deriveFreshnessStatus(score),
      summary: parsed.summary || 'Analisis visual Gemini 2.5 Flash selesai.',
      boxes: (parsed.boxes || []).slice(0, 4).map((b) => ({
        label: b.label || productName,
        x: Math.max(0.04, Math.min(0.7, Number(b.x) || 0.15)),
        y: Math.max(0.04, Math.min(0.7, Number(b.y) || 0.18)),
        w: Math.max(0.18, Math.min(0.8, Number(b.w) || 0.4)),
        h: Math.max(0.18, Math.min(0.8, Number(b.h) || 0.45)),
        freshness_score: Math.max(0, Math.min(100, Math.round(b.freshness_score || score))),
        status: deriveFreshnessStatus(b.freshness_score || score),
        reason: b.reason || 'Evaluasi permukaan visual',
      })),
      source: 'gemini_vision',
      scanned_at: new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      sample_key?: string;
      product_id?: string;
      image_data_url?: string;
      pixel_vitality_hint?: number;
    };

    if (getBackendBaseUrl()) {
      const inv = await backendFetch<{ products: BackendProductRaw[] }>('/api/inventory/demo');
      const preset = body.sample_key ? SAMPLE_SCANS[body.sample_key] : undefined;
      const requestedId = body.product_id || preset?.product_id;
      const targetProd =
        inv.products.find((p) => p.id === requestedId || p.sku === requestedId) ||
        (body.sample_key === 'rak_kritis'
          ? inv.products.find((p) => p.id === 'prod-kangkung')
          : undefined) ||
        inv.products[0];

      let scan: VisionScanResult;
      if (preset) {
        scan = {
          id: `scan-${Date.now()}`,
          sample_key: body.sample_key || 'sample',
          product_id: targetProd.id,
          product_name: targetProd.name,
          overall_score: preset.overall_score,
          status: deriveFreshnessStatus(preset.overall_score),
          summary: preset.summary,
          boxes: preset.boxes,
          source: 'deterministic_sample',
          scanned_at: new Date().toISOString(),
        };
      } else {
        const geminiResult = body.image_data_url
          ? await tryGeminiVision(body.image_data_url, targetProd.name)
          : null;
        if (geminiResult) {
          geminiResult.product_id = targetProd.id;
          scan = geminiResult;
        } else {
          const hint = Math.max(28, Math.min(96, Math.round(body.pixel_vitality_hint ?? 64)));
          const status = deriveFreshnessStatus(hint);
          scan = {
            id: `scan-${Date.now()}`,
            sample_key: 'custom_upload',
            product_id: targetProd.id,
            product_name: targetProd.name,
            overall_score: hint,
            status,
            summary:
              status === 'SEGAR'
                ? 'Saturasi pigmen alami tinggi dan permukaan seragam pada foto unggahan.'
                : status === 'MULAI_LAYU'
                  ? 'Terdeteksi penurunan kecerahan pigmen dan indikasi layu awal pada foto unggahan.'
                  : 'Indikasi pencokelatan atau penurunan kesegaran tajam pada foto unggahan. Perlu tindakan cepat.',
            boxes: [
              {
                label: `${targetProd.name} (Area Utama)`,
                x: 0.16,
                y: 0.18,
                w: 0.64,
                h: 0.62,
                freshness_score: hint,
                status,
                reason: status === 'SEGAR' ? 'Pigmen segar merata' : 'Penurunan warna permukaan terdeteksi',
              },
            ],
            source: 'pixel_heuristic',
            scanned_at: new Date().toISOString(),
          };
        }
      }

      const obs = await backendFetch<{ products: BackendProductRaw[] }>('/api/vision/observe', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sku: targetProd.sku,
          observed_units: targetProd.stock_units,
          freshness_score: scan.overall_score,
          sync_to_shelf: true,
          note: scan.summary,
        }),
      });

      return NextResponse.json({
        ok: true,
        scan,
        products: (obs.products || []).map((p) => mapBackendProduct(p)),
      });
    }

    const db = getDb();
    let scan: VisionScanResult;

    if (body.sample_key && SAMPLE_SCANS[body.sample_key]) {
      const preset = SAMPLE_SCANS[body.sample_key];
      const targetProd =
        db.products.find((p) => p.id === (body.product_id || preset.product_id)) || db.products[0];
      scan = {
        id: `scan-${Date.now()}`,
        sample_key: body.sample_key,
        product_id: targetProd.id,
        product_name: targetProd.name,
        overall_score: preset.overall_score,
        status: deriveFreshnessStatus(preset.overall_score),
        summary: preset.summary,
        boxes: preset.boxes,
        source: 'deterministic_sample',
        scanned_at: new Date().toISOString(),
      };
    } else {
      const targetProd =
        db.products.find((p) => p.id === body.product_id) || db.products[0];
      const geminiResult = body.image_data_url
        ? await tryGeminiVision(body.image_data_url, targetProd.name)
        : null;

      if (geminiResult) {
        geminiResult.product_id = targetProd.id;
        scan = geminiResult;
      } else {
        const hint = Math.max(28, Math.min(96, Math.round(body.pixel_vitality_hint ?? 64)));
        const status = deriveFreshnessStatus(hint);
        scan = {
          id: `scan-${Date.now()}`,
          sample_key: 'custom_upload',
          product_id: targetProd.id,
          product_name: targetProd.name,
          overall_score: hint,
          status,
          summary:
            status === 'SEGAR'
              ? 'Saturasi pigmen alami tinggi dan permukaan seragam pada foto unggahan.'
              : status === 'MULAI_LAYU'
                ? 'Terdeteksi penurunan kecerahan pigmen dan indikasi layu awal pada foto unggahan.'
                : 'Indikasi pencokelatan atau penurunan kesegaran tajam pada foto unggahan. Perlu tindakan cepat.',
          boxes: [
            {
              label: `${targetProd.name} (Area Utama)`,
              x: 0.16,
              y: 0.18,
              w: 0.64,
              h: 0.62,
              freshness_score: hint,
              status,
              reason: status === 'SEGAR' ? 'Pigmen segar merata' : 'Penurunan warna permukaan terdeteksi',
            },
          ],
          source: 'pixel_heuristic',
          scanned_at: new Date().toISOString(),
        };
      }
    }

    db.products = db.products.map((p) => {
      if (p.id !== scan.product_id) return p;
      const adjustedDays =
        scan.status === 'KRITIS'
          ? Math.min(p.remaining_days, 0.8)
          : scan.status === 'MULAI_LAYU'
            ? Math.min(p.remaining_days, 1.5)
            : Math.max(p.remaining_days, 3.5);
      return {
        ...p,
        freshness_score: scan.overall_score,
        status: scan.status,
        remaining_days: Number(adjustedDays.toFixed(1)),
      };
    });

    db.vision_scans.unshift(scan);
    appendAudit({
      event_type: 'VISION_SCAN',
      actor: scan.source === 'gemini_vision' ? 'Gemini 2.5 Flash Vision' : 'Vision Freshness Scanner',
      summary: `Scan ${scan.product_name}: skor ${scan.overall_score}/100 (${scan.status})`,
      details: `${scan.summary} (${scan.boxes.length} bounding box terdeteksi).`,
    });

    return NextResponse.json({
      ok: true,
      scan,
      products: db.products,
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Gagal memproses scan visual.' },
      { status: 500 }
    );
  }
}
