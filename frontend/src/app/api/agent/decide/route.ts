import { NextResponse } from 'next/server';
import {
  backendFetch,
  buildFrontendAgentRun,
  fetchBackendStoreSnapshot,
  getBackendBaseUrl,
  getBridgeState,
  registerPdfUrl,
  type BackendAgentRunRaw,
  type BackendAuditRaw,
} from '@/lib/backend-bridge';
import { formatIdr } from '@/lib/quant-engine';
import { appendAudit, getDb } from '@/lib/store';

async function dispatchTelegram(text: string): Promise<{ ok: boolean; log: string }> {
  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (token && chatId) {
    try {
      const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: chatId, text }),
      });
      if (res.ok) {
        return { ok: true, log: `Terkirim ke Telegram Bot API (chat ${chatId}) · HTTP 200` };
      }
      return { ok: false, log: `Telegram API mengembalikan HTTP ${res.status}` };
    } catch (e) {
      return {
        ok: false,
        log: `Telegram API gagal dihubungi (${e instanceof Error ? e.message : 'network'})`,
      };
    }
  }
  return {
    ok: true,
    log: 'Webhook Telegram tercatat (Mode Simulasi Lokal · siap aktif begitu TELEGRAM_BOT_TOKEN diisi)',
  };
}

export async function POST(request: Request) {
  try {
    const idempotencyKey =
      request.headers.get('Idempotency-Key') ||
      request.headers.get('idempotency-key') ||
      `raksa-${Date.now()}`;
    const body = (await request.json()) as {
      run_id: string;
      decision: 'approve' | 'reject';
      reason?: string;
    };

    if (getBackendBaseUrl()) {
      const bridge = getBridgeState();
      const ov = bridge.overrides[body.run_id];
      const cachedRun = bridge.runs[body.run_id];

      const overrides: Record<string, unknown> = {};
      if (ov?.discount_pct !== undefined) overrides.discount_pct = ov.discount_pct;
      if (ov?.enable_bundle && ov.bundle_price_idr && cachedRun) {
        const curProd = cachedRun.proposed_payload.product_id;
        overrides.bundle_name = ov.bundle_name || `Paket Hemat ${cachedRun.proposed_payload.product_name}`;
        overrides.bundle_price_idr = ov.bundle_price_idr;
        overrides.bundle_items = [
          {
            sku: curProd === 'prod-kangkung' ? 'VEG-KNG-05' : curProd === 'prod-bayam' ? 'VEG-BYM-02' : 'VEG-TMT-01',
            name: cachedRun.proposed_payload.product_name,
            hpp_idr: cachedRun.proposed_payload.mode === 'MODE_REM' ? cachedRun.proposed_payload.hpp_per_kg : 10000,
            qty_kg: 0.5,
          },
          {
            sku: ov.bundle_partner_sku || 'VEG-WRT-03',
            name: ov.bundle_partner_name || 'Wortel Brastagi',
            hpp_idr: ov.bundle_partner_hpp_idr || 9000,
            qty_kg: 0.5,
          },
        ];
      }
      if (ov?.reorder_qty_kg !== undefined) overrides.reorder_qty_kg = ov.reorder_qty_kg;
      if (ov?.supplier_id) overrides.supplier_id = ov.supplier_id;

      const hasOverrides = Object.keys(overrides).length > 0;
      const action = body.decision === 'reject' ? 'reject' : hasOverrides ? 'modify' : 'approve';

      const res = await backendFetch<{
        status: string;
        run: BackendAgentRunRaw;
        audit?: BackendAuditRaw;
      }>('/api/agent/decide', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': idempotencyKey,
        },
        body: JSON.stringify({
          run_id: body.run_id,
          action,
          apply_timing: 'IMMEDIATE',
          overrides: hasOverrides ? overrides : undefined,
          reason: body.reason,
        }),
      });

      const snap = await fetchBackendStoreSnapshot();
      const targetProd =
        snap.products.find((p) => snap.rawProducts.find((r) => r.id === p.id && r.batch_id === res.run.batch_id)) ||
        snap.products[0];
      const pdfUrl = res.audit?.artifact_pdf_url || (res.run.final_payload?.pdf_url as string | undefined) || null;
      const tgStatus = res.audit?.telegram_status || null;
      const docId = registerPdfUrl(pdfUrl, res.run.id) || null;

      const uiRun = buildFrontendAgentRun(res.run, targetProd, {
        override: ov,
        discussionMessages: cachedRun?.discussions,
        pdfUrl,
        telegramStatus: tgStatus,
      });
      bridge.runs[body.run_id] = uiRun;

      return NextResponse.json({
        ok: true,
        idempotent_replay: res.status === 'idempotent_replay',
        run: uiRun,
        pdf_doc_id: docId,
        telegram_log: tgStatus ? `Telegram Bot API: ${tgStatus}` : null,
        products: snap.products,
        audit_logs: snap.auditLogs,
      });
    }

    const db = getDb();

    if (idempotencyKey && db.idempotency_keys[idempotencyKey]) {
      const existing = db.agent_runs.find((r) => r.id === body.run_id);
      return NextResponse.json({
        ok: true,
        idempotent_replay: true,
        run: existing,
        products: db.products,
        audit_logs: db.audit_logs,
      });
    }

    const run = db.agent_runs.find((r) => r.id === body.run_id);
    if (!run) {
      return NextResponse.json({ ok: false, error: 'Sesi agen tidak ditemukan.' }, { status: 404 });
    }
    if (run.state !== 'PENDING_APPROVAL') {
      return NextResponse.json(
        { ok: false, error: `Keputusan sudah selesai (${run.state}).` },
        { status: 409 }
      );
    }

    const now = new Date().toISOString();
    if (idempotencyKey) {
      db.idempotency_keys[idempotencyKey] = {
        run_id: run.id,
        decision: body.decision,
        at: now,
      };
    }

    if (body.decision === 'reject') {
      run.state = 'REJECTED';
      run.updated_at = now;
      appendAudit({
        event_type: 'HITL_REJECT',
        actor: 'Pengelola Toko',
        mode: run.mode,
        summary: `Keputusan ${run.mode} ditolak untuk ${run.proposed_payload.product_name}`,
        details: body.reason || 'Operator menahan perubahan; harga toko dan PO tidak berubah.',
      });
      return NextResponse.json({
        ok: true,
        run,
        products: db.products,
        audit_logs: db.audit_logs,
      });
    }

    let docId: string | null = null;
    let telegramSummary = '';

    if (run.proposed_payload.mode === 'MODE_REM') {
      const rem = run.proposed_payload;
      docId = `PDF-RESCUE-${Date.now().toString(36).toUpperCase()}`;

      db.products = db.products.map((p) => {
        if (p.id !== rem.product_id) return p;
        return {
          ...p,
          active_price: rem.proposed_price,
          promo_active: true,
          promo_label: `Fresh-Rescue -${rem.discount_pct}%`,
          restock_blocked: true,
        };
      });

      if (rem.is_bundle && rem.bundle_name && rem.bundle_price) {
        const bundleId = `prod-bundle-${Date.now().toString(36)}`;
        db.products.unshift({
          id: bundleId,
          sku: `SKU-PKT-${Math.floor(100 + Math.random() * 899)}`,
          name: rem.bundle_name,
          category: 'Paket Hemat',
          hpp_per_kg: rem.bundle_cost ?? 11000,
          normal_price: Math.round((rem.bundle_price * 1.25) / 500) * 500,
          active_price: rem.bundle_price,
          stock_kg: Math.max(4, Math.floor(rem.stock_kg)),
          min_stock_kg: 2,
          base_shelf_life_days: 2,
          remaining_days: 1.5,
          freshness_score: 78,
          status: 'SEGAR',
          promo_active: true,
          promo_label: 'Paket Masak Hemat',
          bundle_items: [`0,5 kg ${rem.product_name}`, `0,5 kg ${rem.bundle_partner_name || 'Wortel'}`],
          restock_blocked: true,
          po_issued: false,
          batch_code: `${rem.batch_code}-PKT`,
          entry_date: now.slice(0, 10),
          bay: 'Display Promo',
          image_key: 'paket',
        });
      }

      db.documents[docId] = {
        id: docId,
        filename: `${docId}.pdf`,
        title: `Laporan Penyelamatan Pangan - ${rem.product_name}`,
        kind: 'PENYELAMATAN_PANGAN',
        created_at: now,
        payload: {
          'Mode Agen': 'MODE_REM (Fresh-Rescue Shield)',
          'Produk & Batch': `${rem.product_name} (${rem.batch_code})`,
          'Stok Diselamatkan': `${rem.stock_kg} kg`,
          'Status Restok': 'RESTOCK_BLOCKED',
          'Harga Normal': `${formatIdr(rem.normal_price)}/kg`,
          'Harga Promo Aktif':
            rem.is_bundle && rem.bundle_price
              ? `${rem.bundle_name} @ ${formatIdr(rem.bundle_price)}/paket`
              : `${formatIdr(rem.proposed_price)}/kg (Diskon ${rem.discount_pct}%)`,
          'Batas Aman Modal (Floor)': `${formatIdr(rem.floor_price_per_kg)}/kg`,
          'Estimasi Nilai Diselamatkan': formatIdr(rem.value_rescued),
          'Risiko Rugi Jika Dibiarkan': formatIdr(rem.loss_if_ignored),
        },
      };

      telegramSummary = `[RAKSA MODE REM DISETUJUI] ${rem.product_name} (${rem.batch_code}): ${
        rem.is_bundle && rem.bundle_price
          ? `${rem.bundle_name} Rp${rem.bundle_price}`
          : `Diskon ${rem.discount_pct}% jadi ${formatIdr(rem.proposed_price)}/kg`
      }. Restok diblokir. Nilai diselamatkan: ${formatIdr(rem.value_rescued)}.`;
    } else if (run.proposed_payload.mode === 'MODE_GAS') {
      const gas = run.proposed_payload;
      docId = `PDF-PO-${Date.now().toString(36).toUpperCase()}`;

      db.products = db.products.map((p) => {
        if (p.id !== gas.product_id) return p;
        return {
          ...p,
          po_issued: true,
          restock_blocked: false,
        };
      });

      db.documents[docId] = {
        id: docId,
        filename: `${docId}.pdf`,
        title: `Purchase Order Pemasok - ${gas.product_name}`,
        kind: 'PO_PEMASOK',
        created_at: now,
        payload: {
          'Mode Agen': 'MODE_GAS (Smart Procurement)',
          'Komoditas & Batch': `${gas.product_name} (${gas.batch_code})`,
          'Pemasok Terpilih': gas.selected_supplier_name,
          'Jumlah Pesanan (PO)': `${gas.recommended_qty_kg} kg`,
          'Harga Beli Satuan': `${formatIdr(gas.unit_price)}/kg`,
          'Total Nilai PO': formatIdr(gas.total_po_cost),
          'Proyeksi Omzet Jual': formatIdr(gas.expected_retail_revenue),
          'Estimasi Laba Kotor': formatIdr(gas.expected_gross_profit),
          'Pertimbangan Cuaca': gas.weather_reason,
        },
      };

      telegramSummary = `[RAKSA PO DITERBITKAN] ${gas.recommended_qty_kg} kg ${gas.product_name} ke ${gas.selected_supplier_name} @ ${formatIdr(gas.unit_price)}/kg (Total ${formatIdr(gas.total_po_cost)}).`;
    }

    const tg = await dispatchTelegram(telegramSummary || `Keputusan RAKSA ${run.mode} disetujui.`);
    run.state = 'EXECUTED';
    run.pdf_doc_id = docId;
    run.telegram_log = tg.log;
    run.updated_at = now;

    appendAudit({
      event_type: 'HITL_APPROVE',
      actor: 'Pengelola Toko (HITL Approved)',
      mode: run.mode,
      summary: `Eksekusi ${run.mode} disetujui untuk ${run.proposed_payload.product_name}`,
      details: `${telegramSummary} | Idempotency-Key: ${idempotencyKey || 'none'}`,
      pdf_doc_id: docId || undefined,
      telegram_status: tg.log,
    });

    appendAudit({
      event_type: 'TELEGRAM_WEBHOOK',
      actor: 'Telegram Bot Dispatcher',
      mode: run.mode,
      summary: 'Ringkasan eksekusi dikirim ke saluran Telegram',
      details: `${tg.log} -> "${telegramSummary}"`,
      telegram_status: tg.ok ? 'DELIVERED' : 'RETRY_QUEUED',
    });

    return NextResponse.json({
      ok: true,
      run,
      pdf_doc_id: docId,
      telegram_log: tg.log,
      products: db.products,
      audit_logs: db.audit_logs,
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Gagal mengeksekusi keputusan.' },
      { status: 500 }
    );
  }
}
