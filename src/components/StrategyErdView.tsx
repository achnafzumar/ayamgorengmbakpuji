import { Database, GitBranch, Layers, ShieldCheck } from 'lucide-react';
import type { WarungSnapshot } from '../types/database';
import { formatRupiah } from '../services/warungApi';

interface StrategyErdViewProps {
  snapshot: WarungSnapshot;
  onNavigateAdmin: () => void;
}

export function StrategyErdView({ snapshot, onNavigateAdmin }: StrategyErdViewProps) {
  const entities = [
    { name: 'KATEGORI_MENU', count: snapshot.kategori.length, pk: 'id_kategori', desc: 'Pengelompokan menu utama, lauk, minuman, camilan, paket' },
    { name: 'MENU', count: snapshot.menu.length, pk: 'id_menu', desc: 'Daftar hidangan, harga jual, dan status stok live' },
    { name: 'PELANGGAN', count: snapshot.pelanggan.length, pk: 'id_pelanggan', desc: 'Identitas pembeli, alamat antar, dan poin loyalitas' },
    { name: 'KARYAWAN', count: snapshot.karyawan.length, pk: 'id_karyawan', desc: 'Kasir, pelayan, koki, dan pemilik warung' },
    { name: 'PESANAN', count: snapshot.pesanan.length, pk: 'id_pesanan', desc: 'Header transaksi: Makan di tempat, Bawa pulang, Antar' },
    { name: 'DETAIL_PESANAN', count: snapshot.pesanan.reduce((s, p) => s + p.items.length, 0), pk: 'id_detail', desc: 'Relasi M:N pesanan-menu dengan snapshot harga satuan' },
    { name: 'PEMBAYARAN', count: snapshot.pesanan.filter((p) => p.pembayaran).length, pk: 'id_pembayaran', desc: 'Relasi 1:1 metode Tunai, QRIS, Transfer' },
    { name: 'BAHAN_BAKU (SIM 2)', count: snapshot.bahan_baku.length, pk: 'id_bahan', desc: 'Stok bahan harian & batas minimum belanja' },
    { name: 'PEMBELIAN_BAHAN (SIM 2)', count: snapshot.pembelian_bahan.length, pk: 'id_pembelian', desc: 'Rekam belanja pasar harian & pemantauan harga pemasok' },
    { name: 'PEMASOK (SIM 2)', count: snapshot.pemasok.length, pk: 'id_pemasok', desc: 'Mitra pasok lele, ayam, sembako, bumbu, dan elpiji' },
  ];

  const porterForces = [
    { force: 'Pesaing Tradisional', level: 'Tinggi', impact: 'Tekanan harga Rp15.000–20.000 & kecepatan layanan' },
    { force: 'Pendatang Baru', level: 'Sedang', impact: 'Persaingan segmen pesan antar rumahan / aplikasi' },
    { force: 'Produk Substitusi', level: 'Tinggi', impact: 'Pilihan nasi goreng, mi ayam, soto di sekitar lokasi' },
    { force: 'Daya Tawar Pelanggan', level: 'Tinggi', impact: 'Pelanggan sensitif harga & mudah berpindah warung' },
    { force: 'Daya Tawar Pemasok', level: 'Sedang-Tinggi', impact: 'Fluktuasi harga lele, cabai, dan minyak goreng' },
  ];

  return (
    <div className="max-w-6xl mx-auto px-6 py-10 space-y-12">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-medium text-[#165B33]">Arsitektur Basis Data &amp; Strategi Kompetitif</p>
          <h1 className="font-display font-bold text-2xl sm:text-3xl text-[#18181B] mt-1">
            Blueprint ERD, SIM 1 &amp; Strategi Porter SIM 2
          </h1>
          <p className="text-sm text-[#52525B] mt-1 max-w-2xl">
            Seluruh entitas pada rancangan tugas SIM 1 dan analisis strategis SIM 2 terhubung langsung dengan database aplikasi ini secara real-time.
          </p>
        </div>

        <button
          type="button"
          onClick={onNavigateAdmin}
          className="px-5 py-2.5 rounded-xl bg-[#165B33] hover:bg-[#104426] text-white text-sm font-display font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          Kelola Data di Dashboard Admin
        </button>
      </div>

      {/* Live ERD Diagram & Entities */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-6 rounded-2xl border border-black/8 bg-white p-6 space-y-4">
          <div className="flex items-center gap-2">
            <GitBranch className="w-4 h-4 text-[#165B33]" />
            <h2 className="font-display font-semibold text-base text-[#18181B]">Diagram ERD Warung Pecel Lele (SIM 1)</h2>
          </div>
          <div className="rounded-xl border border-black/8 bg-[#FAF8F5] overflow-hidden">
            <img
              src="/assets/aistudio/erdplus__12__9c4f8b05.png"
              alt="Entity Relationship Diagram Sistem Informasi Penjualan Pecel Lele Mbak Puji"
              className="w-full h-auto object-contain"
            />
          </div>
          <p className="text-xs text-[#52525B] leading-relaxed">
            Relasi M:N antara <span className="font-mono text-[#18181B]">PESANAN</span> dan{' '}
            <span className="font-mono text-[#18181B]">MENU</span> dipecah melalui{' '}
            <span className="font-mono text-[#18181B]">DETAIL_PESANAN</span> agar harga satuan historis tetap terjaga saat harga menu diperbarui.
          </p>
        </div>

        <div className="lg:col-span-6 rounded-2xl border border-black/8 bg-white p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Database className="w-4 h-4 text-[#165B33]" />
              <h2 className="font-display font-semibold text-base text-[#18181B]">Jumlah Baris Tabel Live</h2>
            </div>
            <span className="text-xs font-mono text-[#52525B]">
              Driver: {snapshot.mode === 'supabase' ? 'Supabase PostgreSQL' : 'Local SQLite Preview'}
            </span>
          </div>

          <div className="divide-y divide-black/8">
            {entities.map((ent) => (
              <div key={ent.name} className="py-2.5 flex items-center justify-between gap-4 text-sm">
                <div className="min-w-0">
                  <p className="font-mono font-semibold text-xs text-[#18181B]">{ent.name}</p>
                  <p className="text-xs text-[#52525B] truncate">{ent.desc}</p>
                </div>
                <div className="text-right shrink-0">
                  <span className="font-mono font-bold text-sm tabular-nums text-[#165B33]">{ent.count}</span>
                  <span className="text-xs text-[#52525B] ml-1">baris</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* SIM 2 Porter & Generic Strategies Connected to Live Metrics */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-6 rounded-2xl border border-black/8 bg-white p-6 space-y-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#D97706]" />
            <h2 className="font-display font-semibold text-base text-[#18181B]">
              Analisis Lima Kekuatan Kompetitif Porter (SIM 2)
            </h2>
          </div>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-black/8 text-left text-xs text-[#52525B]">
                <th className="pb-2 font-medium">Kekuatan</th>
                <th className="pb-2 font-medium">Ancaman</th>
                <th className="pb-2 font-medium">Dampak Bisnis</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/6">
              {porterForces.map((pf) => (
                <tr key={pf.force}>
                  <td className="py-2.5 font-medium text-[#18181B]">{pf.force}</td>
                  <td className="py-2.5">
                    <span
                      className={`text-xs font-semibold ${
                        pf.level === 'Tinggi' ? 'text-red-700' : 'text-[#B45309]'
                      }`}
                    >
                      {pf.level}
                    </span>
                  </td>
                  <td className="py-2.5 text-xs text-[#52525B]">{pf.impact}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="lg:col-span-6 rounded-2xl border border-black/8 bg-white p-6 space-y-5">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-[#165B33]" />
            <h2 className="font-display font-semibold text-base text-[#18181B]">
              Implementasi Dua Strategi Generik Terpilih
            </h2>
          </div>

          <div className="space-y-4">
            <div className="rounded-xl border border-black/8 bg-[#FAF8F5] p-4 space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="font-display font-semibold text-sm text-[#18181B]">
                  01. Low-Cost Leadership (Efisiensi Biaya)
                </h3>
                <span className="font-mono text-xs font-semibold text-[#165B33] tabular-nums">
                  Margin {snapshot.sim2.marginPersen}%
                </span>
              </div>
              <p className="text-xs text-[#52525B] leading-relaxed">
                Menekan biaya per porsi dengan mencatat belanja bahan baku, resep porsi, dan laba kotor harian secara otomatis.
              </p>
              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-black/8 text-xs">
                <div>
                  <span className="text-[#52525B]">Omzet</span>
                  <p className="font-mono font-semibold tabular-nums text-[#18181B]">
                    {formatRupiah(snapshot.sim1.totalOmzet)}
                  </p>
                </div>
                <div>
                  <span className="text-[#52525B]">Belanja Bahan</span>
                  <p className="font-mono font-semibold tabular-nums text-[#18181B]">
                    {formatRupiah(snapshot.sim2.totalBelanjaBahan)}
                  </p>
                </div>
                <div>
                  <span className="text-[#52525B]">Laba Kotor</span>
                  <p className="font-mono font-semibold tabular-nums text-[#165B33]">
                    {formatRupiah(snapshot.sim2.labaKotor)}
                  </p>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-black/8 bg-[#FAF8F5] p-4 space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="font-display font-semibold text-sm text-[#18181B]">
                  02. Strengthen Customer &amp; Supplier Intimacy
                </h3>
                <span className="font-mono text-xs font-semibold text-[#D97706] tabular-nums">
                  {snapshot.sim1.pelangganSetia.filter((p) => p.jumlah_pesanan > 1).length} Pelanggan Setia
                </span>
              </div>
              <p className="text-xs text-[#52525B] leading-relaxed">
                Meningkatkan pembelian ulang melalui poin loyalitas pelanggan dan menstabilkan harga pasokan lewat riwayat {snapshot.pemasok.length} pemasok tetap.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
