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
  const [employees, setEmployees] = useState<Karyawan[]>([]);
  const [selectedStaffId, setSelectedStaffId] = useState('KRY06');
  const [pin, setPin] = useState('');
  const [applyAll, setApplyAll] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    fetchAuthStatus()
      .then((res) => {
        if (!active) return;
        setConfigured(res.configured);
        setEmployees(res.employees);
        if (res.employees.length > 0) {
          const owner = res.employees.find((e) => e.jabatan === 'Pemilik') ?? res.employees[0];
          setSelectedStaffId(owner.id_karyawan);
        }
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Gagal memuat status karyawan');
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
      setError('Masukkan PIN berupa 4 hingga 8 digit angka.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      const session = configured
        ? await verifyStaffPin({ id_karyawan: selectedStaffId, pin: pin.trim() })
        : await bootstrapStaffPins({ id_karyawan: selectedStaffId, pin: pin.trim(), apply_all: applyAll });
      onAuthenticated(session);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Autentikasi PIN gagal');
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
            {configured ? 'Masuk Dashboard Karyawan' : 'Aktivasi PIN Karyawan Pertama Kali'}
          </h1>
          <p className="text-sm text-[#52525B] leading-relaxed">
            {configured
              ? 'Pilih nama dan jabatan Anda, lalu masukkan PIN karyawan untuk mengelola pesanan dan menu secara real-time.'
              : 'Belum ada PIN karyawan yang diatur. Buat PIN awal Anda untuk mengunci dan membuka akses Dashboard Admin.'}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-medium text-[#52525B] mb-1.5">
              Pilih Karyawan / Peran
            </label>
            <select
              value={selectedStaffId}
              onChange={(e) => setSelectedStaffId(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-xl border border-black/15 bg-[#FAF8F5] focus:outline-none focus:ring-2 focus:ring-[#165B33]/25 focus:border-[#165B33]"
            >
              {employees.map((emp) => (
                <option key={emp.id_karyawan} value={emp.id_karyawan}>
                  {emp.nama_karyawan} — {emp.jabatan} ({emp.id_karyawan})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#52525B] mb-1.5">
              {configured ? 'PIN Karyawan (4–8 digit)' : 'Buat PIN Baru (4–8 digit angka)'}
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

          {!configured && (
            <label className="flex items-start gap-2.5 text-xs text-[#52525B] bg-[#FAF8F5] rounded-xl p-3 border border-black/8 cursor-pointer">
              <input
                type="checkbox"
                checked={applyAll}
                onChange={(e) => setApplyAll(e.target.checked)}
                className="mt-0.5 accent-[#165B33]"
              />
              <span>
                Terapkan PIN ini ke seluruh karyawan ({employees.length} akun) saat aktivasi pertama. Anda dapat mengubah PIN masing-masing karyawan nanti di menu Pengaturan.
              </span>
            </label>
          )}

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
                  : 'Simpan PIN & Masuk'}
            </span>
          </button>
        </form>
      </div>
    </div>
  );
}
