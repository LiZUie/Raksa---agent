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
  computeNormalProposal,
  computeRemProposal,
  formatIdr,
  routeAgentMode,
} from '@/lib/quant-engine';
import { appendAudit, getDb, refreshLiveWeather } from '@/lib/store';
import type { AgentRun, ProposedPayload, TraceStep } from '@/lib/types';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const body = (await request.json()) as { product_id?: string };

  if (getBackendBaseUrl()) {
    try {
      const inv = await backendFetch<{ products: BackendProductRaw[] }>('/api/inventory/demo');
      const rawProd =
        inv.products.find((p) => p.id === body.product_id || p.sku === body.product_id) ||
        inv.products[0];
      if (!rawProd || !rawProd.batch_id) {
        return new Response(JSON.stringify({ ok: false, error: 'Batch produk tidak ditemukan.' }), {
          status: 404,
          headers: { 'Content-Type': 'application/json' },
        });
      }

      const bridge = getBridgeState();
      const draftRaw = await backendFetch<BackendAgentRunRaw>('/api/agent/draft', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          batch_id: rawProd.batch_id,
          vision_score: rawProd.vision_score,
          rain_mm_override: bridge.forceRain ? 15.0 : undefined,
        }),
      });

      const uiProd = mapBackendProduct(rawProd);
      const agentRun = buildFrontendAgentRun(draftRaw, uiProd);
      bridge.runs[agentRun.id] = agentRun;
      delete bridge.overrides[agentRun.id];

      const encoder = new TextEncoder();
      const stream = new ReadableStream({
        async start(controller) {
          for (const stepObj of agentRun.trace) {
            controller.enqueue(
              encoder.encode(`event: step\ndata: ${JSON.stringify(stepObj)}\n\n`)
            );
            await new Promise((r) => setTimeout(r, 120));
          }
          controller.enqueue(
            encoder.encode(`event: complete\ndata: ${JSON.stringify(agentRun)}\n\n`)
          );
          controller.close();
        },
      });

      return new Response(stream, {
        headers: {
          'Content-Type': 'text/event-stream; charset=utf-8',
          'Cache-Control': 'no-cache, no-transform',
          Connection: 'keep-alive',
        },
      });
    } catch (err) {
      return new Response(
        JSON.stringify({
          ok: false,
          error: err instanceof Error ? err.message : 'Gagal menjalankan agent di backend.',
        }),
        { status: 502, headers: { 'Content-Type': 'application/json' } }
      );
    }
  }

  const db = getDb();
  const product = db.products.find((p) => p.id === body.product_id) || db.products[0];
  const weather = await refreshLiveWeather(db.weather.rain_risk);
  const latestIot = db.iot_telemetry[db.iot_telemetry.length - 1];
  const mode = routeAgentMode(product, weather.rain_risk);

  const partner =
    db.products.find((p) => p.id !== product.id && p.status === 'SEGAR' && p.category !== 'Paket Hemat') ||
    db.products.find((p) => p.id !== product.id) ||
    product;

  let proposal: ProposedPayload;
  if (mode === 'MODE_REM') {
    proposal = computeRemProposal(product);
  } else if (mode === 'MODE_GAS') {
    proposal = computeGasProposal(product, db.suppliers, weather.rain_risk, weather.condition);
  } else {
    proposal = computeNormalProposal(product);
  }

  const encoder = new TextEncoder();
  const runId = `run-${Date.now()}`;
  const traceSteps: TraceStep[] = [];

  const stepsSpec: Array<{ node: string; title: string; detail: string; status: TraceStep['status'] }> = [
    {
      node: 'vision_ingest',
      title: '1. Baca Sinyal Vision & Mutu Batch',
      detail: `${product.name} (${product.batch_code}) skor ${product.freshness_score}/100, status ${product.status}, sisa ${product.remaining_days} hari.`,
      status: 'done',
    },
    {
      node: 'iot_weather_fusion',
      title: '2. Fusi Telemetri IoT & Cuaca Open-Meteo',
      detail: `${latestIot.bay}: ${latestIot.temperature_c}°C / ${latestIot.humidity_pct}% RH (laju susut ${latestIot.decay_multiplier}x). Cuaca ${weather.city}: ${weather.condition}.`,
      status: 'done',
    },
    {
      node: 'inventory_router',
      title: `3. Evaluasi Cabang Agen -> ${mode}`,
      detail:
        mode === 'MODE_REM'
          ? 'Sisa umur simpan <= 2 hari atau status MULAI_LAYU/KRITIS. Mengaktifkan Fresh-Rescue Shield & blokir restok.'
          : mode === 'MODE_GAS'
            ? `Stok ${product.stock_kg} kg mendekati/di bawah batas aman (${product.min_stock_kg} kg). Mengaktifkan Smart Procurement.`
            : 'Kualitas segar dan stok aman. Tidak perlu intervensi diskon atau PO darurat.',
      status: 'done',
    },
    {
      node: 'python_quant_engine',
      title: '4. Hitung Deterministik Python Quant Engine',
      detail:
        proposal.mode === 'MODE_REM'
          ? `Floor harga aman ${formatIdr(proposal.floor_price_per_kg)}/kg. Rekomendasi diskon ${proposal.discount_pct}% (${formatIdr(proposal.proposed_price)}/kg) menyelamatkan ${formatIdr(proposal.value_rescued)}.`
          : proposal.mode === 'MODE_GAS'
            ? `Pemasok terbaik: ${proposal.selected_supplier_name} (${formatIdr(proposal.unit_price)}/kg). Draf PO ${proposal.recommended_qty_kg} kg senilai ${formatIdr(proposal.total_po_cost)}.`
            : proposal.message,
      status: 'done',
    },
    {
      node: 'hitl_checkpoint',
      title:
        mode === 'NORMAL'
          ? '5. Selesai (Kondisi Normal)'
          : '5. Berhenti di HITL Approval Gate (PENDING_APPROVAL)',
      detail:
        mode === 'NORMAL'
          ? 'Stok tercatat aman di monitoring.'
          : `Menahan seluruh mutasi harga/PO sampai pengelola meninjau, berdiskusi, dan menekan Approve. Bahan pendamping bundling tersedia: ${partner.name}.`,
      status: mode === 'NORMAL' ? 'done' : 'paused',
    },
  ];

  const stream = new ReadableStream({
    async start(controller) {
      for (let i = 0; i < stepsSpec.length; i++) {
        const s = stepsSpec[i];
        const stepObj: TraceStep = {
          id: `step-${runId}-${i}`,
          node: s.node,
          title: s.title,
          detail: s.detail,
          status: s.status,
          timestamp: new Date().toISOString(),
        };
        traceSteps.push(stepObj);
        controller.enqueue(
          encoder.encode(`event: step\ndata: ${JSON.stringify(stepObj)}\n\n`)
        );
        await new Promise((r) => setTimeout(r, 220));
      }

      const now = new Date().toISOString();
      const agentRun: AgentRun = {
        id: runId,
        product_id: product.id,
        mode,
        state: mode === 'NORMAL' ? 'ANALYZED' : 'PENDING_APPROVAL',
        trace: traceSteps,
        proposed_payload: proposal,
        discussions: [
          {
            id: `msg-init-${runId}`,
            role: 'agent',
            text:
              proposal.mode === 'MODE_REM'
                ? `Mode REM aktif untuk ${product.name} (${product.batch_code}). Saya rekomendasikan diskon ${proposal.discount_pct}% menjadi ${formatIdr(proposal.proposed_price)}/kg agar tetap untung ${formatIdr(proposal.projected_margin_per_kg)}/kg di atas modal. Anda bisa geser slider atau tanyakan skenario paket hemat di sini.`
                : proposal.mode === 'MODE_GAS'
                  ? `Mode GAS aktif untuk ${product.name}. Pemasok terbaik adalah ${proposal.selected_supplier_name} (${formatIdr(proposal.unit_price)}/kg, jarak ${proposal.ranked_suppliers[0]?.distance_km} km). Draf PO ${proposal.recommended_qty_kg} kg siap ditinjau sebelum diterbitkan.`
                  : proposal.message,
            timestamp: now,
          },
        ],
        pdf_doc_id: null,
        telegram_log: null,
        created_at: now,
        updated_at: now,
      };

      db.agent_runs.unshift(agentRun);
      appendAudit({
        event_type: 'AGENT_RUN',
        actor: 'LangGraph Agent + Quant Engine',
        mode,
        summary: `Analisis ${product.name} masuk cabang ${mode} (${agentRun.state})`,
        details: traceSteps[3].detail,
      });

      controller.enqueue(
        encoder.encode(`event: complete\ndata: ${JSON.stringify(agentRun)}\n\n`)
      );
      controller.close();
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    },
  });
}
