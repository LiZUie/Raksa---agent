import { NextResponse } from 'next/server';
import {
  backendFetch,
  buildFrontendAgentRun,
  getBackendBaseUrl,
  getBridgeState,
  mapBackendProduct,
  type BackendAgentRunRaw,
  type BackendProductRaw,
} from '@/lib/backend-bridge';
import {
  computeGasProposal,
  computeRemProposal,
  formatIdr,
} from '@/lib/quant-engine';
import { appendAudit, getDb } from '@/lib/store';

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      run_id: string;
      message?: string;
      discount_pct?: number;
      enable_bundle?: boolean;
      bundle_price?: number;
      bundle_partner_id?: string;
      po_qty_kg?: number;
      supplier_id?: string;
    };

    if (getBackendBaseUrl()) {
      const bridge = getBridgeState();
      const [rawRun, inv] = await Promise.all([
        backendFetch<BackendAgentRunRaw>(`/api/agent/runs/${body.run_id}`),
        backendFetch<{ products: BackendProductRaw[] }>('/api/inventory/demo'),
      ]);

      if (rawRun.state !== 'PENDING_APPROVAL') {
        return NextResponse.json(
          { ok: false, error: 'Checkpoint ini sudah dieksekusi atau dibatalkan.' },
          { status: 400 }
        );
      }

      const rawProd =
        inv.products.find((p) => p.batch_id === rawRun.batch_id) || inv.products[0];
      const uiProd = mapBackendProduct(rawProd);
      const cachedRun = bridge.runs[body.run_id] || buildFrontendAgentRun(rawRun, uiProd);
      const discussions = [...cachedRun.discussions];
      const ov = { ...(bridge.overrides[body.run_id] || {}) };
      const now = new Date().toISOString();

      if (rawRun.mode === 'MODE_REM' && cachedRun.proposed_payload.mode === 'MODE_REM') {
        const cur = cachedRun.proposed_payload;
        let nextDiscount = body.discount_pct ?? ov.discount_pct ?? cur.discount_pct;
        let nextBundle = body.enable_bundle ?? ov.enable_bundle ?? cur.is_bundle;
        let nextBundlePrice = body.bundle_price ?? ov.bundle_price_idr ?? cur.bundle_price ?? 15000;
        let partnerRaw =
          inv.products.find((p) => p.id === body.bundle_partner_id) ||
          inv.products.find((p) => p.sku === ov.bundle_partner_sku) ||
          inv.products.find((p) => p.name.toLowerCase().includes('wortel')) ||
          inv.products.find((p) => p.id !== rawProd.id) ||
          rawProd;
        let bundleName = ov.bundle_name ?? cur.bundle_name;

        const msg = body.message?.trim();
        if (msg) {
          const lower = msg.toLowerCase();
          discussions.push({ id: `msg-op-${Date.now()}`, role: 'operator', text: msg, timestamp: now });
          const priceMatch = msg.match(/(?:rp\.?\s*)?(\d{1,3}(?:[.,]\d{3})+|\d{4,6})/i);
          const pctMatch = msg.match(/(\d{1,2})\s*%/);
          if (lower.includes('paket') || lower.includes('bundl') || lower.includes('gabung') || lower.includes('sop')) {
            nextBundle = true;
            if (lower.includes('wortel')) partnerRaw = inv.products.find((p) => p.name.toLowerCase().includes('wortel')) || partnerRaw;
            if (lower.includes('bayam')) partnerRaw = inv.products.find((p) => p.name.toLowerCase().includes('bayam')) || partnerRaw;
            if (priceMatch) nextBundlePrice = Number(priceMatch[1].replace(/[.,]/g, ''));
            bundleName = lower.includes('sop')
              ? `Paket Sop Hemat (${rawProd.name} + ${partnerRaw.name})`
              : `Paket Masak Hemat (${rawProd.name} + ${partnerRaw.name})`;
          } else if (pctMatch) {
            nextBundle = false;
            nextDiscount = Number(pctMatch[1]);
          }
        }

        const evalRes = await backendFetch<{
          rescue_plan?: {
            discount_pct: number;
            recommended_price_idr: number;
            break_even_price_idr: number;
            max_safe_discount_pct: number;
            estimated_net_profit_idr: number;
            recovered_cash_idr: number;
            loss_avoided_idr: number;
            within_safe_margin: boolean;
          };
        }>('/api/quant/evaluate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sku: rawProd.sku,
            hpp_idr: rawProd.hpp_idr,
            normal_price_idr: rawProd.normal_price_idr,
            stock_kg: rawProd.stock_kg,
            min_stock_kg: rawProd.min_stock_kg,
            base_shelf_life_days: rawProd.base_shelf_life_days,
            elapsed_hours: rawProd.elapsed_hours || 24,
            vision_score: rawProd.vision_score,
            target_discount_pct: nextDiscount,
          }),
        });

        let bundlePreview:
          | {
              bundle_name: string;
              partner_name: string;
              bundle_price: number;
              bundle_cost: number;
              bundle_profit_per_pack: number;
            }
          | undefined;

        if (nextBundle) {
          const bCheck = await backendFetch<{
            total_hpp_idr: number;
            break_even_bundle_idr: number;
            bundle_price_idr: number;
            net_profit_idr: number;
            margin_pct: number;
            is_profitable: boolean;
          }>('/api/quant/bundle-check', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              bundle_price_idr: nextBundlePrice,
              items: [
                { sku: rawProd.sku, name: rawProd.name, hpp_idr: rawProd.hpp_idr, qty_kg: 0.5 },
                { sku: partnerRaw.sku, name: partnerRaw.name, hpp_idr: partnerRaw.hpp_idr, qty_kg: 0.5 },
              ],
            }),
          });
          bundleName = bundleName || `Paket Masak Hemat (${rawProd.name} + ${partnerRaw.name})`;
          bundlePreview = {
            bundle_name: bundleName,
            partner_name: partnerRaw.name,
            bundle_price: bCheck.bundle_price_idr,
            bundle_cost: bCheck.break_even_bundle_idr,
            bundle_profit_per_pack: bCheck.net_profit_idr,
          };

          if (msg) {
            const summaryText = bCheck.is_profitable
              ? `Python Quant Engine menghitung ${bundleName} @ ${formatIdr(bCheck.bundle_price_idr)}/paket (HPP bahan + kemasan ${formatIdr(bCheck.break_even_bundle_idr)}): masih untung bersih ${formatIdr(bCheck.net_profit_idr)}/paket (margin ${bCheck.margin_pct}%).`
              : `Peringatan Python Quant Engine: harga ${formatIdr(bCheck.bundle_price_idr)} masih di bawah batas impas paket (${formatIdr(bCheck.break_even_bundle_idr)}). Naikkan di atas ${formatIdr(bCheck.break_even_bundle_idr)} agar aman.`;
            discussions.push({
              id: `msg-ag-${Date.now() + 1}`,
              role: 'agent',
              text: summaryText,
              quant_note: `Break-even ${formatIdr(bCheck.break_even_bundle_idr)} | Harga ${formatIdr(bCheck.bundle_price_idr)} | Laba/Paket ${formatIdr(bCheck.net_profit_idr)}`,
              timestamp: new Date().toISOString(),
            });
          }
        } else if (msg && evalRes.rescue_plan) {
          const rp = evalRes.rescue_plan;
          const marginPerKg = rp.recommended_price_idr - rp.break_even_price_idr;
          discussions.push({
            id: `msg-ag-${Date.now() + 1}`,
            role: 'agent',
            text: `Python Quant Engine menghitung ulang diskon ${rp.discount_pct}% menjadi ${formatIdr(rp.recommended_price_idr)}/kg (batas maksimal aman ${rp.max_safe_discount_pct}%). Laba bersih tersisa ${formatIdr(marginPerKg)}/kg.`,
            quant_note: `Floor ${formatIdr(rp.break_even_price_idr)}/kg | Harga ${formatIdr(rp.recommended_price_idr)}/kg | Margin +${formatIdr(marginPerKg)}/kg`,
            timestamp: new Date().toISOString(),
          });
        }

        ov.discount_pct = evalRes.rescue_plan?.discount_pct ?? nextDiscount;
        ov.enable_bundle = nextBundle;
        ov.bundle_name = bundleName;
        ov.bundle_price_idr = nextBundlePrice;
        ov.bundle_partner_sku = partnerRaw.sku;
        ov.bundle_partner_name = partnerRaw.name;
        ov.bundle_partner_hpp_idr = partnerRaw.hpp_idr;
        bridge.overrides[body.run_id] = ov;

        const updatedRun = buildFrontendAgentRun(rawRun, uiProd, {
          override: ov,
          discussionMessages: discussions,
          rescuePlanOverride: evalRes.rescue_plan,
          bundlePreview,
        });
        bridge.runs[body.run_id] = updatedRun;
        return NextResponse.json({ ok: true, run: updatedRun });
      }

      if (rawRun.mode === 'MODE_GAS' && cachedRun.proposed_payload.mode === 'MODE_GAS') {
        const cur = cachedRun.proposed_payload;
        let nextQty = body.po_qty_kg ?? ov.reorder_qty_kg ?? cur.recommended_qty_kg;
        let nextSupId = body.supplier_id ?? ov.supplier_id ?? cur.selected_supplier_id;
        const msg = body.message?.trim();

        if (msg) {
          const lower = msg.toLowerCase();
          discussions.push({ id: `msg-op-${Date.now()}`, role: 'operator', text: msg, timestamp: now });
          const qtyMatch = msg.match(/(\d{1,3})\s*kg/i);
          if (qtyMatch) nextQty = Number(qtyMatch[1]);
          if (lower.includes('cipanas')) nextSupId = 'sup-cipanas';
          if (lower.includes('lembang')) nextSupId = 'sup-lembang';
          if (lower.includes('dramaga')) nextSupId = 'sup-dramaga';
          if (lower.includes('puncak') || lower.includes('cisarua')) nextSupId = 'sup-puncak';
        }

        const evalRes = await backendFetch<{
          supplier_recommendations?: Array<{
            supplier_id: string;
            supplier_name: string;
            city: string;
            distance_km: number;
            unit_price_idr: number;
            score: number;
            order_qty_kg: number;
            total_po_idr: number;
          }>;
        }>('/api/quant/evaluate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sku: rawProd.sku,
            hpp_idr: rawProd.hpp_idr,
            normal_price_idr: rawProd.normal_price_idr,
            stock_kg: rawProd.stock_kg,
            min_stock_kg: rawProd.min_stock_kg,
            base_shelf_life_days: rawProd.base_shelf_life_days,
            elapsed_hours: rawProd.elapsed_hours || 6,
            vision_score: rawProd.vision_score,
            rain_mm: bridge.forceRain ? 15.0 : 0.0,
            reorder_qty_kg: nextQty,
          }),
        });

        ov.reorder_qty_kg = nextQty;
        ov.supplier_id = nextSupId;
        bridge.overrides[body.run_id] = ov;

        const updatedRun = buildFrontendAgentRun(rawRun, uiProd, {
          override: ov,
          discussionMessages: discussions,
          supplierRecsOverride: evalRes.supplier_recommendations,
        });
        if (msg && updatedRun.proposed_payload.mode === 'MODE_GAS') {
          const gp = updatedRun.proposed_payload;
          updatedRun.discussions.push({
            id: `msg-ag-${Date.now() + 1}`,
            role: 'agent',
            text: `Draf PO diperbarui ke ${gp.selected_supplier_name} sejumlah ${gp.recommended_qty_kg} kg (${formatIdr(gp.unit_price)}/kg). Total nilai PO ${formatIdr(gp.total_po_cost)}.`,
            quant_note: `PO ${gp.recommended_qty_kg} kg @ ${formatIdr(gp.unit_price)} = ${formatIdr(gp.total_po_cost)}`,
            timestamp: new Date().toISOString(),
          });
        }
        bridge.runs[body.run_id] = updatedRun;
        return NextResponse.json({ ok: true, run: updatedRun });
      }

      return NextResponse.json({ ok: true, run: cachedRun });
    }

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
