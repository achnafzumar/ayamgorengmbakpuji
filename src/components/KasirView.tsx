import { useMemo, useState } from 'react';
import { Minus, Plus, Search, ShoppingBag } from 'lucide-react';
import type { CartItem, Karyawan, KategoriMenu, MenuItem } from '../types/database';
import { formatRupiah } from '../services/warungApi';
import { MenuVisual } from './MenuVisual';

interface KasirViewProps {
  kategori: KategoriMenu[];
  menu: MenuItem[];
  karyawan: Karyawan[];
  servedBy: string;
  onServedByChange: (id: string) => void;
  cart: CartItem[];
  onAddToCart: (item: MenuItem) => void;
  onUpdateQty: (idMenu: string, delta: number) => void;
  onCheckout: () => void;
}

export function KasirView({ kategori, menu, karyawan, servedBy, onServedByChange, cart, onAddToCart, onUpdateQty, onCheckout }: KasirViewProps) {
  const [kat, setKat] = useState('ALL');
  const [q, setQ] = useState('');

  const list = useMemo(() => {
    const s = q.trim().toLowerCase();
    return menu.filter(
      (m) => (kat === 'ALL' || m.id_kategori === kat) && (!s || m.nama_menu.toLowerCase().includes(s))
    );
  }, [menu, kat, q]);

  const total = cart.reduce((a, c) => a + c.menu.harga * c.jumlah, 0);
  const count = cart.reduce((a, c) => a + c.jumlah, 0);

  return (
    <div className="max-w-7xl mx-auto px-6 py-6 grid lg:grid-cols-[1fr_340px] gap-6 items-start">
      <section aria-label="Daftar menu">
        <div className="flex flex-wrap items-center gap-3 mb-4">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#52525B]" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Cari menu…"
              aria-label="Cari menu"
              className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-black/15 bg-white text-sm"
            />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {[{ id_kategori: 'ALL', nama_kategori: 'Semua' }, ...kategori].map((k) => (
              <button
                key={k.id_kategori}
                type="button"
                aria-pressed={kat === k.id_kategori}
                onClick={() => setKat(k.id_kategori)}
                className={`px-3.5 py-2 rounded-xl text-sm font-medium cursor-pointer ${
                  kat === k.id_kategori ? 'bg-[#165B33] text-white' : 'bg-white border border-black/12 text-[#52525B]'
                }`}
              >
                {k.nama_kategori}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-4">
          {list.map((m) => {
            const ada = m.status_stok === 'Tersedia';
            return (
              <button
                key={m.id_menu}
                type="button"
                disabled={!ada}
                onClick={() => onAddToCart(m)}
                className="text-left rounded-2xl bg-white border border-black/10 overflow-hidden hover:border-[#165B33] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                <div className="aspect-[4/3] bg-[#F3EFE8]">
                  <MenuVisual item={m} />
                </div>
                <div className="p-3">
                  <p className="font-display font-semibold text-sm leading-snug">{m.nama_menu}</p>
                  <p className="text-sm font-mono tabular-nums text-[#165B33] mt-1">{formatRupiah(m.harga)}</p>
                  {!ada && <p className="text-xs text-red-700 mt-1">Habis</p>}
                </div>
              </button>
            );
          })}
          {list.length === 0 && <p className="col-span-full text-sm text-[#52525B]">Menu tidak ditemukan.</p>}
        </div>
      </section>

      <aside className="lg:sticky lg:top-20 rounded-2xl bg-white border border-black/10 p-5" aria-label="Pesanan saat ini">
        <h2 className="font-display font-bold text-base flex items-center gap-2">
          <ShoppingBag className="w-4 h-4 text-[#165B33]" /> Pesanan saat ini
        </h2>
        {cart.length === 0 ? (
          <p className="text-sm text-[#52525B] mt-3">Belum ada item. Ketuk menu di sebelah kiri untuk menambahkan.</p>
        ) : (
          <ul className="mt-3 divide-y divide-black/8">
            {cart.map((c) => (
              <li key={c.menu.id_menu} className="py-2.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium truncate">{c.menu.nama_menu}</p>
                  <p className="text-xs font-mono tabular-nums text-[#52525B]">{formatRupiah(c.menu.harga * c.jumlah)}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button type="button" aria-label="Kurangi" onClick={() => onUpdateQty(c.menu.id_menu, -1)} className="w-8 h-8 rounded-lg border border-black/15 flex items-center justify-center cursor-pointer">
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="w-5 text-center text-sm font-mono tabular-nums">{c.jumlah}</span>
                  <button type="button" aria-label="Tambah" onClick={() => onUpdateQty(c.menu.id_menu, 1)} className="w-8 h-8 rounded-lg border border-black/15 flex items-center justify-center cursor-pointer">
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-4">
          <label htmlFor="kasir-dilayani-oleh" className="block text-xs font-medium text-[#52525B] mb-1.5">
            Dilayani oleh
          </label>
          <select
            id="kasir-dilayani-oleh"
            value={servedBy}
            onChange={(e) => onServedByChange(e.target.value)}
            className="w-full px-3 py-2 text-sm rounded-xl border border-black/15 bg-[#FAF8F5] focus:outline-none focus:ring-2 focus:ring-[#165B33]/30 focus:border-[#165B33]"
          >
            <option value="">Pilih karyawan…</option>
            {karyawan.map((k) => (
              <option key={k.id_karyawan} value={k.id_karyawan}>
                {k.nama_karyawan}
              </option>
            ))}
          </select>
        </div>
        <div className="mt-4 pt-4 border-t border-black/10 flex items-center justify-between">
          <span className="text-sm text-[#52525B]">{count} item</span>
          <span className="font-display font-bold font-mono tabular-nums">{formatRupiah(total)}</span>
        </div>
        <button
          type="button"
          disabled={cart.length === 0 || !servedBy}
          onClick={onCheckout}
          className="mt-4 w-full py-3 rounded-xl bg-[#D97706] hover:bg-[#B45309] disabled:opacity-45 disabled:cursor-not-allowed text-white text-sm font-display font-semibold cursor-pointer"
        >
          Catat Pesanan
        </button>
      </aside>
    </div>
  );
}
