import { NextResponse } from 'next/server';
import { appendAudit, getDb } from '@/lib/store';
import {
  computeGasProposal,
  computeRemProposal,
  formatIdr,
} from '@/lib/quant-engine';

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      run_id: string;
      message?: string;
      // Direct interactive slider overrides
      discount_pct?: number;
      enable_bundle?: boolean;
      bundle_price?: number;
      bundle_partner_id?: string;
      po_qty_kg?: number;
      supplier_id?: string;
    };

    const db = getDb();
    const run = db.agent_runs.find((r) => r.id === body.run_id);
    if (!run) {
      return NextResponse.json({ ok: false, error: 'Sesi agen tidak ditemukan.' }, { status: 404 });
    }
    if (run.state !== 'PENDING_APPROVAL') {
      return NextResponse.json(
        { ok: false, error: 'Checkpoint ini sudah dieksekusi atau dibatalkan.' },
        { status: 400 }
      );
    }

    const product = db.products.find((p) => p.id === run.product_id) || db.products[0];
    const now = new Date().toISOString();

    if (run.mode === 'MODE_REM' && run.proposed_payload.mode === 'MODE_REM') {
      const current = run.proposed_payload;
      let nextDiscount = body.discount_pct ?? current.discount_pct;
      let nextBundle = body.enable_bundle ?? current.is_bundle;
      let nextBundlePrice = body.bundle_price ?? current.bundle_price;
      let partner =
        db.products.find((p) => p.id === body.bundle_partner_id) ||
        db.products.find((p) => p.image_key === 'wortel') ||
        db.products.find((p) => p.id !== product.id && p.status === 'SEGAR') ||
        product;
      let bundleName = current.bundle_name;

      let replyText = '';
      let quantNote = '';

      if (body.message && body.message.trim().length > 0) {
        const msg = body.message.trim();
        const lower = msg.toLowerCase();

        run.discussions.push({
          id: `msg-op-${Date.now()}`,
          role: 'operator',
          text: msg,
          timestamp: now,
        });

        // Parse bundle / paket sop request (PRD Scenario 2!)
        const priceMatch = msg.match(/(?:rp\.?\s*)?(\d{1,3}(?:[.,]\d{3})+|\d{4,6})/i);
        const pctMatch = msg.match(/(\d{1,2})\s*%/);

        if (lower.includes('paket') || lower.includes('bundl') || lower.includes('gabung') || lower.includes('sop')) {
          nextBundle = true;
          if (lower.includes('wortel')) {
            partner = db.products.find((p) => p.image_key === 'wortel') || partner;
          } else if (lower.includes('bayam')) {
            partner = db.products.find((p) => p.image_key === 'bayam') || partner;
          } else if (lower.includes('paprika')) {
            partner = db.products.find((p) => p.image_key === 'paprika') || partner;
          }
          if (priceMatch) {
            nextBundlePrice = Number(priceMatch[1].replace(/[.,]/g, ''));
          }
          bundleName = lower.includes('sop')
            ? `Paket Sop Hemat (${product.name} + ${partner.name})`
            : `Paket Masak Hemat (${product.name} + ${partner.name})`;
        } else if (pctMatch) {
          nextBundle = false;
          nextDiscount = Number(pctMatch[1]);
        }

        const updated = computeRemProposal(product, nextDiscount, {
          enabled: nextBundle,
          partnerProduct: partner,
          customBundlePrice: nextBundlePrice,
          bundleName,
        });
        run.proposed_payload = updated;

        if (updated.is_bundle && updated.bundle_price && updated.bundle_cost !== undefined && updated.bundle_profit_per_pack !== undefined) {
          const safe = updated.bundle_profit_per_pack > 0;
          replyText = safe
            ? `Hasil hitung ulang Python Quant Engine untuk ${updated.bundle_name} seharga ${formatIdr(updated.bundle_price)}/paket (0,5 kg ${product.name} + 0,5 kg ${partner.name}): total HPP + kemasan ${formatIdr(updated.bundle_cost)}, sehingga masih untung bersih ${formatIdr(updated.bundle_profit_per_pack)}/paket. Draf keputusan sudah diperbarui ke mode Bundling.`
            : `Peringatan Python Quant Engine: harga ${formatIdr(updated.bundle_price)} berada di bawah total modal paket (${formatIdr(updated.bundle_cost)}). Disarankan menaikkan harga minimal ke ${formatIdr(updated.bundle_cost + 2000)} agar tidak rugi.`;
          quantNote = `HPP Paket ${formatIdr(updated.bundle_cost)} | Harga ${formatIdr(updated.bundle_price)} | Laba/Paket ${formatIdr(updated.bundle_profit_per_pack)}`;
        } else {
          replyText = `Python Quant Engine menghitung ulang diskon ${updated.discount_pct}% menjadi ${formatIdr(updated.proposed_price)}/kg (batas maksimal aman ${updated.max_safe_discount_pct}%). Laba bersih tersisa ${formatIdr(updated.projected_margin_per_kg)}/kg dengan nilai diselamatkan ${formatIdr(updated.value_rescued)}.`;
          quantNote = `Floor ${formatIdr(updated.floor_price_per_kg)}/kg | Harga ${formatIdr(updated.proposed_price)}/kg | Margin +${formatIdr(updated.projected_margin_per_kg)}/kg`;
        }

        run.discussions.push({
          id: `msg-ag-${Date.now() + 1}`,
          role: 'agent',
          text: replyText,
          quant_note: quantNote,
          timestamp: new Date().toISOString(),
        });

        appendAudit({
          event_type: 'HITL_DISCUSS',
          actor: 'Pengelola <-> Raka Co-Pilot',
          mode: run.mode,
          summary: `Diskusi harga HITL untuk ${product.name}`,
          details: `Operator: "${msg}" -> ${quantNote}`,
        });
      } else {
        // Pure slider update
        run.proposed_payload = computeRemProposal(product, nextDiscount, {
          enabled: nextBundle,
          partnerProduct: partner,
          customBundlePrice: nextBundlePrice,
          bundleName,
        });
      }
    } else if (run.mode === 'MODE_GAS' && run.proposed_payload.mode === 'MODE_GAS') {
      const current = run.proposed_payload;
      let nextQty = body.po_qty_kg ?? current.recommended_qty_kg;
      let nextSupplierId = body.supplier_id ?? current.selected_supplier_id;

      if (body.message && body.message.trim().length > 0) {
        const msg = body.message.trim();
        const lower = msg.toLowerCase();
        run.discussions.push({
          id: `msg-op-${Date.now()}`,
          role: 'operator',
          text: msg,
          timestamp: now,
        });

        const qtyMatch = msg.match(/(\d{1,3})\s*kg/i);
        if (qtyMatch) nextQty = Number(qtyMatch[1]);
        if (lower.includes('cipanas')) nextSupplierId = 'sup-cipanas';
        if (lower.includes('lembang')) nextSupplierId = 'sup-lembang';
        if (lower.includes('dramaga')) nextSupplierId = 'sup-dramaga';

        const updated = computeGasProposal(
          product,
          db.suppliers,
          db.weather.rain_risk,
          db.weather.condition,
          nextQty,
          nextSupplierId
        );
        run.proposed_payload = updated;

        const quantNote = `PO ${updated.recommended_qty_kg} kg @ ${formatIdr(updated.unit_price)} = ${formatIdr(updated.total_po_cost)}`;
        run.discussions.push({
          id: `msg-ag-${Date.now() + 1}`,
          role: 'agent',
          text: `Draf PO diperbarui ke ${updated.selected_supplier_name} sejumlah ${updated.recommended_qty_kg} kg (${formatIdr(updated.unit_price)}/kg). Total nilai PO ${formatIdr(updated.total_po_cost)} dengan estimasi laba kotor penjualan ${formatIdr(updated.expected_gross_profit)}.`,
          quant_note: quantNote,
          timestamp: new Date().toISOString(),
        });

        appendAudit({
          event_type: 'HITL_DISCUSS',
          actor: 'Pengelola <-> Raka Co-Pilot',
          mode: run.mode,
          summary: `Penyesuaian draf PO ${product.name}`,
          details: `Operator: "${msg}" -> ${quantNote}`,
        });
      } else {
        run.proposed_payload = computeGasProposal(
          product,
          db.suppliers,
          db.weather.rain_risk,
          db.weather.condition,
          nextQty,
          nextSupplierId
        );
      }
    }

    run.updated_at = new Date().toISOString();
    return NextResponse.json({ ok: true, run });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Gagal memperbarui diskusi harga.' },
      { status: 500 }
    );
  }
}
