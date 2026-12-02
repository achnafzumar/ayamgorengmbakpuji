import type {
  BahanBaku,
  DetailPesanan,
  Karyawan,
  MenuItem,
  MetodeBayar,
  Pelanggan,
  Pemasok,
  Pembayaran,
  PembelianBahan,
  Pesanan,
  ResepMenu,
  Sim1Analytics,
  Sim2Analytics,
} from '../types/database';

export function computeSim1Analytics(params: {
  menu: MenuItem[];
  pelanggan: Pelanggan[];
  karyawan: Karyawan[];
  pesanan: Pesanan[];
}): Sim1Analytics {
  const { pelanggan, karyawan, pesanan } = params;

  const nonCancelled = pesanan.filter((p) => p.status_pesanan !== 'Batal');
  const totalOmzet = nonCancelled.reduce((acc, p) => acc + p.total_tagihan, 0);
  const totalPesanan = pesanan.length;
  const pesananAktif = pesanan.filter((p) => p.status_pesanan === 'Diproses').length;
  const pesananSelesai = pesanan.filter((p) => p.status_pesanan === 'Selesai').length;

  // Query 6: Total penjualan per hari
  const dailyMap = new Map<string, { jumlah_pesanan: number; total_penjualan: number }>();
  for (const p of nonCancelled) {
    const cur = dailyMap.get(p.tanggal_pesan) ?? { jumlah_pesanan: 0, total_penjualan: 0 };
    cur.jumlah_pesanan += 1;
    cur.total_penjualan += p.total_tagihan;
    dailyMap.set(p.tanggal_pesan, cur);
  }
  const penjualanHarian = Array.from(dailyMap.entries())
    .map(([tanggal_pesan, val]) => ({ tanggal_pesan, ...val }))
    .sort((a, b) => a.tanggal_pesan.localeCompare(b.tanggal_pesan));

  // Query 7: Menu terlaris
  const menuSalesMap = new Map<string, { id_menu: string; nama_menu: string; total_terjual: number; total_pendapatan: number }>();
  for (const p of nonCancelled) {
    for (const d of p.items) {
      const cur = menuSalesMap.get(d.id_menu) ?? {
        id_menu: d.id_menu,
        nama_menu: d.nama_menu ?? d.id_menu,
        total_terjual: 0,
        total_pendapatan: 0,
      };
      cur.total_terjual += d.jumlah;
      cur.total_pendapatan += d.subtotal;
      menuSalesMap.set(d.id_menu, cur);
    }
  }
  const menuTerlaris = Array.from(menuSalesMap.values())
    .sort((a, b) => b.total_terjual - a.total_terjual)
    .slice(0, 6);

  // Query 8: Rekap pembayaran per metode
  const paymentMap = new Map<MetodeBayar, { jumlah_transaksi: number; total: number }>([
    ['Tunai', { jumlah_transaksi: 0, total: 0 }],
    ['QRIS', { jumlah_transaksi: 0, total: 0 }],
    ['Transfer', { jumlah_transaksi: 0, total: 0 }],
  ]);
  for (const p of nonCancelled) {
    if (p.pembayaran) {
      const cur = paymentMap.get(p.pembayaran.metode_bayar) ?? { jumlah_transaksi: 0, total: 0 };
      cur.jumlah_transaksi += 1;
      cur.total += p.pembayaran.jumlah_bayar;
      paymentMap.set(p.pembayaran.metode_bayar, cur);
    }
  }
  const rekapPembayaran = Array.from(paymentMap.entries()).map(([metode_bayar, val]) => ({
    metode_bayar,
    ...val,
  }));

  // Query 9: Pelanggan setia (pesanan > 1 atau diurutkan dari terbanyak)
  const custOrderMap = new Map<string, { jumlah_pesanan: number; total_belanja: number }>();
  for (const p of nonCancelled) {
    const cur = custOrderMap.get(p.id_pelanggan) ?? { jumlah_pesanan: 0, total_belanja: 0 };
    cur.jumlah_pesanan += 1;
    cur.total_belanja += p.total_tagihan;
    custOrderMap.set(p.id_pelanggan, cur);
  }
  const pelangganSetia = pelanggan
    .map((pl) => {
      const stats = custOrderMap.get(pl.id_pelanggan) ?? { jumlah_pesanan: 0, total_belanja: 0 };
      return {
        id_pelanggan: pl.id_pelanggan,
        nama_pelanggan: pl.nama_pelanggan,
        no_hp: pl.no_hp,
        poin_loyalitas: pl.poin_loyalitas,
        jumlah_pesanan: stats.jumlah_pesanan,
        total_belanja: stats.total_belanja,
      };
    })
    .filter((pl) => pl.jumlah_pesanan > 0)
    .sort((a, b) => b.jumlah_pesanan - a.jumlah_pesanan || b.total_belanja - a.total_belanja);

  // Query 10: Kinerja karyawan (berdasarkan hari masuk kerja dalam sebulan)
  const DEFAULT_HARI_MASUK: Record<string, number> = {
    KRY01: 26,
    KRY02: 25,
    KRY03: 24,
    KRY04: 26,
    KRY05: 23,
    KRY06: 28,
  };
  const staffMap = new Map<string, { jumlah_pesanan: number; total_omzet: number }>();
  for (const p of nonCancelled) {
    const cur = staffMap.get(p.id_karyawan) ?? { jumlah_pesanan: 0, total_omzet: 0 };
    cur.jumlah_pesanan += 1;
    cur.total_omzet += p.total_tagihan;
    staffMap.set(p.id_karyawan, cur);
  }
  const kinerjaKaryawan = karyawan
    .map((k) => {
      const stats = staffMap.get(k.id_karyawan) ?? { jumlah_pesanan: 0, total_omzet: 0 };
      const hariMasuk = DEFAULT_HARI_MASUK[k.id_karyawan] ?? 24;
      return {
        id_karyawan: k.id_karyawan,
        nama_karyawan: k.nama_karyawan,
        jabatan: k.jabatan,
        jumlah_pesanan: stats.jumlah_pesanan,
        total_omzet: stats.total_omzet,
        hari_masuk_kerja: hariMasuk,
      };
    })
    .sort((a, b) => b.hari_masuk_kerja - a.hari_masuk_kerja || b.jumlah_pesanan - a.jumlah_pesanan);

  return {
    totalOmzet,
    totalPesanan,
    pesananAktif,
    pesananSelesai,
    penjualanHarian,
    menuTerlaris,
    rekapPembayaran,
    pelangganSetia,
    kinerjaKaryawan,
  };
}

