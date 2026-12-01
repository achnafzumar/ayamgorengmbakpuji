import { useMemo, useState } from 'react';
import { ArrowRight, Minus, Plus, Search } from 'lucide-react';
import type { CartItem, KategoriMenu, MenuItem } from '../types/database';
import { formatRupiah } from '../services/warungApi';
import { MenuVisual } from './MenuVisual';

interface StorefrontViewProps {
  kategori: KategoriMenu[];
  menu: MenuItem[];
  cart: CartItem[];
  onAddToCart: (item: MenuItem) => void;
  onUpdateQty: (idMenu: string, delta: number) => void;
  onNavigate: (view: 'track' | 'loyalty' | 'strategy' | 'admin') => void;
}

export function StorefrontView({
  kategori,
  menu,
  cart,
  onAddToCart,
  onUpdateQty,
  onNavigate,
}: StorefrontViewProps) {
  const [selectedKategori, setSelectedKategori] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const filteredMenu = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return menu.filter((m) => {
      const catOk = selectedKategori === 'ALL' || m.id_kategori === selectedKategori;
      const searchOk =
        !q ||
        m.nama_menu.toLowerCase().includes(q) ||
        (m.nama_kategori ?? '').toLowerCase().includes(q) ||
        m.deskripsi.toLowerCase().includes(q);
      return catOk && searchOk;
    });
  }, [menu, selectedKategori, searchQuery]);

  const cartQtyMap = useMemo(() => new Map(cart.map((c) => [c.menu.id_menu, c.jumlah])), [cart]);

  const scrollToCatalog = () => {
    document.getElementById('katalog-menu')?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="space-y-16 pb-16">
      {/* Hero Section: 2-Column Balanced Split */}
      <section className="max-w-6xl mx-auto px-6 pt-8 md:pt-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center py-2">
            <p className="text-sm font-medium text-[#165B33] mb-3">
              Warung Penyet Lamongan Mbak Puji · Semarang
            </p>
            <h1 className="font-display font-bold text-3xl sm:text-4xl lg:text-[2.75rem] leading-[1.15] tracking-tight text-[#18181B] [text-wrap:balance]">
              Ayam &amp; Lele Penyet Hangat, Terhubung Real-Time dari Meja ke Dapur.
            </h1>
            <p className="text-base text-[#52525B] leading-relaxed mt-5 max-w-xl">
              Pesan hidangan penyetan khas Lamongan untuk makan di tempat, bawa pulang, atau antar area Semarang.
              Stok menu dan status pesanan dapur diperbarui langsung tanpa jeda.
            </p>
            <div className="flex flex-wrap items-center gap-4 mt-8">
              <button
                type="button"
                onClick={scrollToCatalog}
                className="px-6 py-3 rounded-xl bg-[#D97706] hover:bg-[#B45309] text-white font-display font-semibold text-sm transition-colors inline-flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>Lihat Menu &amp; Pesan</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('track')}
                className="px-4 py-3 rounded-xl border border-black/15 bg-white hover:bg-[#F3EFE8] text-[#18181B] font-display font-medium text-sm transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Lacak Status Pesanan
              </button>
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="relative rounded-2xl overflow-hidden border border-black/8 bg-[#18181B] aspect-[16/10] lg:h-full">
              <img
                src="/assets/images/hero_warung_penyet_1796133130614.jpg"
                alt="Sajian Ayam Goreng dan Pecel Lele Penyet Mbak Puji"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent p-6">
                <p className="text-xs text-white/80">Sajian Andalan Malam Ini</p>
                <p className="font-display font-semibold text-base text-white mt-0.5">
                  Pecel Lele, Ayam Goreng Kremes &amp; Bebek Goreng Sambal Terasi
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* 4-Column Operational Info Strip below Hero */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-8 pt-8 border-t border-black/10">
          <div>
            <p className="text-xs text-[#52525B]">Jam Operasional</p>
            <p className="font-display font-semibold text-sm text-[#18181B] mt-1 font-mono tabular-nums">
              16.00 – 23.30 WIB
            </p>
          </div>
          <div>
            <p className="text-xs text-[#52525B]">Jenis Layanan</p>
            <p className="font-display font-semibold text-sm text-[#18181B] mt-1">
              Makan di Tempat · Bungkus · Antar
            </p>
          </div>
          <div>
            <p className="text-xs text-[#52525B]">Metode Pembayaran</p>
            <p className="font-display font-semibold text-sm text-[#18181B] mt-1">
              Tunai · QRIS · Transfer
            </p>
          </div>
          <div>
            <p className="text-xs text-[#52525B]">Program Pelanggan</p>
            <button
              type="button"
              onClick={() => onNavigate('loyalty')}
              className="font-display font-semibold text-sm text-[#165B33] hover:underline mt-1 text-left cursor-pointer"
            >
              Cek Poin Loyalitas →
            </button>
          </div>
        </div>
      </section>

      {/* Menu Catalog Section */}
      <section id="katalog-menu" className="max-w-6xl mx-auto px-6 space-y-6">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div>
            <h2 className="font-display font-bold text-2xl sm:text-3xl text-[#18181B]">
              Daftar Menu Warung Mbak Puji
            </h2>
            <p className="text-sm text-[#52525B] mt-1">
              Harga transparan dan ketersediaan stok tersinkronisasi langsung dengan dapur.
            </p>
          </div>

          <div className="relative w-full md:w-72">
            <Search className="w-4 h-4 text-[#52525B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari ayam, lele, paket..."
              className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl border border-black/12 bg-white focus:outline-none focus:ring-2 focus:ring-[#165B33]/25 focus:border-[#165B33]"
            />
          </div>
        </div>

        {/* Category Filter Segmented Bar */}
        <div className="flex items-center gap-1.5 p-1 bg-[#EFEAE1] rounded-xl overflow-x-auto w-fit max-w-full">
          <button
            type="button"
            onClick={() => setSelectedKategori('ALL')}
            className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              selectedKategori === 'ALL' ? 'bg-white text-[#18181B] shadow-sm' : 'text-[#52525B] hover:text-[#18181B]'
            }`}
          >
            Semua Menu
          </button>
          {kategori.map((kat) => (
            <button
              key={kat.id_kategori}
              type="button"
              onClick={() => setSelectedKategori(kat.id_kategori)}
              className={`px-3.5 py-2 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectedKategori === kat.id_kategori
                  ? 'bg-white text-[#18181B] shadow-sm'
                  : 'text-[#52525B] hover:text-[#18181B]'
              }`}
            >
              {kat.nama_kategori}
            </button>
          ))}
        </div>

        {/* Uniform 3-column Menu Grid */}
        {filteredMenu.length === 0 ? (
          <div className="bg-white rounded-2xl border border-black/8 p-12 text-center">
            <p className="font-display font-semibold text-base text-[#18181B]">Menu tidak ditemukan</p>
            <p className="text-sm text-[#52525B] mt-1">Ubah kata kunci pencarian atau pilih kategori lain.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredMenu.map((item) => {
              const inCartQty = cartQtyMap.get(item.id_menu) ?? 0;
              const isAvailable = item.status_stok === 'Tersedia';

              return (
                <article
                  key={item.id_menu}
                  className={`group rounded-2xl border border-black/8 bg-white overflow-hidden flex flex-col transition-transform duration-150 hover:-translate-y-0.5 ${
                    !isAvailable ? 'opacity-75' : ''
                  }`}
                >
                  <div className="aspect-[4/3] w-full overflow-hidden bg-[#F3EFE8]">
                    <MenuVisual item={item} className="w-full h-full transition-transform duration-200 group-hover:scale-[1.02]" />
                  </div>

                  <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2 text-xs text-[#52525B]">
                        <span>{item.nama_kategori}</span>
                        <span aria-hidden="true">·</span>
                        <span className={isAvailable ? 'text-[#165B33] font-medium' : 'text-red-600 font-medium'}>
                          {item.status_stok}
                        </span>
                      </div>

                      <h3 className="font-display font-semibold text-base text-[#18181B] mt-1.5">
                        {item.nama_menu}
                      </h3>
                      <p className="text-sm text-[#52525B] mt-1 line-clamp-2 leading-relaxed">
                        {item.deskripsi || 'Disajikan hangat dengan sambal segar dan lalapan khas Lamongan.'}
                      </p>
                    </div>

                    <div className="flex items-center justify-between pt-3 border-t border-black/8">
                      <span className="font-mono font-semibold text-base tabular-nums text-[#18181B]">
                        {formatRupiah(item.harga)}
                      </span>

                      {!isAvailable ? (
                        <span className="text-xs font-medium text-[#52525B]">Stok Habis</span>
                      ) : inCartQty > 0 ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onUpdateQty(item.id_menu, -1)}
                            className="w-8 h-8 rounded-lg border border-black/15 bg-[#FAF8F5] flex items-center justify-center hover:bg-[#F3EFE8] transition-colors cursor-pointer"
                            aria-label={`Kurangi ${item.nama_menu}`}
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="w-6 text-center font-mono text-sm font-semibold tabular-nums">
                            {inCartQty}
                          </span>
                          <button
                            type="button"
                            onClick={() => onUpdateQty(item.id_menu, 1)}
                            className="w-8 h-8 rounded-lg bg-[#165B33] text-white flex items-center justify-center hover:bg-[#104426] transition-colors cursor-pointer"
                            aria-label={`Tambah ${item.nama_menu}`}
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onAddToCart(item)}
                          className="px-4 py-2 rounded-lg bg-[#165B33] hover:bg-[#104426] text-white text-xs font-display font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                        >
                          + Tambah
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Craft & Strategy Story Section */}
      <section className="max-w-6xl mx-auto px-6">
        <div className="rounded-2xl border border-black/8 bg-white p-8 md:p-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-3">
            <p className="text-xs font-medium text-[#165B33]">Sistem Informasi Manajemen Warung</p>
            <h2 className="font-display font-bold text-2xl text-[#18181B]">
              Dari Nota Kertas ke Pencatatan Terintegrasi
            </h2>
            <p className="text-sm text-[#52525B] leading-relaxed">
              Setiap pesanan pelanggan tercatat otomatis ke dalam tabel pesanan, detail transaksi, dan pembukuan pembayaran
              Tunai, QRIS, maupun Transfer—mengeliminasi selisih hitung sekaligus membantu warung menjaga harga tetap terjangkau.
            </p>
          </div>
          <div className="lg:col-span-5 flex flex-wrap lg:justify-end gap-3">
            <button
              type="button"
              onClick={() => onNavigate('strategy')}
              className="px-4 py-2.5 rounded-xl border border-black/15 bg-[#FAF8F5] hover:bg-[#F3EFE8] text-sm font-medium text-[#18181B] transition-colors cursor-pointer whitespace-nowrap"
            >
              Lihat ERD &amp; Strategi SIM
            </button>
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className="px-4 py-2.5 rounded-xl bg-[#18181B] hover:bg-black text-white text-sm font-medium transition-colors cursor-pointer whitespace-nowrap"
            >
              Masuk Dashboard Admin
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
