-- ============================================================================
-- AYAM GORENG MBAK PUJI (WARUNG PENYET LAMONGAN SEMARANG)
-- Supabase PostgreSQL Schema: ERD + SIM 1 (Master & Transaksi) + SIM 2 (Strategi)
-- Jalankan script ini pada Supabase SQL Editor untuk membuat tabel, relasi,
-- data awal (seed), serta mengaktifkan Supabase Realtime.
-- ============================================================================

-- 1. DATA MASTER (SIM 1)
CREATE TABLE IF NOT EXISTS public.kategori_menu (
  id_kategori VARCHAR(10) PRIMARY KEY,
  nama_kategori VARCHAR(50) NOT NULL
);

CREATE TABLE IF NOT EXISTS public.menu (
  id_menu VARCHAR(10) PRIMARY KEY,
  id_kategori VARCHAR(10) NOT NULL REFERENCES public.kategori_menu(id_kategori) ON UPDATE CASCADE,
  nama_menu VARCHAR(100) NOT NULL,
  harga INTEGER NOT NULL CHECK (harga >= 0),
  status_stok VARCHAR(20) NOT NULL DEFAULT 'Tersedia' CHECK (status_stok IN ('Tersedia', 'Tidak Tersedia')),
  deskripsi TEXT DEFAULT '',
  gambar_url TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS public.pelanggan (
  id_pelanggan VARCHAR(10) PRIMARY KEY,
  nama_pelanggan VARCHAR(50) NOT NULL,
  no_hp VARCHAR(20) NOT NULL,
  alamat VARCHAR(150) NOT NULL,
  poin_loyalitas INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS public.karyawan (
  id_karyawan VARCHAR(10) PRIMARY KEY,
  nama_karyawan VARCHAR(50) NOT NULL,
  jabatan VARCHAR(30) NOT NULL CHECK (jabatan IN ('Kasir', 'Pelayan', 'Koki', 'Pemilik')),
  no_hp VARCHAR(20) NOT NULL
);

CREATE TABLE IF NOT EXISTS public.staff_credentials (
  id_karyawan VARCHAR(10) PRIMARY KEY REFERENCES public.karyawan(id_karyawan) ON DELETE CASCADE,
  pin_hash TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. DATA TRANSAKSI (SIM 1)
CREATE TABLE IF NOT EXISTS public.pesanan (
  id_pesanan VARCHAR(12) PRIMARY KEY,
  tanggal_pesan DATE NOT NULL DEFAULT CURRENT_DATE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  tipe_pesanan VARCHAR(50) NOT NULL CHECK (tipe_pesanan IN ('Makan di tempat', 'Bawa pulang', 'Antar')),
  status_pesanan VARCHAR(20) NOT NULL DEFAULT 'Diproses' CHECK (status_pesanan IN ('Diproses', 'Selesai', 'Batal')),
  id_pelanggan VARCHAR(10) NOT NULL REFERENCES public.pelanggan(id_pelanggan) ON UPDATE CASCADE,
  id_karyawan VARCHAR(10) NOT NULL REFERENCES public.karyawan(id_karyawan) ON UPDATE CASCADE,
  catatan TEXT DEFAULT ''
);

CREATE TABLE IF NOT EXISTS public.detail_pesanan (
  id_detail VARCHAR(14) PRIMARY KEY,
  id_pesanan VARCHAR(12) NOT NULL REFERENCES public.pesanan(id_pesanan) ON DELETE CASCADE,
  id_menu VARCHAR(10) NOT NULL REFERENCES public.menu(id_menu) ON UPDATE CASCADE,
  jumlah INTEGER NOT NULL CHECK (jumlah > 0),
  harga_satuan INTEGER NOT NULL CHECK (harga_satuan >= 0),
  subtotal INTEGER NOT NULL CHECK (subtotal >= 0)
);

CREATE TABLE IF NOT EXISTS public.pembayaran (
  id_pembayaran VARCHAR(12) PRIMARY KEY,
  id_pesanan VARCHAR(12) NOT NULL UNIQUE REFERENCES public.pesanan(id_pesanan) ON DELETE CASCADE,
  metode_bayar VARCHAR(20) NOT NULL CHECK (metode_bayar IN ('Tunai', 'QRIS', 'Transfer')),
  jumlah_bayar INTEGER NOT NULL CHECK (jumlah_bayar >= 0),
  tanggal_bayar DATE NOT NULL DEFAULT CURRENT_DATE,
  status_bayar VARCHAR(30) NOT NULL DEFAULT 'Lunas' CHECK (status_bayar IN ('Lunas', 'Menunggu Verifikasi'))
);

-- 3. DATA STRATEGI PENGEMBANGAN (SIM 2: LOW-COST LEADERSHIP & SUPPLIER INTIMACY)
CREATE TABLE IF NOT EXISTS public.pemasok (
  id_pemasok VARCHAR(10) PRIMARY KEY,
  nama_pemasok VARCHAR(80) NOT NULL,
  kategori_pasokan VARCHAR(80) NOT NULL,
  no_hp VARCHAR(20) NOT NULL,
  alamat VARCHAR(150) NOT NULL
);

CREATE TABLE IF NOT EXISTS public.bahan_baku (
  id_bahan VARCHAR(10) PRIMARY KEY,
  nama_bahan VARCHAR(80) NOT NULL,
  satuan VARCHAR(20) NOT NULL,
  stok_saat_ini NUMERIC(10, 2) NOT NULL DEFAULT 0,
  stok_minimum NUMERIC(10, 2) NOT NULL DEFAULT 0,
  harga_rata_rata INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS public.resep_menu (
  id_resep VARCHAR(10) PRIMARY KEY,
  id_menu VARCHAR(10) NOT NULL REFERENCES public.menu(id_menu) ON DELETE CASCADE,
  id_bahan VARCHAR(10) NOT NULL REFERENCES public.bahan_baku(id_bahan) ON DELETE CASCADE,
  takaran_per_porsi NUMERIC(10, 3) NOT NULL
);

CREATE TABLE IF NOT EXISTS public.pembelian_bahan (
  id_pembelian VARCHAR(12) PRIMARY KEY,
  tanggal_beli DATE NOT NULL DEFAULT CURRENT_DATE,
  id_bahan VARCHAR(10) NOT NULL REFERENCES public.bahan_baku(id_bahan) ON UPDATE CASCADE,
  id_pemasok VARCHAR(10) NOT NULL REFERENCES public.pemasok(id_pemasok) ON UPDATE CASCADE,
  jumlah NUMERIC(10, 2) NOT NULL CHECK (jumlah > 0),
  harga_satuan INTEGER NOT NULL CHECK (harga_satuan >= 0),
  total_biaya INTEGER NOT NULL CHECK (total_biaya >= 0)
);

-- 4. AKTIFKAN SUPABASE REALTIME
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.menu;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.pesanan;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.detail_pesanan;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.pembayaran;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.pelanggan;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.bahan_baku;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.pembelian_bahan;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- 5. GRANT AKSES & ROW LEVEL SECURITY (RLS) UNTUK INTEGRASI HYBRID FRONTEND + ADMIN API
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO anon, authenticated;

ALTER TABLE public.kategori_menu ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.menu ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pelanggan ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.karyawan ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pesanan ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.detail_pesanan ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pembayaran ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pemasok ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bahan_baku ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.resep_menu ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pembelian_bahan ENABLE ROW LEVEL SECURITY;

-- Kebijakan akses publik & aplikasi (sesuaikan dengan Auth Production bila diperlukan)
CREATE POLICY "Public read kategori_menu" ON public.kategori_menu FOR SELECT USING (true);
CREATE POLICY "Public read menu" ON public.menu FOR SELECT USING (true);
CREATE POLICY "App manage menu" ON public.menu FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "App read pelanggan" ON public.pelanggan FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "App read karyawan" ON public.karyawan FOR SELECT USING (true);
CREATE POLICY "App manage staff_credentials" ON public.staff_credentials FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "App manage pesanan" ON public.pesanan FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "App manage detail_pesanan" ON public.detail_pesanan FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "App manage pembayaran" ON public.pembayaran FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "App manage pemasok" ON public.pemasok FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "App manage bahan_baku" ON public.bahan_baku FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "App manage resep_menu" ON public.resep_menu FOR ALL USING (true) WITH CHECK (true);
CREATE POLICY "App manage pembelian_bahan" ON public.pembelian_bahan FOR ALL USING (true) WITH CHECK (true);

-- 6. DATA AWAL (SEED SIM 1 & SIM 2)
INSERT INTO public.kategori_menu (id_kategori, nama_kategori) VALUES
  ('KTG01', 'Makanan Utama'),
  ('KTG02', 'Lauk Tambahan'),
  ('KTG03', 'Minuman'),
  ('KTG04', 'Camilan'),
  ('KTG05', 'Paket')
ON CONFLICT (id_kategori) DO NOTHING;

INSERT INTO public.menu (id_menu, id_kategori, nama_menu, harga, status_stok, deskripsi) VALUES
  ('MNU01', 'KTG01', 'Pecel Lele', 16000, 'Tersedia', 'Lele goreng garing khas Lamongan dengan sambal terasi segar dan lalapan kemangi.'),
  ('MNU02', 'KTG01', 'Pecel Ayam', 17000, 'Tersedia', 'Ayam goreng ungkep bumbu kuning dengan taburan kremesan renyah dan sambal tomat.'),
  ('MNU10', 'KTG01', 'Bebek Goreng', 29000, 'Tersedia', 'Bebek goreng empuk bumbu rempah Jawa dengan sambal korek pedas dan lalapan.'),
  ('MNU03', 'KTG02', 'Nasi Putih', 4000, 'Tersedia', 'Nasi putih hangat pulen tabur bawang goreng.'),
  ('MNU04', 'KTG02', 'Tahu Goreng', 2000, 'Tersedia', 'Tahu kuning goreng gurih hangat.'),
  ('MNU05', 'KTG02', 'Tempe Goreng', 2000, 'Tidak Tersedia', 'Tempe mendoan / goreng bumbu ketumbar.'),
  ('MNU06', 'KTG03', 'Es Teh Manis', 4000, 'Tersedia', 'Teh melati seduh segar dengan gula batu dan es.'),
  ('MNU07', 'KTG03', 'Es Jeruk', 6000, 'Tersedia', 'Perasan jeruk manis segar.'),
  ('MNU08', 'KTG04', 'Kerupuk', 3000, 'Tidak Tersedia', 'Kerupuk putih renyah pelengkap penyetan.'),
  ('MNU09', 'KTG05', 'Paket Hemat (Lele+Nasi+Es Teh)', 20000, 'Tersedia', 'Paket favorit mahasiswa & pekerja: Pecel Lele, Nasi Putih hangat, dan Es Teh Manis.')
ON CONFLICT (id_menu) DO NOTHING;

INSERT INTO public.pelanggan (id_pelanggan, nama_pelanggan, no_hp, alamat, poin_loyalitas) VALUES
  ('PLG01', 'Budi Santoso', '081234567801', 'Jl. Pandanaran No. 10, Semarang', 14),
  ('PLG02', 'Siti Aminah', '081234567802', 'Jl. Pemuda No. 25, Semarang', 6),
  ('PLG03', 'Andi Wijaya', '081234567803', 'Jl. Setiabudi No. 7, Semarang', 12),
  ('PLG04', 'Dewi Lestari', '081234567804', 'Jl. Tembalang No. 15, Semarang', 5),
  ('PLG05', 'Rizky Pratama', '081234567805', 'Jl. Banyumanik No. 3, Semarang', 10)
ON CONFLICT (id_pelanggan) DO NOTHING;

INSERT INTO public.karyawan (id_karyawan, nama_karyawan, jabatan, no_hp) VALUES
  ('KRY01', 'Agus Salim', 'Kasir', '085211110001'),
  ('KRY02', 'Rina Marlina', 'Pelayan', '085211110002'),
  ('KRY03', 'Joko Susilo', 'Koki', '085211110003'),
  ('KRY04', 'Wati Handayani', 'Pelayan', '085211110004'),
  ('KRY05', 'Bayu Nugroho', 'Kasir', '085211110005'),
  ('KRY06', 'Mbak Puji', 'Pemilik', '085211110000')
ON CONFLICT (id_karyawan) DO NOTHING;

INSERT INTO public.pesanan (id_pesanan, tanggal_pesan, tipe_pesanan, status_pesanan, id_pelanggan, id_karyawan) VALUES
  ('PSN01', '2026-10-28', 'Makan di tempat', 'Selesai', 'PLG01', 'KRY01'),
  ('PSN02', '2026-10-28', 'Bawa pulang', 'Selesai', 'PLG02', 'KRY02'),
  ('PSN03', '2026-10-29', 'Antar', 'Selesai', 'PLG03', 'KRY01'),
  ('PSN04', '2026-10-30', 'Makan di tempat', 'Selesai', 'PLG04', 'KRY05'),
  ('PSN05', '2026-10-31', 'Makan di tempat', 'Selesai', 'PLG05', 'KRY02'),
  ('PSN06', '2026-11-01', 'Bawa pulang', 'Diproses', 'PLG01', 'KRY01')
ON CONFLICT (id_pesanan) DO NOTHING;

INSERT INTO public.detail_pesanan (id_detail, id_pesanan, id_menu, jumlah, harga_satuan, subtotal) VALUES
  ('DTL01', 'PSN01', 'MNU01', 2, 15000, 30000),
  ('DTL02', 'PSN01', 'MNU06', 2, 4000, 8000),
  ('DTL03', 'PSN02', 'MNU02', 1, 17000, 17000),
  ('DTL04', 'PSN02', 'MNU03', 1, 4000, 4000),
  ('DTL05', 'PSN03', 'MNU09', 3, 20000, 60000),
  ('DTL06', 'PSN04', 'MNU01', 1, 15000, 15000),
  ('DTL07', 'PSN04', 'MNU04', 2, 2000, 4000),
  ('DTL08', 'PSN04', 'MNU07', 1, 6000, 6000),
  ('DTL09', 'PSN05', 'MNU02', 2, 17000, 34000),
  ('DTL10', 'PSN05', 'MNU08', 2, 3000, 6000),
  ('DTL11', 'PSN05', 'MNU06', 2, 4000, 8000),
  ('DTL12', 'PSN06', 'MNU01', 1, 15000, 15000),
  ('DTL13', 'PSN06', 'MNU03', 1, 4000, 4000),
  ('DTL14', 'PSN06', 'MNU05', 2, 2000, 4000),
  ('DTL15', 'PSN06', 'MNU06', 1, 4000, 4000)
ON CONFLICT (id_detail) DO NOTHING;

INSERT INTO public.pembayaran (id_pembayaran, id_pesanan, metode_bayar, jumlah_bayar, tanggal_bayar, status_bayar) VALUES
  ('BYR01', 'PSN01', 'Tunai', 38000, '2026-10-28', 'Lunas'),
  ('BYR02', 'PSN02', 'QRIS', 21000, '2026-10-28', 'Lunas'),
  ('BYR03', 'PSN03', 'Transfer', 60000, '2026-10-29', 'Lunas'),
  ('BYR04', 'PSN04', 'Tunai', 25000, '2026-10-30', 'Lunas'),
  ('BYR05', 'PSN05', 'QRIS', 48000, '2026-10-31', 'Lunas'),
  ('BYR06', 'PSN06', 'Tunai', 27000, '2026-11-01', 'Lunas')
ON CONFLICT (id_pembayaran) DO NOTHING;

INSERT INTO public.pemasok (id_pemasok, nama_pemasok, kategori_pasokan, no_hp, alamat) VALUES
  ('PMS01', 'Pengepul Lele Ungaran', 'Ikan Lele Segar', '081325001101', 'Pasar Ungaran, Kab. Semarang'),
  ('PMS02', 'Lapak Bumbu Pasar Johar', 'Cabai, Bawang & Tomat', '081325001102', 'Pasar Johar, Semarang Tengah'),
  ('PMS03', 'Grosir Sembako Banyumanik', 'Beras, Minyak & Gula', '081325001103', 'Jl. Sukun Raya, Banyumanik'),
  ('PMS04', 'Agen Elpiji Maju Jaya', 'Gas Elpiji 3kg', '081325001104', 'Tembalang, Semarang'),
  ('PMS05', 'Suplier Ayam & Bebek Demak', 'Ayam & Bebek Segar', '081325001105', 'Mranggen, Demak')
ON CONFLICT (id_pemasok) DO NOTHING;

INSERT INTO public.bahan_baku (id_bahan, nama_bahan, satuan, stok_saat_ini, stok_minimum, harga_rata_rata) VALUES
  ('BHN01', 'Lele Segar', 'ekor', 45, 25, 4500),
  ('BHN02', 'Ayam Potong', 'potong', 38, 20, 6500),
  ('BHN03', 'Bebek Potong', 'potong', 14, 10, 14500),
  ('BHN04', 'Beras Pulen', 'kg', 18, 10, 14500),
  ('BHN05', 'Minyak Goreng', 'liter', 12, 8, 18000),
  ('BHN06', 'Cabai & Bumbu Sambal', 'kg', 4.5, 3, 42000),
  ('BHN07', 'Tahu & Tempe', 'potong', 30, 20, 800),
  ('BHN08', 'Teh & Gula Pasir', 'porsi', 60, 25, 1100)
ON CONFLICT (id_bahan) DO NOTHING;

INSERT INTO public.resep_menu (id_resep, id_menu, id_bahan, takaran_per_porsi) VALUES
  ('RSP01', 'MNU01', 'BHN01', 1),
  ('RSP02', 'MNU01', 'BHN05', 0.08),
  ('RSP03', 'MNU01', 'BHN06', 0.05),
  ('RSP04', 'MNU02', 'BHN02', 1),
  ('RSP05', 'MNU02', 'BHN05', 0.08),
  ('RSP06', 'MNU02', 'BHN06', 0.05),
  ('RSP11', 'MNU10', 'BHN03', 1),
  ('RSP12', 'MNU10', 'BHN05', 0.10),
  ('RSP13', 'MNU10', 'BHN06', 0.06),
  ('RSP07', 'MNU03', 'BHN04', 0.15),
  ('RSP08', 'MNU04', 'BHN07', 1),
  ('RSP09', 'MNU06', 'BHN08', 1),
  ('RSP10', 'MNU09', 'BHN01', 1),
  ('RSP14', 'MNU09', 'BHN04', 0.15),
  ('RSP15', 'MNU09', 'BHN08', 1)
ON CONFLICT (id_resep) DO NOTHING;

INSERT INTO public.pembelian_bahan (id_pembelian, tanggal_beli, id_bahan, id_pemasok, jumlah, harga_satuan, total_biaya) VALUES
  ('PBL01', '2026-10-28', 'BHN01', 'PMS01', 10, 4500, 45000),
  ('PBL02', '2026-10-29', 'BHN05', 'PMS03', 2, 18000, 36000),
  ('PBL03', '2026-10-30', 'BHN06', 'PMS02', 0.5, 42000, 21000),
  ('PBL04', '2026-10-31', 'BHN02', 'PMS05', 5, 6500, 32500),
  ('PBL05', '2026-11-01', 'BHN04', 'PMS03', 2, 14500, 29000)
ON CONFLICT (id_pembelian) DO NOTHING;
