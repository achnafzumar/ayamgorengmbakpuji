import { useMemo, useState } from 'react';
import { Award, Repeat, Search, UserCheck } from 'lucide-react';
import type { Pelanggan, Pesanan } from '../types/database';
import { formatDateId, formatRupiah } from '../services/warungApi';

interface LoyaltyPortalViewProps {
  pelanggan: Pelanggan[];
  pesanan: Pesanan[];
  initialPhone?: string;
  onReorder: (order: Pesanan) => void;
  onTrackOrder: (orderId: string) => void;
}

export function LoyaltyPortalView({
  pelanggan,
  pesanan,
  initialPhone = '081234567801',
  onReorder,
  onTrackOrder,
}: LoyaltyPortalViewProps) {
  const [phoneInput, setPhoneInput] = useState(initialPhone);

  const selectedCustomer = useMemo(() => {
    const q = phoneInput.trim().toLowerCase();
    if (!q) return pelanggan[0] ?? null;
    return (
      pelanggan.find((p) => p.no_hp.toLowerCase().includes(q) || p.nama_pelanggan.toLowerCase().includes(q)) ?? null
    );
  }, [pelanggan, phoneInput]);

  const customerOrders = useMemo(() => {
    if (!selectedCustomer) return [];
    return pesanan.filter((p) => p.id_pelanggan === selectedCustomer.id_pelanggan);
  }, [pesanan, selectedCustomer]);

  const favoriteMenus = useMemo(() => {
    const map = new Map<string, { id_menu: string; nama_menu: string; totalQty: number }>();
    for (const o of customerOrders) {
      if (o.status_pesanan === 'Batal') continue;
      for (const item of o.items) {
        const cur = map.get(item.id_menu) ?? {
          id_menu: item.id_menu,
          nama_menu: item.nama_menu ?? item.id_menu,
          totalQty: 0,
        };
        cur.totalQty += item.jumlah;
        map.set(item.id_menu, cur);
      }
    }
    return Array.from(map.values()).sort((a, b) => b.totalQty - a.totalQty);
  }, [customerOrders]);

  return (
    <div className="max-w-5xl mx-auto px-6 py-10 space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#165B33]">Strategi Customer Intimacy · SIM 2</p>
          <h1 className="font-display font-bold text-2xl sm:text-3xl text-[#18181B] mt-1">
            Portal Pelanggan &amp; Poin Loyalitas
          </h1>
          <p className="text-sm text-[#52525B] mt-1">
            Mengenali pelanggan setia, riwayat menu favorit, dan poin diskon (10 poin = potongan Rp 5.000 saat checkout).
          </p>
        </div>

        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-[#52525B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={phoneInput}
            onChange={(e) => setPhoneInput(e.target.value)}
            placeholder="Cari No. HP atau Nama..."
            className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl border border-black/15 bg-white focus:outline-none focus:ring-2 focus:ring-[#165B33]/25 focus:border-[#165B33]"
          />
        </div>
      </div>

      {/* Quick Select Registered Customers */}
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="text-[#52525B]">Daftar Pelanggan:</span>
        {pelanggan.slice(0, 6).map((pl) => (
          <button
            key={pl.id_pelanggan}
            type="button"
            onClick={() => setPhoneInput(pl.no_hp)}
            className={`px-3 py-1.5 rounded-lg transition-colors cursor-pointer ${
              selectedCustomer?.id_pelanggan === pl.id_pelanggan
                ? 'bg-[#165B33] text-white font-medium'
                : 'bg-[#EFEAE1] text-[#18181B] hover:bg-[#E4DDD1]'
            }`}
          >
            {pl.nama_pelanggan}
          </button>
        ))}
      </div>

      {!selectedCustomer ? (
        <div className="rounded-2xl border border-black/8 bg-white p-12 text-center">
          <p className="font-display font-semibold text-base text-[#18181B]">Pelanggan belum terdaftar</p>
          <p className="text-sm text-[#52525B] mt-1">
            Nomor HP baru akan otomatis terdaftar sebagai member loyalitas saat Anda melakukan checkout pesanan pertama.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Customer Summary Strip */}
          <div className="rounded-2xl border border-black/8 bg-white p-6 grid grid-cols-1 md:grid-cols-4 gap-6 items-center">
            <div className="md:col-span-2">
              <div className="flex items-center gap-2 text-xs text-[#165B33] font-medium">
                <UserCheck className="w-4 h-4" />
                <span>
                  {(selectedCustomer.total_pesanan ?? 0) > 1 ? 'Pelanggan Setia (>1 Pesanan)' : 'Pelanggan Terdaftar'} ·{' '}
                  {selectedCustomer.id_pelanggan}
                </span>
              </div>
              <h2 className="font-display font-bold text-xl text-[#18181B] mt-1">
                {selectedCustomer.nama_pelanggan}
              </h2>
              <p className="text-xs text-[#52525B] mt-1 font-mono tabular-nums">
                {selectedCustomer.no_hp} · {selectedCustomer.alamat}
              </p>
            </div>

            <div className="md:border-l md:border-black/8 md:pl-6">
              <p className="text-xs text-[#52525B]">Poin Loyalitas</p>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="font-mono font-bold text-2xl tabular-nums text-[#D97706]">
                  {selectedCustomer.poin_loyalitas}
                </span>
                <span className="text-xs text-[#52525B]">poin</span>
              </div>
              <p className="text-xs text-[#165B33] mt-0.5">
                {selectedCustomer.poin_loyalitas >= 10
                  ? 'Siap tukar diskon Rp 5.000!'
                  : `Butuh ${10 - selectedCustomer.poin_loyalitas} poin lagi`}
              </p>
            </div>

            <div className="md:border-l md:border-black/8 md:pl-6">
              <p className="text-xs text-[#52525B]">Total Transaksi</p>
              <p className="font-mono font-bold text-2xl tabular-nums text-[#18181B] mt-1">
                {selectedCustomer.total_pesanan ?? 0}×
              </p>
              <p className="text-xs font-mono tabular-nums text-[#52525B] mt-0.5">
                {formatRupiah(selectedCustomer.total_belanja ?? 0)}
              </p>
            </div>
          </div>

          {/* Favorite Menus & Past Orders */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-4 rounded-2xl border border-black/8 bg-white p-6 space-y-4 h-fit">
              <div className="flex items-center gap-2">
                <Award className="w-4 h-4 text-[#D97706]" />
                <h3 className="font-display font-semibold text-base text-[#18181B]">Menu Favorit</h3>
              </div>
              {favoriteMenus.length === 0 ? (
                <p className="text-sm text-[#52525B]">Belum ada riwayat menu.</p>
              ) : (
                <div className="divide-y divide-black/8">
                  {favoriteMenus.map((fav, idx) => (
                    <div key={fav.id_menu} className="py-2.5 flex items-center justify-between text-sm">
                      <span className="text-[#18181B]">
                        <span className="font-mono text-xs text-[#52525B] mr-2">0{idx + 1}.</span>
                        {fav.nama_menu}
                      </span>
                      <span className="font-mono text-xs font-semibold tabular-nums text-[#165B33]">
                        {fav.totalQty} porsi
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="lg:col-span-8 rounded-2xl border border-black/8 bg-white p-6 space-y-4">
              <h3 className="font-display font-semibold text-base text-[#18181B]">Riwayat Pesanan Pelanggan</h3>
              <div className="divide-y divide-black/8">
                {customerOrders.map((order) => (
                  <div key={order.id_pesanan} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <div className="flex items-center gap-2 text-xs text-[#52525B]">
                        <button
                          type="button"
                          onClick={() => onTrackOrder(order.id_pesanan)}
                          className="font-mono font-bold text-[#18181B] hover:text-[#165B33] hover:underline cursor-pointer"
                        >
                          {order.id_pesanan}
                        </button>
                        <span aria-hidden="true">·</span>
                        <span>{formatDateId(order.tanggal_pesan)}</span>
                        <span aria-hidden="true">·</span>
                        <span>{order.tipe_pesanan}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-medium text-[#165B33]">{order.status_pesanan}</span>
                      </div>
                      <p className="text-sm text-[#18181B] mt-1">
                        {order.items.map((i) => `${i.nama_menu} (${i.jumlah}×)`).join(', ')}
                      </p>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-mono font-semibold text-sm tabular-nums text-[#18181B]">
                        {formatRupiah(order.pembayaran?.jumlah_bayar ?? order.total_tagihan)}
                      </span>
                      <button
                        type="button"
                        onClick={() => onReorder(order)}
                        className="px-3 py-1.5 rounded-lg bg-[#D97706] hover:bg-[#B45309] text-white text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <Repeat className="w-3.5 h-3.5" />
                        <span>Pesan Ulang</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
