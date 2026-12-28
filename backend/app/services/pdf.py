from __future__ import annotations

import io
from datetime import datetime, timezone
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.pdfgen import canvas


def _fmt_idr(amount: int) -> str:
    return f"Rp{amount:,.0f}".replace(",", ".")


def _draw_header(pdf: canvas.Canvas, title: str, subtitle: str) -> float:
    width, height = A4
    pdf.setFillColor(colors.HexColor("#0B3B2B"))
    pdf.rect(0, height - 34 * mm, width, 34 * mm, fill=1, stroke=0)
    pdf.setFillColor(colors.HexColor("#86EFAC"))
    pdf.setFont("Helvetica-Bold", 9)
    pdf.drawString(18 * mm, height - 12 * mm, "RAKSA AI AGENT | TOKO TANI MANDIRI")
    pdf.setFillColor(colors.white)
    pdf.setFont("Helvetica-Bold", 17)
    pdf.drawString(18 * mm, height - 21 * mm, title)
    pdf.setFont("Helvetica", 9.5)
    pdf.drawString(18 * mm, height - 28 * mm, subtitle)
    return height - 46 * mm


def _draw_rows(pdf: canvas.Canvas, start_y: float, rows: list[tuple[str, str]]) -> float:
    y = start_y
    for label, value in rows:
        pdf.setFont("Helvetica-Bold", 10)
        pdf.setFillColor(colors.HexColor("#0F241D"))
        pdf.drawString(18 * mm, y, label)
        pdf.setFont("Helvetica", 10)
        pdf.setFillColor(colors.HexColor("#334155"))
        pdf.drawString(72 * mm, y, value)
        pdf.setStrokeColor(colors.HexColor("#E2E8F0"))
        pdf.line(18 * mm, y - 3 * mm, 192 * mm, y - 3 * mm)
        y -= 9.5 * mm
    return y


def build_purchase_order_pdf(
    run_id: str,
    sku: str,
    product_name: str,
    supplier_name: str,
    supplier_city: str,
    distance_km: float,
    order_qty_kg: float,
    unit_price_idr: int,
    total_po_idr: int,
) -> bytes:
    """Generate an official Purchase Order PDF for an approved Mode GAS decision."""
    buf = io.BytesIO()
    pdf = canvas.Canvas(buf, pagesize=A4)
    timestamp = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    y = _draw_header(
        pdf,
        "PURCHASE ORDER (PO) RESMI",
        f"Nomor Dokumen: PO-{run_id[:8].upper()}  |  Disetujui HITL: {timestamp}",
    )
    y = _draw_rows(
        pdf,
        y,
        [
            ("ID Eksekusi Agen", run_id),
            ("Pemasok Terpilih", f"{supplier_name} ({supplier_city})"),
            ("Jarak Pengiriman", f"{distance_km:.1f} km"),
            ("Produk & SKU", f"{product_name} ({sku})"),
            ("Jumlah Pesanan", f"{order_qty_kg:.1f} kg"),
            ("Harga Satuan", f"{_fmt_idr(unit_price_idr)} / kg"),
            ("Total Nilai PO", _fmt_idr(total_po_idr)),
            ("Status Persetujuan", "APPROVED BY OWNER (Human-in-the-Loop)"),
        ],
    )
    pdf.setFont("Helvetica-Oblique", 8.5)
    pdf.setFillColor(colors.HexColor("#475569"))
    pdf.drawString(18 * mm, max(24 * mm, y - 10 * mm), "Dokumen ini diterbitkan otomatis oleh RAKSA setelah persetujuan pengelola.")
    pdf.save()
    return buf.getvalue()


def build_fresh_rescue_pdf(
    run_id: str,
    sku: str,
    product_name: str,
    stock_kg: float,
    normal_price_idr: int,
    active_price_idr: int,
    break_even_idr: int,
    recovered_cash_idr: int,
    promo_label: str,
) -> bytes:
    """Generate an official Fresh-Rescue report PDF for an approved Mode REM decision."""
    buf = io.BytesIO()
    pdf = canvas.Canvas(buf, pagesize=A4)
    timestamp = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    y = _draw_header(
        pdf,
        "LAPORAN AKSI FRESH-RESCUE (MODE REM)",
        f"Nomor Dokumen: FR-{run_id[:8].upper()}  |  Disetujui HITL: {timestamp}",
    )
    y = _draw_rows(
        pdf,
        y,
        [
            ("ID Eksekusi Agen", run_id),
            ("Produk & SKU", f"{product_name} ({sku})"),
            ("Stok Diselamatkan", f"{stock_kg:.1f} kg (potensi food waste dicegah)"),
            ("Label Promo Aktif", promo_label),
            ("Harga Normal", f"{_fmt_idr(normal_price_idr)} / unit"),
            ("Harga Fresh-Rescue", f"{_fmt_idr(active_price_idr)} / unit"),
            ("Batas Aman Modal (HPP)", f"{_fmt_idr(break_even_idr)} / unit"),
            ("Proyeksi Kas Selamat", _fmt_idr(recovered_cash_idr)),
            ("Status Restock", "RESTOCK_BLOCKED (Dikunci otomatis di DB)"),
        ],
    )
    pdf.setFont("Helvetica-Oblique", 8.5)
    pdf.setFillColor(colors.HexColor("#475569"))
    pdf.drawString(18 * mm, max(24 * mm, y - 10 * mm), "Dokumen ini diterbitkan otomatis oleh RAKSA setelah persetujuan pengelola.")
    pdf.save()
    return buf.getvalue()
