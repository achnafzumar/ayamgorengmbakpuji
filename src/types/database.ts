export type StatusStok = 'Tersedia' | 'Tidak Tersedia';
export type TipePesanan = 'Makan di tempat' | 'Bawa pulang' | 'Antar';
export type StatusPesanan = 'Diproses' | 'Selesai' | 'Batal';
export type MetodeBayar = 'Tunai' | 'QRIS' | 'Transfer';
export type JabatanKaryawan = 'Kasir' | 'Pelayan' | 'Koki' | 'Pemilik';
export type StatusBayar = 'Lunas' | 'Menunggu Verifikasi';

export interface KategoriMenu {
  id_kategori: string;
  nama_kategori: string;
}

export interface MenuItem {
  id_menu: string;
  id_kategori: string;
  nama_kategori?: string;
  nama_menu: string;
  harga: number;
  status_stok: StatusStok;
  deskripsi: string;
  gambar_url?: string | null;
}

export interface Pelanggan {
  id_pelanggan: string;
  nama_pelanggan: string;
  no_hp: string;
  alamat: string;
  poin_loyalitas: number;
  total_pesanan?: number;
  total_belanja?: number;
}

export interface Karyawan {
  id_karyawan: string;
  nama_karyawan: string;
  jabatan: JabatanKaryawan;
  no_hp: string;
  has_pin?: boolean;
}

export interface DetailPesanan {
  id_detail: string;
  id_pesanan: string;
  id_menu: string;
  nama_menu?: string;
  jumlah: number;
  harga_satuan: number;
  subtotal: number;
}

export interface Pembayaran {
  id_pembayaran: string;
  id_pesanan: string;
  metode_bayar: MetodeBayar;
  jumlah_bayar: number;
  tanggal_bayar: string;
  status_bayar: StatusBayar;
}

export interface Pesanan {
  id_pesanan: string;
  tanggal_pesan: string;
  created_at: string;
  tipe_pesanan: TipePesanan;
  status_pesanan: StatusPesanan;
  id_pelanggan: string;
  id_karyawan: string;
  catatan: string;
  nama_pelanggan?: string;
  no_hp_pelanggan?: string;
  alamat_pelanggan?: string;
  nama_karyawan?: string;
  jabatan_karyawan?: string;
  items: DetailPesanan[];
  pembayaran: Pembayaran | null;
  total_tagihan: number;
}

export interface Pemasok {
  id_pemasok: string;
  nama_pemasok: string;
  kategori_pasokan: string;
  no_hp: string;
  alamat: string;
}

export interface BahanBaku {
  id_bahan: string;
  nama_bahan: string;
  satuan: string;
  stok_saat_ini: number;
  stok_minimum: number;
  harga_rata_rata: number;
}

export interface ResepMenu {
  id_resep: string;
  id_menu: string;
  id_bahan: string;
  takaran_per_porsi: number;
  nama_menu?: string;
  nama_bahan?: string;
  satuan?: string;
  harga_rata_rata?: number;
}

export interface PembelianBahan {
  id_pembelian: string;
  tanggal_beli: string;
  id_bahan: string;
  id_pemasok: string;
  jumlah: number;
  harga_satuan: number;
  total_biaya: number;
  nama_bahan?: string;
  satuan?: string;
  nama_pemasok?: string;
}

export interface Sim1Analytics {
  totalOmzet: number;
  totalPesanan: number;
  pesananAktif: number;
  pesananSelesai: number;
  penjualanHarian: Array<{
    tanggal_pesan: string;
    jumlah_pesanan: number;
    total_penjualan: number;
  }>;
  menuTerlaris: Array<{
    id_menu: string;
    nama_menu: string;
    total_terjual: number;
    total_pendapatan: number;
  }>;
  rekapPembayaran: Array<{
    metode_bayar: MetodeBayar;
    jumlah_transaksi: number;
    total: number;
  }>;
  pelangganSetia: Array<{
    id_pelanggan: string;
    nama_pelanggan: string;
    no_hp: string;
    poin_loyalitas: number;
    jumlah_pesanan: number;
    total_belanja: number;
  }>;
  kinerjaKaryawan: Array<{
    id_karyawan: string;
    nama_karyawan: string;
    jabatan: string;
    jumlah_pesanan: number;
    total_omzet: number;
    hari_masuk_kerja: number;
  }>;
}

export interface Sim2Analytics {
  totalBelanjaBahan: number;
  labaKotor: number;
  marginPersen: number;
  biayaPerPorsi: Array<{
    id_menu: string;
    nama_menu: string;
    harga_jual: number;
    biaya_bahan: number;
    margin_porsi: number;
  }>;
  perkiraanKebutuhan: Array<{
    id_bahan: string;
    nama_bahan: string;
    satuan: string;
    stok_saat_ini: number;
    stok_minimum: number;
    kebutuhan_harian_estimasi: number;
    status_stok_bahan: 'Aman' | 'Perlu Belanja';
  }>;
  ringkasanPemasok: Array<{
    id_pemasok: string;
    nama_pemasok: string;
    kategori_pasokan: string;
    frekuensi_belanja: number;
    total_transaksi: number;
    harga_terakhir_rata: number;
  }>;
}

export interface WarungSnapshot {
  mode: 'supabase' | 'sqlite';
  kategori: KategoriMenu[];
  menu: MenuItem[];
  pelanggan: Pelanggan[];
  karyawan: Karyawan[];
  pesanan: Pesanan[];
  pemasok: Pemasok[];
  bahan_baku: BahanBaku[];
  resep_menu: ResepMenu[];
  pembelian_bahan: PembelianBahan[];
  sim1: Sim1Analytics;
  sim2: Sim2Analytics;
}

export interface CartItem {
  menu: MenuItem;
  jumlah: number;
}
