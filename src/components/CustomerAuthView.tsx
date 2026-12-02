import { useState } from 'react';
import { Award, Lock, LogIn, LogOut, MapPin, Phone, ShoppingBag, User, UserPlus } from 'lucide-react';
import type { Pelanggan } from '../types/database';
import { loginCustomer, registerCustomer } from '../services/warungApi';

interface CustomerAuthViewProps {
  customerSession: Pelanggan | null;
  onAuthenticated: (customer: Pelanggan) => void;
  onLogout: () => void;
  onNavigate: (view: 'menu' | 'loyalty' | 'admin') => void;
}

export function CustomerAuthView({
  customerSession,
  onAuthenticated,
  onLogout,
  onNavigate,
}: CustomerAuthViewProps) {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [nama, setNama] = useState('');
  const [noHp, setNoHp] = useState('');
  const [alamat, setAlamat] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  if (customerSession) {
    return (
      <div className="max-w-lg mx-auto px-6 py-12">
        <div className="rounded-2xl border border-black/10 bg-white p-8 space-y-6">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-1">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#165B33]/10 text-[#165B33] text-xs font-medium">
                <User className="w-3.5 h-3.5" />
                Akun Pembeli Aktif · {customerSession.id_pelanggan}
              </span>
              <h1 className="font-display font-bold text-2xl text-[#18181B] pt-1">
                {customerSession.nama_pelanggan}
              </h1>
            </div>
            <div className="text-right">
              <p className="text-xs text-[#52525B]">Poin Loyalitas</p>
              <p className="font-display font-bold text-2xl text-[#D97706] tabular-nums">
                {customerSession.poin_loyalitas}
              </p>
            </div>
          </div>

          <div className="rounded-xl bg-[#FAF8F5] border border-black/8 p-4 space-y-3 text-sm">
            <div className="flex items-center gap-2.5 text-[#18181B]">
              <Phone className="w-4 h-4 text-[#165B33] shrink-0" />
              <span className="font-mono">{customerSession.no_hp}</span>
            </div>
            <div className="flex items-start gap-2.5 text-[#52525B]">
              <MapPin className="w-4 h-4 text-[#165B33] shrink-0 mt-0.5" />
              <span>{customerSession.alamat}</span>
            </div>
          </div>

          <p className="text-xs text-[#52525B] leading-relaxed">
            Data nama, nomor HP, dan alamat Anda akan terisi otomatis saat melakukan checkout pesanan maupun melihat riwayat poin.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => onNavigate('menu')}
              className="py-2.5 px-4 rounded-xl bg-[#D97706] hover:bg-[#B45309] text-white font-display font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>Pesan Menu</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('loyalty')}
              className="py-2.5 px-4 rounded-xl bg-[#165B33] hover:bg-[#104426] text-white font-display font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Award className="w-4 h-4" />
              <span>Riwayat &amp; Poin</span>
            </button>
          </div>

          <button
            type="button"
            onClick={onLogout}
            className="w-full py-2.5 px-4 rounded-xl border border-black/15 bg-white hover:bg-[#F3EFE8] text-[#18181B] text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Keluar dari Akun</span>
          </button>

          <div className="pt-4 border-t border-black/8 text-center">
            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className="w-full py-2.5 px-4 rounded-xl bg-[#18181B] hover:bg-black text-white text-xs font-display font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" />
              <span>Masuk Dashboard Admin (PIN Toko)</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanNama = nama.trim();
    const cleanHp = noHp.trim();
    const cleanAlamat = alamat.trim();

    if (!cleanNama || !cleanHp || !cleanAlamat) {
      setError('Nama lengkap, nomor HP, dan alamat wajib diisi.');
      return;
    }

    setSubmitting(true);
    setError('');
    setSuccessMsg('');
    try {
      const customer =
        mode === 'register'
          ? await registerCustomer({ nama_pelanggan: cleanNama, no_hp: cleanHp, alamat: cleanAlamat })
          : await loginCustomer({ nama_pelanggan: cleanNama, no_hp: cleanHp, alamat: cleanAlamat });
      setSuccessMsg(
        mode === 'register'
          ? `Pendaftaran berhasil! Selamat datang, ${customer.nama_pelanggan}.`
          : `Berhasil masuk sebagai ${customer.nama_pelanggan}.`
      );
      onAuthenticated(customer);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memproses akun');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-lg mx-auto px-6 py-12">
      <div className="rounded-2xl border border-black/10 bg-white p-8 space-y-6">
        {/* Mode Switch Tabs */}
        <div className="grid grid-cols-2 gap-2 p-1 rounded-xl bg-[#FAF8F5] border border-black/8">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError('');
              setSuccessMsg('');
            }}
            className={`py-2.5 px-3 rounded-lg text-sm font-display font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
              mode === 'login' ? 'bg-[#165B33] text-white' : 'text-[#52525B] hover:text-[#18181B]'
            }`}
          >
            <LogIn className="w-4 h-4" />
            <span>Masuk (Login)</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError('');
              setSuccessMsg('');
            }}
            className={`py-2.5 px-3 rounded-lg text-sm font-display font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
              mode === 'register' ? 'bg-[#D97706] text-white' : 'text-[#52525B] hover:text-[#18181B]'
            }`}
          >
            <UserPlus className="w-4 h-4" />
            <span>Daftar Akun</span>
          </button>
        </div>

        <div className="space-y-1.5">
          <h1 className="font-display font-bold text-xl text-[#18181B]">
            {mode === 'login' ? 'Masuk Akun Pembeli' : 'Daftar Akun Pembeli Baru'}
          </h1>
          <p className="text-sm text-[#52525B] leading-relaxed">
            {mode === 'login'
              ? 'Masukkan nama, nomor HP terdaftar, dan alamat pengiriman/domisili Anda untuk masuk dan memesan.'
              : 'Lengkapi nama lengkap, nomor HP aktif, dan alamat Anda untuk mendaftar sebagai pelanggan Ayam Goreng Mbak Puji.'}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="auth-nama" className="block text-xs font-medium text-[#52525B] mb-1.5">
              Nama Lengkap <span className="text-red-600">*</span>
            </label>
            <input
              id="auth-nama"
              type="text"
              value={nama}
              onChange={(e) => setNama(e.target.value)}
              placeholder="Contoh: Budi Santoso"
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-black/15 bg-[#FAF8F5] focus:outline-none focus:ring-2 focus:ring-[#165B33]/25 focus:border-[#165B33]"
              required
            />
          </div>

          <div>
            <label htmlFor="auth-hp" className="block text-xs font-medium text-[#52525B] mb-1.5">
              Nomor HP / WhatsApp <span className="text-red-600">*</span>
            </label>
            <input
              id="auth-hp"
              type="tel"
              value={noHp}
              onChange={(e) => setNoHp(e.target.value)}
              placeholder="Contoh: 081234567801"
              className="w-full px-3.5 py-2.5 text-sm font-mono rounded-xl border border-black/15 bg-[#FAF8F5] focus:outline-none focus:ring-2 focus:ring-[#165B33]/25 focus:border-[#165B33]"
              required
            />
          </div>

          <div>
            <label htmlFor="auth-alamat" className="block text-xs font-medium text-[#52525B] mb-1.5">
              Alamat Lengkap <span className="text-red-600">*</span>
            </label>
            <textarea
              id="auth-alamat"
              rows={3}
              value={alamat}
              onChange={(e) => setAlamat(e.target.value)}
              placeholder="Contoh: Jl. Pandanaran No. 10, Semarang"
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-black/15 bg-[#FAF8F5] focus:outline-none focus:ring-2 focus:ring-[#165B33]/25 focus:border-[#165B33] resize-none"
              required
            />
          </div>

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
              {error}
            </div>
          )}

          {successMsg && (
            <div className="rounded-xl border border-[#165B33]/25 bg-[#165B33]/10 px-3.5 py-2.5 text-xs text-[#165B33] font-medium">
              {successMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className={`w-full py-3 px-4 rounded-xl text-white font-display font-semibold text-sm transition-colors inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 ${
              mode === 'register'
                ? 'bg-[#D97706] hover:bg-[#B45309]'
                : 'bg-[#165B33] hover:bg-[#104426]'
            }`}
          >
            {mode === 'register' ? <UserPlus className="w-4 h-4" /> : <LogIn className="w-4 h-4" />}
            <span>
              {submitting
                ? 'Memproses...'
                : mode === 'register'
                  ? 'Daftar & Masuk Sekarang'
                  : 'Masuk Akun'}
            </span>
          </button>
        </form>

        <div className="pt-4 border-t border-black/8 space-y-2 text-center">
          <p className="text-xs text-[#52525B]">Khusus Penjual / Karyawan Warung</p>
          <button
            type="button"
            onClick={() => onNavigate('admin')}
            className="w-full py-2.5 px-4 rounded-xl bg-[#18181B] hover:bg-black text-white text-xs font-display font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Masuk Dashboard Admin (PIN Toko)</span>
          </button>
        </div>
      </div>
    </div>
  );
}
