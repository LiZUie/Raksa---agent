'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowRight, ChevronDown } from 'lucide-react';
import { ScrollRevealLine, SmoothSectionReveal } from './KineticMotion';

type FaqCategory = 'all' | 'vision_iot' | 'pricing' | 'operations';

interface FaqItem {
  id: string;
  category: Exclude<FaqCategory, 'all'>;
  categoryLabel: string;
  question: string;
  answer: string;
}

const FAQ_CATEGORIES: { id: FaqCategory; label: string }[] = [
  { id: 'all', label: 'Semua' },
  { id: 'vision_iot', label: 'Pemindai & IoT' },
  { id: 'pricing', label: 'Harga & Margin' },
  { id: 'operations', label: 'Operasional & Data' },
];

const FAQ_ITEMS: FaqItem[] = [
  {
    id: 'faq-1',
    category: 'operations',
    categoryLabel: 'Operasional',
    question: 'Apa itu RAKSA dan jenis usaha apa yang cocok menggunakannya?',
    answer:
      'RAKSA adalah platform operasional untuk mengelola kesegaran hasil panen, kondisi ruang pendingin, strategi harga dinamis, dan pengadaan stok dalam satu dashboard. Cocok untuk toko sayur dan buah segar, ritel pangan, supermarket mini, gudang cold storage, hingga distributor hortikultura yang ingin menekan susut barang sambil menjaga margin penjualan.',
  },
  {
    id: 'faq-2',
    category: 'vision_iot',
    categoryLabel: 'Pemindai & IoT',
    question: 'Bagaimana cara kerja Pemindai Kesegaran untuk menilai kualitas komoditas?',
    answer:
      'Anda cukup memilih sampel atau mengunggah foto komoditas dari area penerimaan barang. Sistem akan mendeteksi area produk dengan bounding box, menghitung skor kesegaran 0–100, mengklasifikasikan statusnya (Segar, Mulai Layu, atau Kritis), dan memperbarui prioritas batch secara otomatis di dashboard.',
  },
  {
    id: 'faq-3',
    category: 'vision_iot',
    categoryLabel: 'Pemindai & IoT',
    question: 'Apakah ukuran dan posisi foto unggahan bisa disesuaikan di kotak pemindai?',
    answer:
      'Ya. Saat Anda mengunggah foto sendiri, tersedia kontrol mode Pas 100% atau Isi Penuh, slider zoom 40%–250% (juga mendukung scroll mouse), serta geser posisi (drag) agar seluruh objek sayur atau buah masuk utuh ke dalam area pemindaian sebelum tombol Pindai Area ditekan.',
  },
  {
    id: 'faq-4',
    category: 'vision_iot',
    categoryLabel: 'Pemindai & IoT',
    question: 'Bagaimana suhu dan kelembapan ruang pendingin memengaruhi umur simpan produk?',
    answer:
      'Sayur dan buah memiliki rentang simpan ideal pada suhu 2–10°C dan kelembapan 80–93% RH. Jika suhu naik terlalu tinggi, udara terlalu kering (< 80% RH sehingga memicu penguapan dan layu), atau terlalu lembap (> 93% RH sehingga berisiko jamur/kondensasi), sistem otomatis mempercepat faktor laju susut, memperbarui estimasi sisa hari simpan, serta menyesuaikan skor kesegaran batch di chiller terkait.',
  },
  {
    id: 'faq-5',
    category: 'pricing',
    categoryLabel: 'Harga & Margin',
    question: 'Apa perbedaan Mode REM dan Mode GAS pada Asisten Harga?',
    answer:
      'Mode REM aktif saat skor kesegaran komoditas menurun atau sisa daya simpan ≤ 2 hari. Fokusnya adalah penyelamatan stok melalui saran diskon aman atau Paket Masak Hemat sambil menahan restok agar barang tidak menumpuk. Sebaliknya, Mode GAS aktif saat produk masih segar namun stok berada di bawah batas aman atau ada potensi lonjakan permintaan akibat cuaca hujan, sehingga sistem merekomendasikan pengadaan ulang (PO) ke pemasok terbaik.',
  },
  {
    id: 'faq-6',
    category: 'pricing',
    categoryLabel: 'Harga & Margin',
    question: 'Apakah rekomendasi diskon bisa membuat harga jual turun di bawah modal (HPP)?',
    answer:
      'Tidak. Setiap rekomendasi harga dikunci pada batas harga dasar (floor price) yang dihitung secara deterministik dari HPP ditambah biaya operasional penanganan dan margin minimum positif. Anda juga selalu melihat batas diskon aman maksimal serta proyeksi margin per kilogram sebelum menyetujui perubahan.',
  },
  {
    id: 'faq-7',
    category: 'pricing',
    categoryLabel: 'Harga & Margin',
    question: 'Apakah sistem langsung mengubah harga etalase atau menerbitkan PO tanpa izin saya?',
    answer:
      'Tidak pernah. Semua rekomendasi berhenti di tahap persetujuan (Human-in-the-Loop). Anda tetap memegang kendali penuh untuk berdiskusi dengan asisten, menyesuaikan persentase diskon, mengubah harga paket hemat, atau memilih pemasok sebelum menekan Setujui. Jika ditolak, harga etalase dan stok tetap tidak berubah.',
  },
  {
    id: 'faq-8',
    category: 'pricing',
    categoryLabel: 'Harga & Margin',
    question: 'Bagaimana cara kerja fitur Paket Masak Hemat (Bundling)?',
    answer:
      'Ketika suatu komoditas mulai mendekati batas umur simpan, Anda dapat menggabungkannya dengan komoditas pendamping yang masih segar (misalnya paket sup atau tumis) dalam satu paket siap masak. Sistem menghitung total biaya bahan plus kemasan secara otomatis agar harga paket tetap menarik bagi pembeli sekaligus menghasilkan laba bersih yang sehat.',
  },
  {
    id: 'faq-9',
    category: 'operations',
    categoryLabel: 'Operasional',
    question: 'Bagaimana cara mengimpor daftar stok toko yang sudah saya miliki?',
    answer:
      'Buka menu Impor Data di dashboard, lalu unggah file CSV atau tempel tautan Google Sheets publik dengan kolom standar (nama, stok_kg, hpp, harga_jual, tanggal_masuk, umur_simpan_hari, ruang). Seluruh stok, modal, dan jadwal prioritas batch akan langsung tersinkronisasi tanpa perlu input manual satu per satu.',
  },
  {
    id: 'faq-10',
    category: 'operations',
    categoryLabel: 'Operasional',
    question: 'Bagaimana cara memantau cuaca real-time sesuai kota atau provinsi toko saya?',
    answer:
      'Klik dropdown domisili di pojok kanan atas pada Beranda maupun Dashboard, lalu cari atau pilih salah satu dari 40+ kota dan provinsi di seluruh Indonesia. Suhu udara, kelembapan, kondisi cuaca, serta potensi hujan akan diperbarui secara real-time untuk mendukung keputusan penyimpanan dan pengadaan stok.',
  },
];

