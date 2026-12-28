'use client';

import React, { useState } from 'react';
import { Check, Minus, Plus, ShoppingBag, Tag } from 'lucide-react';
import { formatIdr } from '@/lib/quant-engine';
import { ProduceThumb } from './RaksaBrand';
import type { CartItem, Product } from '@/lib/types';

interface Props {
  products: Product[];
  onCheckoutComplete: (updatedProducts: Product[], message: string) => void;
}

export function StorefrontLive({ products, onCheckoutComplete }: Props) {
  const [cart, setCart] = useState<CartItem[]>([]);
  const [checkingOut, setCheckingOut] = useState(false);
  const [receipt, setReceipt] = useState<{
    orderId: string;
    totalPaid: number;
    totalSaved: number;
  } | null>(null);

  function addToCart(product: Product) {
    setReceipt(null);
    setCart((prev) => {
      const existing = prev.find((c) => c.product.id === product.id);
      if (existing) {
        return prev.map((c) =>
          c.product.id === product.id
            ? { ...c, product, qty: Math.min(product.stock_kg, c.qty + 1) }
            : c
        );
      }
      return [...prev, { product, qty: 1 }];
    });
  }

  function updateQty(productId: string, delta: number) {
    setCart((prev) =>
      prev
        .map((c) => (c.product.id === productId ? { ...c, qty: c.qty + delta } : c))
        .filter((c) => c.qty > 0)
    );
  }

  const syncedCart = cart
    .map((c) => {
      const live = products.find((p) => p.id === c.product.id);
      return live ? { product: live, qty: c.qty } : null;
    })
    .filter((x): x is CartItem => x !== null);

  const totalPaid = syncedCart.reduce((s, c) => s + c.product.active_price * c.qty, 0);
  const totalSaved = syncedCart.reduce(
    (s, c) => s + Math.max(0, c.product.normal_price - c.product.active_price) * c.qty,
    0
  );

  async function handleCheckout() {
    if (syncedCart.length === 0) return;
    setCheckingOut(true);
    try {
      const res = await fetch('/api/storefront/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: syncedCart.map((c) => ({ product_id: c.product.id, qty: c.qty })),
        }),
      });
      const data = await res.json();
      if (data.ok) {
        setReceipt({
          orderId: data.order_id,
          totalPaid: data.total_paid,
          totalSaved: data.total_saved,
        });
        setCart([]);
        onCheckoutComplete(
          data.products,
          `Checkout simulasi ${data.order_id} berhasil (${formatIdr(data.total_paid)}).`
        );
      }
    } finally {
      setCheckingOut(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-white">Etalase Toko Live</h3>
          <p className="mt-0.5 text-xs text-[#98989A]">
            Harga dan label promo berubah otomatis hanya setelah Approve ditekan di HITL Gate.
          </p>
        </div>
        <span className="rounded-md border border-[#333333] bg-[#262626] px-2.5 py-1 font-mono-data text-[11px] font-semibold text-[#C5FF66]">
          {products.length} SKU aktif
        </span>
      </div>

      {/* Binance-Style Clean Product Ledger */}
      <div className="divide-y divide-[#262626] overflow-hidden rounded-xl border border-[#262626] bg-[#191919]">
        {products.map((p) => (
          <div
            key={p.id}
            className="flex flex-wrap items-center justify-between gap-3 px-3.5 py-3 transition-colors duration-150 hover:bg-[#222222]"
          >
            <div className="flex min-w-0 flex-1 items-center gap-3">
              <ProduceThumb kind={p.image_key} size={46} />
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="truncate text-sm font-semibold text-white">{p.name}</span>
                  {p.promo_active && p.promo_label && (
                    <span className="inline-flex items-center gap-1 rounded bg-[#9EFF00] px-1.5 py-0.5 font-mono-data text-[10px] font-bold text-[#191919]">
                      <Tag className="h-2.5 w-2.5" aria-hidden="true" />
                      {p.promo_label}
                    </span>
                  )}
                  {p.restock_blocked && (
                    <span className="rounded border border-[#FF5C5C]/25 bg-[#2E1616] px-1.5 py-0.5 font-mono-data text-[10px] font-semibold text-[#FF5C5C]">
                      RESTOCK_BLOCKED
                    </span>
                  )}
                  {p.po_issued && (
                    <span className="rounded border border-[#9EFF00]/25 bg-[#1D2912] px-1.5 py-0.5 font-mono-data text-[10px] font-semibold text-[#9EFF00]">
                      PO_ISSUED
                    </span>
                  )}
                </div>

                {p.bundle_items && p.bundle_items.length > 0 ? (
                  <p className="mt-0.5 text-xs text-[#98989A]">
                    Isi paket: {p.bundle_items.join(' + ')}
                  </p>
                ) : (
                  <p className="mt-0.5 font-mono-data text-[11px] text-[#98989A]">
                    Stok {p.stock_kg} kg · Skor {p.freshness_score}/100 · Sisa {p.remaining_days} hr
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-3">
              <div className="text-right tabular-nums">
                {p.promo_active && p.active_price < p.normal_price && (
                  <span className="block font-mono-data text-[11px] text-[#656567] line-through">
                    {formatIdr(p.normal_price)}
                  </span>
                )}
                <span className="font-mono-data text-sm font-bold text-white">
                  {formatIdr(p.active_price)}
                  <span className="text-[11px] font-normal text-[#98989A]">
                    {p.category === 'Paket Hemat' ? '/pkt' : '/kg'}
                  </span>
                </span>
              </div>

              <button
                type="button"
                disabled={p.stock_kg <= 0}
                onClick={() => addToCart(p)}
                className="btn-tactile inline-flex h-8 items-center gap-1 rounded-lg border border-[#333333] bg-[#262626] px-2.5 text-xs font-medium text-[#E6E6E6] hover:border-[#9EFF00] hover:text-[#9EFF00] disabled:opacity-40"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Keranjang
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Live Simulated Cart & Checkout */}
      {syncedCart.length > 0 && (
        <div className="rounded-xl border border-[#333333] bg-[#191919] p-4">
          <div className="mb-3 flex items-center justify-between border-b border-[#262626] pb-2.5">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-white">
              <ShoppingBag className="h-4 w-4 text-[#9EFF00]" aria-hidden="true" />
              Keranjang Belanja Simulasi ({syncedCart.reduce((s, c) => s + c.qty, 0)} item)
            </span>
            {totalSaved > 0 && (
              <span className="font-mono-data text-xs font-semibold text-[#9EFF00]">
                Hemat promo {formatIdr(totalSaved)}
              </span>
            )}
          </div>

          <div className="space-y-2.5">
            {syncedCart.map((c) => (
              <div key={c.product.id} className="flex items-center justify-between text-xs">
                <span className="font-medium text-[#E6E6E6]">{c.product.name}</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    aria-label={`Kurangi ${c.product.name}`}
                    onClick={() => updateQty(c.product.id, -1)}
                    className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[#333333] bg-[#262626] text-[#E6E6E6] hover:border-[#4C4C4D]"
                  >
                    <Minus className="h-3 w-3" aria-hidden="true" />
                  </button>
                  <span className="w-6 text-center font-mono-data font-bold text-white">
                    {c.qty}
                  </span>
                  <button
                    type="button"
                    aria-label={`Tambah ${c.product.name}`}
                    onClick={() => updateQty(c.product.id, 1)}
                    className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[#333333] bg-[#262626] text-[#E6E6E6] hover:border-[#4C4C4D]"
                  >
                    <Plus className="h-3 w-3" aria-hidden="true" />
                  </button>
                  <span className="w-24 text-right font-mono-data font-semibold text-white">
                    {formatIdr(c.product.active_price * c.qty)}
                  </span>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-3.5 flex items-center justify-between border-t border-[#262626] pt-3">
            <div>
              <span className="block text-[11px] text-[#98989A]">Total Checkout Simulasi</span>
              <span className="font-mono-data text-base font-bold text-white">
                {formatIdr(totalPaid)}
              </span>
            </div>
            <button
              type="button"
              disabled={checkingOut}
              onClick={handleCheckout}
              className="btn-tactile h-9 rounded-lg bg-[#9EFF00] px-4 text-xs font-semibold text-[#191919] hover:bg-[#B1FF33] disabled:opacity-50"
            >
              {checkingOut ? 'Memproses...' : 'Uji Checkout Sekarang'}
            </button>
          </div>
        </div>
      )}

      {receipt && (
        <div
          role="status"
          className="flex items-center justify-between rounded-xl border border-[#9EFF00]/25 bg-[#1D2912]/70 px-4 py-3 text-xs text-[#D8FF99]"
        >
          <span className="inline-flex items-center gap-2 font-medium">
            <Check className="h-4 w-4 text-[#9EFF00]" aria-hidden="true" />
            Pesanan simulasi {receipt.orderId} selesai: {formatIdr(receipt.totalPaid)}
            {receipt.totalSaved > 0 ? ` (hemat ${formatIdr(receipt.totalSaved)})` : ''}.
          </span>
        </div>
      )}
    </div>
  );
}
