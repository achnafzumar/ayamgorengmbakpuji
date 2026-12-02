import { useEffect, useState } from 'react';
import { KeyRound, Lock, ShieldCheck } from 'lucide-react';
import type { Karyawan } from '../types/database';
import { bootstrapStaffPins, fetchAuthStatus, verifyStaffPin } from '../services/warungApi';

interface AdminPinGateProps {
  onAuthenticated: (session: { token: string; employee: Karyawan }) => void;
}

export function AdminPinGate({ onAuthenticated }: AdminPinGateProps) {
  const [loading, setLoading] = useState(true);
  const [configured, setConfigured] = useState(true);
  const [defaultStaffId, setDefaultStaffId] = useState('KRY01');
  const [pin, setPin] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    fetchAuthStatus()
      .then((res) => {
        if (!active) return;
        setConfigured(res.configured);
        if (res.employees.length > 0) {
          const kasir = res.employees.find((e) => e.jabatan === 'Kasir') ?? res.employees[0];
          setDefaultStaffId(kasir.id_karyawan);
        }
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Gagal memuat status PIN toko');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{4,8}$/.test(pin.trim())) {
      setError('Masukkan PIN Toko berupa 4 hingga 8 digit angka.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      const session = configured
        ? await verifyStaffPin({ pin: pin.trim() })
        : await bootstrapStaffPins({ id_karyawan: defaultStaffId, pin: pin.trim(), apply_all: true });
      onAuthenticated(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Autentikasi PIN Toko gagal');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-md mx-auto px-6 py-16">
        <div className="rounded-2xl border border-black/8 bg-white p-8 space-y-4 animate-pulse">
          <div className="h-6 bg-[#EFEAE1] rounded w-2/3" />
          <div className="h-10 bg-[#EFEAE1] rounded" />
          <div className="h-10 bg-[#EFEAE1] rounded" />
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-md mx-auto px-6 py-12">
      <div className="rounded-2xl border border-black/10 bg-white p-8 space-y-6">
        <div className="space-y-2">
          <div className="w-11 h-11 rounded-xl bg-[#165B33]/10 text-[#165B33] flex items-center justify-center">
            {configured ? <Lock className="w-5 h-5" /> : <KeyRound className="w-5 h-5" />}
          </div>
          <h1 className="font-display font-bold text-xl text-[#18181B]">
            {configured ? 'Masuk Dashboard Toko' : 'Aktivasi PIN Toko Pertama Kali'}
          </h1>
          <p className="text-sm text-[#52525B] leading-relaxed">
            {configured
              ? 'Masukkan PIN Toko untuk mengakses Dashboard Admin, memverifikasi pesanan, dan mengelola menu.'
              : 'Belum ada PIN Toko yang diatur. Buat PIN Toko (4–8 digit) untuk mengunci dan membuka akses Dashboard Admin.'}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#52525B] mb-1.5">
              {configured ? 'PIN Toko (4–8 digit)' : 'Buat PIN Toko Baru (4–8 digit angka)'}
            </label>
            <input
              type="password"
              inputMode="numeric"
              maxLength={8}
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
              placeholder="••••••"
              className="w-full px-3.5 py-2.5 text-base font-mono tracking-widest rounded-xl border border-black/15 bg-[#FAF8F5] focus:outline-none focus:ring-2 focus:ring-[#165B33]/25 focus:border-[#165B33]"
              required
            />
          </div>

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 px-4 rounded-xl bg-[#165B33] hover:bg-[#104426] disabled:opacity-60 text-white font-display font-semibold text-sm transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <ShieldCheck className="w-4 h-4" />
            <span>
              {submitting
                ? 'Memverifikasi...'
                : configured
                  ? 'Buka Dashboard Admin'
                  : 'Simpan PIN Toko & Masuk'}
            </span>
          </button>
        </form>
      </div>
    </div>
  );
}
