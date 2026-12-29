import { NextResponse } from 'next/server';
import { appendAudit, getDb } from '@/lib/store';
import { formatIdr } from '@/lib/quant-engine';

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      items: Array<{ product_id: string; qty: number }>;
    };
    const db = getDb();
    if (!body.items || body.items.length === 0) {
      return NextResponse.json({ ok: false, error: 'Keranjang masih kosong.' }, { status: 400 });
    }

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
      { ok: false, error: err instanceof Error ? err.message : 'Checkout simulasi gagal.' },
      { status: 500 }
    );
  }
}