export function computeSim2Analytics(params: {
  menu: MenuItem[];
  pesanan: Pesanan[];
  bahan_baku: BahanBaku[];
  resep_menu: ResepMenu[];
  pembelian_bahan: PembelianBahan[];
  pemasok: Pemasok[];
}): Sim2Analytics {
  const { menu, pesanan, bahan_baku, resep_menu, pembelian_bahan, pemasok } = params;

  const nonCancelled = pesanan.filter((p) => p.status_pesanan !== 'Batal');
  const totalOmzet = nonCancelled.reduce((acc, p) => acc + p.total_tagihan, 0);
  const totalBelanjaBahan = pembelian_bahan.reduce((acc, pb) => acc + pb.total_biaya, 0);
  const labaKotor = totalOmzet - totalBelanjaBahan;
  const marginPersen = totalOmzet > 0 ? Math.round((labaKotor / totalOmzet) * 1000) / 10 : 0;

  const bahanMap = new Map(bahan_baku.map((b) => [b.id_bahan, b]));

  // Biaya per porsi & margin per menu
  const biayaPerPorsi = menu
    .map((m) => {
      const recipes = resep_menu.filter((r) => r.id_menu === m.id_menu);
      const biayaBahan = recipes.reduce((sum, r) => {
        const b = bahanMap.get(r.id_bahan);
        return sum + (b ? Number(r.takaran_per_porsi) * b.harga_rata_rata : 0);
      }, 0);
      return {
        id_menu: m.id_menu,
        nama_menu: m.nama_menu,
        harga_jual: m.harga,
        biaya_bahan: Math.round(biayaBahan),
        margin_porsi: Math.round(m.harga - biayaBahan),
      };
    })
    .filter((x) => x.biaya_bahan > 0);

  // Perkiraan kebutuhan bahan berdasarkan menu terjual
  const uniqueDays = Math.max(1, new Set(nonCancelled.map((p) => p.tanggal_pesan)).size);
  const demandMap = new Map<string, number>();
  for (const p of nonCancelled) {
    for (const item of p.items) {
      const recipes = resep_menu.filter((r) => r.id_menu === item.id_menu);
      for (const r of recipes) {
        const prev = demandMap.get(r.id_bahan) ?? 0;
        demandMap.set(r.id_bahan, prev + item.jumlah * Number(r.takaran_per_porsi));
      }
    }
  }

  const perkiraanKebutuhan = bahan_baku.map((b) => {
    const totalUsed = demandMap.get(b.id_bahan) ?? 0;
    const dailyEst = Math.round((totalUsed / uniqueDays) * 100) / 100;
    return {
      id_bahan: b.id_bahan,
      nama_bahan: b.nama_bahan,
      satuan: b.satuan,
      stok_saat_ini: Number(b.stok_saat_ini),
      stok_minimum: Number(b.stok_minimum),
      kebutuhan_harian_estimasi: dailyEst,
      status_stok_bahan: (Number(b.stok_saat_ini) <= Number(b.stok_minimum) ? 'Perlu Belanja' : 'Aman') as
        | 'Aman'
        | 'Perlu Belanja',
    };
  });

  // Ringkasan pemasok (Supplier Intimacy)
  const ringkasanPemasok = pemasok
    .map((pm) => {
      const purchases = pembelian_bahan.filter((pb) => pb.id_pemasok === pm.id_pemasok);
      const totalTransaksi = purchases.reduce((sum, pb) => sum + pb.total_biaya, 0);
      const hargaRata =
        purchases.length > 0
          ? Math.round(purchases.reduce((sum, pb) => sum + pb.harga_satuan, 0) / purchases.length)
          : 0;
      return {
        id_pemasok: pm.id_pemasok,
        nama_pemasok: pm.nama_pemasok,
        kategori_pasokan: pm.kategori_pasokan,
        frekuensi_belanja: purchases.length,
        total_transaksi: totalTransaksi,
        harga_terakhir_rata: hargaRata,
      };
    })
    .sort((a, b) => b.total_transaksi - a.total_transaksi);

  return {
    totalBelanjaBahan,
    labaKotor,
    marginPersen,
    biayaPerPorsi,
    perkiraanKebutuhan,
    ringkasanPemasok,
  };
}