export function FaqSection() {
  const [activeCategory, setActiveCategory] = useState<FaqCategory>('all');
  const [openId, setOpenId] = useState<string>(FAQ_ITEMS[0].id);

  const visibleItems =
    activeCategory === 'all'
      ? FAQ_ITEMS
      : FAQ_ITEMS.filter((item) => item.category === activeCategory);

  return (
    <section
      id="faq"
      aria-labelledby="faq-heading"
      className="scroll-mt-20 border-b border-[#262626] bg-[#191919] py-20 lg:py-24"
    >
      <div className="mx-auto max-w-[1360px] px-5 lg:px-8">
        <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-12 lg:gap-12">
          {/* Left Column: Editorial Heading + Filter + Support Card */}
          <div className="space-y-6 lg:sticky lg:top-24 lg:col-span-4">
            <div>
              <h2
                id="faq-heading"
                className="text-3xl font-bold tracking-[-0.025em] text-white sm:text-4xl"
              >
                <ScrollRevealLine delayMs={40}>Pertanyaan yang</ScrollRevealLine>
                <ScrollRevealLine delayMs={120}>sering diajukan.</ScrollRevealLine>
              </h2>
              <p className="mt-4 text-sm leading-relaxed text-[#98989A]">
                Temukan jawaban lengkap mengenai pemindaian kesegaran, pemantauan ruang pendingin,
                pengamanan margin, hingga pengelolaan etalase dan dokumen PO.
              </p>
            </div>

            {/* Category Filter Pills */}
            <div
              role="tablist"
              aria-label="Filter kategori pertanyaan"
              className="flex flex-wrap gap-2"
            >
              {FAQ_CATEGORIES.map((cat) => {
                const isSelected = activeCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    onClick={() => {
                      setActiveCategory(cat.id);
                      const firstMatch =
                        cat.id === 'all'
                          ? FAQ_ITEMS[0]
                          : FAQ_ITEMS.find((i) => i.category === cat.id);
                      if (firstMatch) setOpenId(firstMatch.id);
                    }}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                      isSelected
                        ? 'border-[#9EFF00] bg-[#1D2912] text-[#9EFF00]'
                        : 'border-[#262626] bg-[#1F1F1F] text-[#98989A] hover:border-[#3A3A3A] hover:text-white'
                    }`}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>

            {/* Compact Action Card */}
            <div className="rounded-2xl border border-[#262626] bg-[#1F1F1F] p-5">
              <p className="text-sm font-semibold text-white">Ingin mencoba alurnya langsung?</p>
              <p className="mt-1.5 text-xs leading-relaxed text-[#98989A]">
                Uji pemindaian foto, ubah suhu &amp; kelembapan chiller, lalu lihat simulasi harga
                langsung di Command Center.
              </p>
              <Link
                href="/dashboard"
                className="btn-tactile group mt-4 inline-flex h-10 items-center gap-2 rounded-lg bg-[#9EFF00] px-4 text-xs font-semibold text-[#191919] transition-colors hover:bg-[#B1FF33]"
              >
                <span>Buka Dashboard</span>
                <ArrowRight
                  className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </Link>
            </div>
          </div>

          {/* Right Column: Clean Non-Overlapping Accordion List */}
          <div className="space-y-3 lg:col-span-8">
            {visibleItems.map((item, idx) => {
              const isOpen = openId === item.id;
              return (
                <SmoothSectionReveal key={item.id} delayMs={Math.min(idx * 45, 240)} variant="rise">
                  <div
                    className={`overflow-hidden rounded-2xl border transition-colors duration-200 ${
                      isOpen
                        ? 'border-[#3A3A3A] bg-[#1F1F1F]'
                        : 'border-[#262626] bg-[#1F1F1F]/90 hover:border-[#333333]'
                    }`}
                  >
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      aria-controls={`${item.id}-panel`}
                      onClick={() => setOpenId(isOpen ? '' : item.id)}
                      className="flex w-full items-start justify-between gap-4 px-5 py-4.5 text-left sm:px-6"
                    >
                      <div className="min-w-0 space-y-1.5">
                        <span className="inline-block rounded-md border border-[#2E2E2E] bg-[#191919] px-2 py-0.5 font-mono-data text-[10px] font-semibold text-[#C5FF66]">
                          {item.categoryLabel}
                        </span>
                        <h3 className="text-[15px] leading-snug font-semibold text-white sm:text-base">
                          {item.question}
                        </h3>
                      </div>

                      <span
                        className={`mt-1 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                          isOpen
                            ? 'border-[#9EFF00]/50 bg-[#1D2912] text-[#9EFF00]'
                            : 'border-[#2E2E2E] bg-[#191919] text-[#98989A]'
                        }`}
                      >
                        <ChevronDown
                          className={`h-4 w-4 transition-transform duration-250 ease-out ${
                            isOpen ? 'rotate-180' : ''
                          }`}
                          aria-hidden="true"
                        />
                      </span>
                    </button>

                    <div
                      id={`${item.id}-panel`}
                      className={`grid transition-[grid-template-rows,opacity] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                        isOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                      }`}
                    >
                      <div className="overflow-hidden">
                        <div className="border-t border-[#262626] px-5 pt-3.5 pb-5 sm:px-6">
                          <p className="text-sm leading-relaxed text-[#E6E6E6]">{item.answer}</p>
                        </div>
                      </div>
                    </div>
                  </div>
                </SmoothSectionReveal>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
