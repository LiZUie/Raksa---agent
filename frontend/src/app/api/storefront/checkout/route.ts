import { NextResponse } from 'next/server';
import {
  backendFetch,
  getBackendBaseUrl,
  mapBackendProduct,
  type BackendProductRaw,
} from '@/lib/backend-bridge';
import { formatIdr } from '@/lib/quant-engine';
import { appendAudit, getDb } from '@/lib/store';

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      items: Array<{ product_id: string; qty: number }>;
    };

    if (!body.items || body.items.length === 0) {
      return NextResponse.json({ ok: false, error: 'Keranjang masih kosong.' }, { status: 400 });
    }

    if (getBackendBaseUrl()) {
      const inv = await backendFetch<{ products: BackendProductRaw[] }>('/api/inventory/demo');
      const checkoutItems = body.items
        .map((item) => {
          const prod = inv.products.find((p) => p.id === item.product_id || p.sku === item.product_id);
          if (!prod) return null;
          if (prod.is_bundle) {
            return { sku: prod.sku, qty_units: Math.max(1, Math.round(item.qty)) };
          }
          return { sku: prod.sku, qty_kg: Math.max(0.25, Number(item.qty)) };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);

      if (checkoutItems.length === 0) {
        return NextResponse.json({ ok: false, error: 'Produk checkout tidak ditemukan.' }, { status: 404 });
      }

      const co = await backendFetch<{
        receipt: { order_id: string; total_idr: number; total_savings_idr: number };
        products: BackendProductRaw[];
      }>('/api/storefront/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: checkoutItems }),
      });

      return NextResponse.json({
        ok: true,
        order_id: co.receipt.order_id,
        total_paid: co.receipt.total_idr,
        total_saved: co.receipt.total_savings_idr,
        products: (co.products || []).map((p) => mapBackendProduct(p)),
      });
    }

    const db = getDb();
    let totalPaid = 0;
    let totalSaved = 0;
    const summaryParts: string[] = [];

    for (const item of body.items) {
      const prod = db.products.find((p) => p.id === item.product_id);
      if (!prod) continue;
      const buyQty = Math.max(1, Math.min(prod.stock_kg, item.qty));
      totalPaid += prod.active_price * buyQty;
      totalSaved += Math.max(0, prod.normal_price - prod.active_price) * buyQty;
      prod.stock_kg = Math.max(0, Number((prod.stock_kg - buyQty).toFixed(1)));
      summaryParts.push(`${buyQty}x ${prod.name}`);
    }

    const orderId = `ORD-${Date.now().toString(36).toUpperCase()}`;
    appendAudit({
      event_type: 'CHECKOUT',
      actor: 'Simulasi Pelanggan Toko',
      summary: `Checkout ${orderId}: ${summaryParts.join(', ')}`,
      details: `Total bayar ${formatIdr(totalPaid)} (hemat promo ${formatIdr(totalSaved)}). Stok etalase langsung berkurang.`,
    });

    return NextResponse.json({
      ok: true,
      order_id: orderId,
      total_paid: totalPaid,
      total_saved: totalSaved,
      products: db.products,
    });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : 'Checkout gagal diproses.' },
      { status: 500 }
    );
  }
}