export function hydrateOrders(params: {
  pesananRows: Array<{
    id_pesanan: string;
    tanggal_pesan: string;
    created_at: string;
    tipe_pesanan: Pesanan['tipe_pesanan'];
    status_pesanan: Pesanan['status_pesanan'];
    id_pelanggan: string;
    id_karyawan: string;
    catatan: string;
  }>;
  detailRows: DetailPesanan[];
  pembayaranRows: Pembayaran[];
  pelangganRows: Pelanggan[];
  karyawanRows: Karyawan[];
  menuRows: MenuItem[];
}): Pesanan[] {
  const { pesananRows, detailRows, pembayaranRows, pelangganRows, karyawanRows, menuRows } = params;
  const custMap = new Map(pelangganRows.map((c) => [c.id_pelanggan, c]));
  const staffMap = new Map(karyawanRows.map((k) => [k.id_karyawan, k]));
  const menuMap = new Map(menuRows.map((m) => [m.id_menu, m]));
  const payMap = new Map(pembayaranRows.map((py) => [py.id_pesanan, py]));

  return pesananRows
    .map((p) => {
      const items = detailRows
        .filter((d) => d.id_pesanan === p.id_pesanan)
        .map((d) => ({
          ...d,
          nama_menu: d.nama_menu ?? menuMap.get(d.id_menu)?.nama_menu ?? d.id_menu,
        }));
      const totalTagihan = items.reduce((sum, i) => sum + i.subtotal, 0);
      const cust = custMap.get(p.id_pelanggan);
      const staff = staffMap.get(p.id_karyawan);
      const pay = payMap.get(p.id_pesanan) ?? null;

      return {
        ...p,
        nama_pelanggan: cust?.nama_pelanggan ?? p.id_pelanggan,
        no_hp_pelanggan: cust?.no_hp ?? '',
        alamat_pelanggan: cust?.alamat ?? '',
        nama_karyawan: staff?.nama_karyawan ?? p.id_karyawan,
        jabatan_karyawan: staff?.jabatan ?? '',
        items,
        pembayaran: pay,
        total_tagihan: totalTagihan,
      };
    })
    .sort((a, b) => b.created_at.localeCompare(a.created_at) || b.id_pesanan.localeCompare(a.id_pesanan));
}
