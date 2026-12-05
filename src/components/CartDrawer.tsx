import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import type { CartItem, Karyawan, MetodeBayar, Pelanggan, TipePesanan } from '../types/database';
import { createOrder, formatRupiah } from '../services/warungApi';
import { QrisCard } from './QrisCard';

interface CartDrawerProps {
  open: boolean;
  onClose: () => void;
  cart: CartItem[];
  karyawan: Karyawan[];
  servedBy: string;
  onServedByChange: (id: string) => void;
  pelangganList: Pelanggan[];
  loggedInCustomer?: Pelanggan | null;
  onUpdateQty: (idMenu: string, delta: number) => void;
  onClearCart: () => void;
  onOrderSuccess: (orderId: string) => void;
}

export function CartDrawer({
  open,
  onClose,
  cart,
  karyawan,
  servedBy,
  onServedByChange,
  pelangganList,
  loggedInCustomer,
  onUpdateQty,
  onClearCart,
  onOrderSuccess,
}: CartDrawerProps) {
  const [nama, setNama] = useState('');
  const [noHp, setNoHp] = useState('');
  const [alamat, setAlamat] = useState('');
  const [tipePesanan, setTipePesanan] = useState<TipePesanan>('Makan di tempat');
  const [nomorMeja, setNomorMeja] = useState('Meja 01');
  const [nomorPengambilan, setNomorPengambilan] = useState(() => `AMB-${100 + Math.floor(Math.random() * 900)}`);
  const [metodeBayar, setMetodeBayar] = useState<MetodeBayar>('Tunai');
  const [catatan, setCatatan] = useState('');
  const [tukarPoin, setTukarPoin] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const submitLock = useRef(false);
  const [error, setError] = useState('');

  const matchedCustomer = pelangganList.find((p) => p.no_hp === noHp.trim());
  const subtotal = cart.reduce((sum, item) => sum + item.menu.harga * item.jumlah, 0);
  const eligibleDiscount = Boolean(matchedCustomer && matchedCustomer.poin_loyalitas >= 10 && subtotal >= 10000);
  const discountAmount = tukarPoin && eligibleDiscount ? 5000 : 0;
  const finalTotal = Math.max(0, subtotal - discountAmount);

  useEffect(() => {
    if (loggedInCustomer) {
      setNama((prev) => prev || loggedInCustomer.nama_pelanggan);
      setNoHp((prev) => prev || loggedInCustomer.no_hp);
      setAlamat((prev) => prev || loggedInCustomer.alamat);
    }
  }, [loggedInCustomer]);

  useEffect(() => {
    if (matchedCustomer) {
      if (!nama) setNama(matchedCustomer.nama_pelanggan);
      if (!alamat && matchedCustomer.alamat) setAlamat(matchedCustomer.alamat);
    }
  }, [matchedCustomer, nama, alamat]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cart.length === 0 || submitLock.current) return;
    if (!servedBy) {
      setError('Pilih karyawan pada kolom "Dilayani oleh" terlebih dahulu.');
      return;
    }
    // Pelanggan yang tidak memberi nama/HP dicatat sebagai "Pelanggan Umum"
    const namaFinal = nama.trim() || 'Pelanggan Umum';
    const hpFinal = noHp.trim() || '0000000000';
    if (tipePesanan === 'Antar' && !alamat.trim()) {
      setError('Alamat pengantaran wajib diisi untuk pesanan Antar.');
      return;
    }

    const catatanParts: string[] = [];
    if (tipePesanan === 'Makan di tempat') {
      catatanParts.push(`Nomor Meja: ${nomorMeja}`);
    } else if (tipePesanan === 'Bawa pulang') {
      catatanParts.push(`Nomor Pengambilan: ${nomorPengambilan}`);
    }
    if (catatan.trim()) {
      catatanParts.push(catatan.trim());
    }

    const alamatPayload =
      tipePesanan === 'Antar'
        ? alamat.trim()
        : loggedInCustomer?.alamat || matchedCustomer?.alamat || (tipePesanan === 'Makan di tempat' ? nomorMeja : `Ambil di Warung (${nomorPengambilan})`);

    submitLock.current = true;
    setSubmitting(true);
    setError('');
    try {
      const result = await createOrder({
        nama_pelanggan: namaFinal,
        no_hp: hpFinal,
        alamat: alamatPayload,
        tipe_pesanan: tipePesanan,
        metode_bayar: metodeBayar,
        id_karyawan: servedBy,
        catatan: catatanParts.join(' · '),
        tukar_poin: tukarPoin && eligibleDiscount,
        items: cart.map((c) => ({ id_menu: c.menu.id_menu, jumlah: c.jumlah })),
      });
      onClearCart();
      setCatatan('');
      setTukarPoin(false);
      setNomorPengambilan(`AMB-${100 + Math.floor(Math.random() * 900)}`);
      onOrderSuccess(result.id_pesanan);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengirim pesanan');
    } finally {
      submitLock.current = false;
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/45 backdrop-blur-[2px]" role="dialog" aria-modal="true" aria-label="Keranjang Pesanan">
      <div className="w-full max-w-lg bg-[#FAF8F5] h-full flex flex-col border-l border-black/10 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 bg-white border-b border-black/10">
          <div className="flex items-center gap-2.5">
            <ShoppingBag className="w-5 h-5 text-[#165B33]" />
            <h2 className="font-display font-bold text-lg text-[#18181B]">Keranjang & Checkout</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-lg flex items-center justify-center text-[#52525B] hover:bg-[#F3EFE8] hover:text-[#18181B] transition-colors"
            aria-label="Tutup keranjang"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {cart.length === 0 ? (
            <div className="py-16 text-center">
              <div className="w-14 h-14 rounded-full bg-[#F3EFE8] mx-auto flex items-center justify-center mb-4">
                <ShoppingBag className="w-6 h-6 text-[#52525B]" />
              </div>
              <p className="font-display font-semibold text-base text-[#18181B]">Keranjang masih kosong</p>
              <p className="text-sm text-[#52525B] mt-1 max-w-xs mx-auto">
                Pilih Ayam Goreng, Pecel Lele, atau Paket Hemat dari katalog menu untuk mulai memesan.
              </p>
            </div>
          ) : (
            <form id="checkout-form" onSubmit={handleSubmit} className="space-y-6">
              {/* Itemized list */}
              <div className="bg-white rounded-xl border border-black/8 divide-y divide-black/8">
                {cart.map((item) => (
                  <div key={item.menu.id_menu} className="p-4 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className="font-display font-semibold text-sm text-[#18181B] truncate">{item.menu.nama_menu}</p>
                      <p className="text-xs font-mono tabular-nums text-[#52525B] mt-0.5">
                        {formatRupiah(item.menu.harga)} × {item.jumlah} ={' '}
                        <span className="text-[#18181B] font-semibold">
                          {formatRupiah(item.menu.harga * item.jumlah)}
                        </span>
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onUpdateQty(item.menu.id_menu, -1)}
                        className="w-8 h-8 rounded-lg border border-black/12 bg-[#FAF8F5] flex items-center justify-center hover:bg-[#F3EFE8] transition-colors"
                        aria-label={`Kurangi ${item.menu.nama_menu}`}
                      >
                        {item.jumlah === 1 ? <Trash2 className="w-3.5 h-3.5 text-red-600" /> : <Minus className="w-3.5 h-3.5" />}
                      </button>
                      <span className="w-7 text-center font-mono text-sm font-medium tabular-nums">
                        {item.jumlah}
                      </span>
                      <button
                        type="button"
                        onClick={() => onUpdateQty(item.menu.id_menu, 1)}
                        className="w-8 h-8 rounded-lg border border-black/12 bg-[#FAF8F5] flex items-center justify-center hover:bg-[#F3EFE8] transition-colors"
                        aria-label={`Tambah ${item.menu.nama_menu}`}
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Dilayani oleh */}
              <div>
                <label htmlFor="cart-dilayani-oleh" className="block text-sm font-medium text-[#18181B] mb-2">
                  Dilayani oleh
                </label>
                <select
                  id="cart-dilayani-oleh"
                  value={servedBy}
                  onChange={(e) => onServedByChange(e.target.value)}
                  required
                  className="w-full px-3 py-2.5 text-sm rounded-xl border border-black/15 bg-white focus:outline-none focus:ring-2 focus:ring-[#165B33]/30 focus:border-[#165B33]"
                >
                  <option value="">Pilih karyawan…</option>
                  {karyawan.map((k) => (
                    <option key={k.id_karyawan} value={k.id_karyawan}>
                      {k.nama_karyawan}
                    </option>
                  ))}
                </select>
              </div>

              {/* Service Type */}
              <div>
                <label className="block text-sm font-medium text-[#18181B] mb-2">Jenis Layanan</label>
                <div className="grid grid-cols-3 gap-2 p-1 bg-[#EFEAE1] rounded-xl">
                  {(['Makan di tempat', 'Bawa pulang', 'Antar'] as TipePesanan[]).map((tipe) => (
                    <button
                      key={tipe}
                      type="button"
                      onClick={() => setTipePesanan(tipe)}
                      className={`py-2 px-2.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                        tipePesanan === tipe
                          ? 'bg-white text-[#18181B] shadow-sm'
                          : 'text-[#52525B] hover:text-[#18181B]'
                      }`}
                    >
                      {tipe}
                    </button>
                  ))}
                </div>
              </div>

              {/* Customer Info */}
              <div className="bg-white rounded-xl border border-black/8 p-4 space-y-3.5">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-display font-semibold text-[#18181B]">Data Pelanggan</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-[#52525B] mb-1">No. HP / WhatsApp (untuk poin)</label>
                    <input
                      type="tel"
                      value={noHp}
                      onChange={(e) => setNoHp(e.target.value)}
                      placeholder="Kosongkan jika tidak ada"
                      className="w-full px-3 py-2 text-sm rounded-lg border border-black/15 bg-[#FAF8F5] focus:outline-none focus:ring-2 focus:ring-[#165B33]/30 focus:border-[#165B33]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#52525B] mb-1">Nama Pelanggan</label>
                    <input
                      type="text"
                      value={nama}
                      onChange={(e) => setNama(e.target.value)}
                      placeholder="Kosong = Pelanggan Umum"
                      className="w-full px-3 py-2 text-sm rounded-lg border border-black/15 bg-[#FAF8F5] focus:outline-none focus:ring-2 focus:ring-[#165B33]/30 focus:border-[#165B33]"
                    />
                  </div>
                </div>

                {matchedCustomer && (
                  <div className="flex items-center justify-between bg-[#165B33]/8 rounded-lg px-3 py-2 text-xs">
                    <div className="flex items-center gap-2 text-[#165B33] font-medium">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>
                        Pelanggan Terdaftar · {matchedCustomer.poin_loyalitas} poin loyalitas
                      </span>
                    </div>
                    {eligibleDiscount && (
                      <label className="flex items-center gap-1.5 cursor-pointer font-medium text-[#18181B]">
                        <input
                          type="checkbox"
                          checked={tukarPoin}
                          onChange={(e) => setTukarPoin(e.target.checked)}
                          className="accent-[#165B33]"
                        />
                        <span>Tukar 10 poin (-Rp 5.000)</span>
                      </label>
                    )}
                  </div>
                )}

                {tipePesanan === 'Makan di tempat' && (
                  <div>
                    <label className="block text-xs text-[#52525B] mb-1">Pilih Nomor Meja</label>
                    <select
                      value={nomorMeja}
                      onChange={(e) => setNomorMeja(e.target.value)}
                      className="w-full px-3 py-2 text-sm rounded-lg border border-black/15 bg-[#FAF8F5] focus:outline-none focus:ring-2 focus:ring-[#165B33]/30 focus:border-[#165B33]"
                    >
                      {Array.from({ length: 12 }, (_, idx) => {
                        const label = `Meja ${String(idx + 1).padStart(2, '0')}`;
                        return (
                          <option key={label} value={label}>
                            {label}
                          </option>
                        );
                      })}
                    </select>
                  </div>
                )}

                {tipePesanan === 'Bawa pulang' && (
                  <div className="rounded-xl border border-[#D97706]/30 bg-[#D97706]/8 p-3.5 space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-[#B45309]">Nomor Pengambilan Anda</span>
                      <span className="font-mono font-bold text-sm text-[#18181B] bg-white px-2.5 py-0.5 rounded-md border border-black/10">
                        {nomorPengambilan}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#52525B] leading-relaxed">
                      Tunjukkan nomor pengambilan ini kepada kasir untuk dicocokkan saat mengambil pesanan Anda.
                    </p>
                  </div>
                )}

                {tipePesanan === 'Antar' && (
                  <div>
                    <label className="block text-xs text-[#52525B] mb-1">Alamat Lengkap Pengantaran (Semarang)</label>
                    <input
                      type="text"
                      value={alamat}
                      onChange={(e) => setAlamat(e.target.value)}
                      placeholder="Contoh: Jl. Pandanaran No. 10, Semarang"
                      className="w-full px-3 py-2 text-sm rounded-lg border border-black/15 bg-[#FAF8F5] focus:outline-none focus:ring-2 focus:ring-[#165B33]/30 focus:border-[#165B33]"
                      required
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs text-[#52525B] mb-1">Catatan Dapur (Opsional)</label>
                  <input
                    type="text"
                    value={catatan}
                    onChange={(e) => setCatatan(e.target.value)}
                    placeholder="Contoh: Sambal dipisah, dada goreng kering"
                    className="w-full px-3 py-2 text-sm rounded-lg border border-black/15 bg-[#FAF8F5] focus:outline-none focus:ring-2 focus:ring-[#165B33]/30 focus:border-[#165B33]"
                  />
                </div>
              </div>

              {/* Payment Method */}
              <div className="space-y-3">
                <label className="block text-sm font-medium text-[#18181B]">Metode Pembayaran</label>
                <div className="grid grid-cols-3 gap-2 p-1 bg-[#EFEAE1] rounded-xl">
                  {(['Tunai', 'QRIS', 'Transfer'] as MetodeBayar[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setMetodeBayar(m)}
                      className={`py-2 px-3 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                        metodeBayar === m ? 'bg-white text-[#18181B] shadow-sm' : 'text-[#52525B] hover:text-[#18181B]'
                      }`}
                    >
                      {m}
                    </button>
                  ))}
                </div>

                {metodeBayar === 'QRIS' && <QrisCard amount={finalTotal} />}

                {metodeBayar === 'Transfer' && (
                  <div className="rounded-xl border border-black/10 bg-white p-4 text-sm space-y-1">
                    <p className="font-display font-semibold text-[#18181B]">Transfer Bank BRI · Warung Mbak Puji</p>
                    <p className="font-mono tabular-nums text-[#165B33] font-semibold">1234-01-009876-53-1</p>
                    <p className="text-xs text-[#52525B]">
                      a.n. Puji Rahayu · Nominal tepat <span className="font-mono font-semibold">{formatRupiah(finalTotal)}</span>
                    </p>
                  </div>
                )}
              </div>

              {error && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
                  {error}
                </div>
              )}
            </form>
          )}
        </div>

        {/* Footer */}
        {cart.length > 0 && (
          <div className="px-6 py-4 bg-white border-t border-black/10 space-y-3">
            <div className="space-y-1 text-sm">
              <div className="flex justify-between text-[#52525B]">
                <span>Subtotal Menu</span>
                <span className="font-mono tabular-nums">{formatRupiah(subtotal)}</span>
              </div>
              {discountAmount > 0 && (
                <div className="flex justify-between text-[#165B33] font-medium">
                  <span>Potongan Poin Loyalitas</span>
                  <span className="font-mono tabular-nums">- {formatRupiah(discountAmount)}</span>
                </div>
              )}
              <div className="flex justify-between font-display font-bold text-base text-[#18181B] pt-1 border-t border-black/8">
                <span>Total Tagihan</span>
                <span className="font-mono tabular-nums">{formatRupiah(finalTotal)}</span>
              </div>
            </div>
            <button
              type="submit"
              form="checkout-form"
              disabled={submitting}
              className="w-full py-3 px-5 rounded-xl bg-[#D97706] hover:bg-[#B45309] disabled:opacity-60 text-white font-display font-semibold text-sm transition-colors cursor-pointer"
            >
              {submitting ? 'Memproses Pesanan...' : `Kirim Pesanan · ${formatRupiah(finalTotal)}`}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
