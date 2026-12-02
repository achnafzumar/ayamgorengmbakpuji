import { useMemo, useState } from 'react';
import { CheckCircle2, Clock, Lock, LogIn, Receipt, Search, XCircle } from 'lucide-react';
import type { Pelanggan, Pesanan } from '../types/database';
import { formatDateId, formatRupiah } from '../services/warungApi';

interface TrackOrderViewProps {
  pesanan: Pesanan[];
  loggedInCustomer: Pelanggan | null;
  initialOrderId?: string;
  onReorder: (order: Pesanan) => void;
  onOpenCustomer: (phone: string) => void;
  onNavigateAuth: () => void;
}

export function TrackOrderView({
  pesanan,
  loggedInCustomer,
  initialOrderId = '',
  onReorder,
  onOpenCustomer,
  onNavigateAuth,
}: TrackOrderViewProps) {
  const [query, setQuery] = useState(initialOrderId);

  const ownOrders = useMemo(() => {
    if (!loggedInCustomer) return [];
    return pesanan.filter(
      (p) => p.id_pelanggan === loggedInCustomer.id_pelanggan || p.no_hp_pelanggan === loggedInCustomer.no_hp
    );
  }, [pesanan, loggedInCustomer]);

  const filteredOrders = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return ownOrders;
    return ownOrders.filter(
      (p) =>
        p.id_pesanan.toLowerCase().includes(q) ||
        p.items.some((i) => (i.nama_menu ?? '').toLowerCase().includes(q)) ||
        (p.catatan ?? '').toLowerCase().includes(q)
    );
  }, [ownOrders, query]);

  const statusMeta = (status: Pesanan['status_pesanan']) => {
    if (status === 'Selesai') {
      return {
        label: 'Selesai Disajikan',
        color: 'text-[#165B33] bg-[#165B33]/10',
        Icon: CheckCircle2,
      };
    }
    if (status === 'Batal') {
      return {
        label: 'Dibatalkan',
        color: 'text-red-700 bg-red-50',
        Icon: XCircle,
      };
    }
    return {
      label: 'Sedang Diproses Dapur',
      color: 'text-[#B45309] bg-[#D97706]/12',
      Icon: Clock,
    };
  };

  if (!loggedInCustomer) {
    return (
      <div className="max-w-lg mx-auto px-6 py-16">
        <div className="rounded-2xl border border-black/8 bg-white p-10 text-center space-y-4">
          <div className="w-12 h-12 rounded-xl bg-[#165B33]/10 text-[#165B33] mx-auto flex items-center justify-center">
            <Lock className="w-6 h-6" />
          </div>
          <h1 className="font-display font-bold text-xl text-[#18181B]">Lacak Pesanan Anda</h1>
          <p className="text-sm text-[#52525B] leading-relaxed">
            Untuk menjaga privasi pelanggan, Anda hanya dapat melacak pesanan milik Anda sendiri. Silakan masuk atau daftar akun terlebih dahulu.
          </p>
          <button
            type="button"
            onClick={onNavigateAuth}
            className="px-5 py-2.5 rounded-xl bg-[#165B33] hover:bg-[#104426] text-white text-sm font-display font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
          >
            <LogIn className="w-4 h-4" />
            <span>Masuk / Daftar Akun</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-6 py-10 space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#165B33]">Pelacakan Real-Time · {loggedInCustomer.nama_pelanggan}</p>
          <h1 className="font-display font-bold text-2xl sm:text-3xl text-[#18181B] mt-1">
            Lacak Status Pesanan Saya
          </h1>
          <p className="text-sm text-[#52525B] mt-1">
            Menampilkan riwayat dan status pesanan akun Anda ({loggedInCustomer.no_hp}).
          </p>
        </div>

        <div className="relative w-full md:w-80">
          <Search className="w-4 h-4 text-[#52525B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Cari ID pesanan saya atau menu..."
            className="w-full pl-10 pr-4 py-2.5 text-sm rounded-xl border border-black/15 bg-white focus:outline-none focus:ring-2 focus:ring-[#165B33]/25 focus:border-[#165B33]"
          />
        </div>
      </div>

      {/* Quick recent IDs (own orders only) */}
      {ownOrders.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="text-[#52525B]">Pesanan Saya:</span>
          {ownOrders.slice(0, 5).map((p) => (
            <button
              key={p.id_pesanan}
              type="button"
              onClick={() => setQuery(p.id_pesanan)}
              className={`px-2.5 py-1 rounded-md font-mono transition-colors cursor-pointer ${
                query.toUpperCase() === p.id_pesanan
                  ? 'bg-[#18181B] text-white'
                  : 'bg-[#EFEAE1] text-[#18181B] hover:bg-[#E4DDD1]'
              }`}
            >
              {p.id_pesanan}
            </button>
          ))}
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="text-[#165B33] hover:underline ml-1 cursor-pointer"
            >
              Tampilkan Semua
            </button>
          )}
        </div>
      )}

      {filteredOrders.length === 0 ? (
        <div className="rounded-2xl border border-black/8 bg-white p-12 text-center">
          <Receipt className="w-8 h-8 text-[#52525B] mx-auto mb-3" />
          <p className="font-display font-semibold text-base text-[#18181B]">Pesanan tidak ditemukan</p>
          <p className="text-sm text-[#52525B] mt-1">Pastikan ID Pesanan atau nomor HP yang Anda masukkan sudah benar.</p>
        </div>
      ) : (
        <div className="space-y-5">
          {filteredOrders.map((order) => {
            const st = statusMeta(order.status_pesanan);
            const StatusIcon = st.Icon;

            return (
              <div key={order.id_pesanan} className="rounded-2xl border border-black/8 bg-white overflow-hidden">
                {/* Order Header */}
                <div className="px-6 py-4 border-b border-black/8 flex flex-wrap items-center justify-between gap-4 bg-[#FAF8F5]">
                  <div className="flex flex-wrap items-center gap-3 text-sm">
                    <span className="font-mono font-bold text-[#18181B]">{order.id_pesanan}</span>
                    <span className="text-[#52525B]" aria-hidden="true">·</span>
                    <span className="text-[#52525B] font-mono text-xs">{formatDateId(order.tanggal_pesan)}</span>
                    <span className="text-[#52525B]" aria-hidden="true">·</span>
                    <span className="text-xs font-medium text-[#18181B]">{order.tipe_pesanan}</span>
                  </div>

                  <div className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-semibold ${st.color}`}>
                    <StatusIcon className="w-3.5 h-3.5" />
                    <span>{st.label}</span>
                  </div>
                </div>

                {/* Order Details */}
                <div className="p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <div className="lg:col-span-7">
                    <h3 className="text-xs font-medium text-[#52525B] mb-3">Rincian Item Pesanan</h3>
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-black/8 text-left text-xs text-[#52525B]">
                          <th className="pb-2 font-medium">Menu</th>
                          <th className="pb-2 font-medium text-right">Qty</th>
                          <th className="pb-2 font-medium text-right">Harga</th>
                          <th className="pb-2 font-medium text-right">Subtotal</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-black/6">
                        {order.items.map((item) => (
                          <tr key={item.id_detail}>
                            <td className="py-2.5 text-[#18181B] font-medium">{item.nama_menu}</td>
                            <td className="py-2.5 text-right font-mono tabular-nums text-[#52525B]">{item.jumlah}</td>
                            <td className="py-2.5 text-right font-mono tabular-nums text-[#52525B]">
                              {formatRupiah(item.harga_satuan)}
                            </td>
                            <td className="py-2.5 text-right font-mono tabular-nums font-medium text-[#18181B]">
                              {formatRupiah(item.subtotal)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <div className="lg:col-span-5 lg:border-l lg:border-black/8 lg:pl-6 flex flex-col justify-between gap-4">
                    <div className="space-y-3 text-sm">
                      <div>
                        <p className="text-xs text-[#52525B]">Pelanggan</p>
                        <button
                          type="button"
                          onClick={() => onOpenCustomer(order.no_hp_pelanggan ?? '')}
                          className="font-display font-semibold text-[#165B33] hover:underline mt-0.5 text-left cursor-pointer"
                        >
                          {order.nama_pelanggan}
                        </button>
                        <p className="text-xs text-[#52525B] font-mono tabular-nums">{order.no_hp_pelanggan}</p>
                        {order.alamat_pelanggan && (
                          <p className="text-xs text-[#52525B] mt-0.5">{order.alamat_pelanggan}</p>
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-3 pt-2 border-t border-black/8">
                        <div>
                          <p className="text-xs text-[#52525B]">Dilayani Oleh</p>
                          <p className="text-xs font-medium text-[#18181B] mt-0.5">
                            {order.nama_karyawan} · {order.jabatan_karyawan}
                          </p>
                        </div>
                        <div>
                          <p className="text-xs text-[#52525B]">Pembayaran</p>
                          <p className="text-xs font-medium text-[#18181B] mt-0.5">
                            {order.pembayaran?.metode_bayar ?? '-'} · {order.pembayaran?.status_bayar ?? '-'}
                          </p>
                        </div>
                      </div>

                      {order.catatan && (
                        <p className="text-xs text-[#52525B] bg-[#FAF8F5] rounded-lg px-3 py-2">
                          Catatan: {order.catatan}
                        </p>
                      )}
                    </div>

                    <div className="pt-3 border-t border-black/8 flex items-center justify-between">
                      <div>
                        <p className="text-xs text-[#52525B]">Total Bayar</p>
                        <p className="font-mono font-bold text-lg tabular-nums text-[#18181B]">
                          {formatRupiah(order.pembayaran?.jumlah_bayar ?? order.total_tagihan)}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => onReorder(order)}
                        className="px-4 py-2 rounded-lg border border-black/15 bg-[#FAF8F5] hover:bg-[#F3EFE8] text-xs font-display font-semibold text-[#18181B] transition-colors cursor-pointer whitespace-nowrap"
                      >
                        Pesan Ulang
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
