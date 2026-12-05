import Database from 'better-sqlite3';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  BahanBaku,
  DetailPesanan,
  Karyawan,
  KategoriMenu,
  MenuItem,
  MetodeBayar,
  Pelanggan,
  Pemasok,
  Pembayaran,
  PembelianBahan,
  ResepMenu,
  StatusPesanan,
  StatusStok,
  TipePesanan,
  WarungSnapshot,
} from '../src/types/database';
import { computeSim1Analytics, computeSim2Analytics, hydrateOrders } from '../src/utils/analytics';

let dbInstance: Database.Database | null = null;

function resolveDbPath(): string {
  // Use /tmp on serverless read-only environments (e.g. Vercel), otherwise ./data/warung.db
  if (process.env.VERCEL === '1' || process.env.AWS_LAMBDA_FUNCTION_NAME) {
    return '/tmp/ayam_goreng_mbak_puji.db';
  }
  const dataDir = path.resolve(process.cwd(), 'data');
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  return path.join(dataDir, 'warung.db');
}

export function getDb(): Database.Database {
  if (dbInstance) return dbInstance;
  const dbPath = resolveDbPath();
  const db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  initSchemaAndSeed(db);
  dbInstance = db;
  return db;
}

function initSchemaAndSeed(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS kategori_menu (
      id_kategori TEXT PRIMARY KEY,
      nama_kategori TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS menu (
      id_menu TEXT PRIMARY KEY,
      id_kategori TEXT NOT NULL,
      nama_menu TEXT NOT NULL,
      harga INTEGER NOT NULL CHECK (harga >= 0),
      status_stok TEXT NOT NULL DEFAULT 'Tersedia' CHECK (status_stok IN ('Tersedia', 'Tidak Tersedia')),
      deskripsi TEXT NOT NULL DEFAULT '',
      gambar_url TEXT NOT NULL DEFAULT '',
      FOREIGN KEY (id_kategori) REFERENCES kategori_menu(id_kategori) ON UPDATE CASCADE
    );

    CREATE TABLE IF NOT EXISTS pelanggan (
      id_pelanggan TEXT PRIMARY KEY,
      nama_pelanggan TEXT NOT NULL,
      no_hp TEXT NOT NULL,
      alamat TEXT NOT NULL,
      poin_loyalitas INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS karyawan (
      id_karyawan TEXT PRIMARY KEY,
      nama_karyawan TEXT NOT NULL,
      jabatan TEXT NOT NULL CHECK (jabatan IN ('Kasir', 'Pelayan', 'Koki', 'Pemilik')),
      no_hp TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS staff_credentials (
      id_karyawan TEXT PRIMARY KEY,
      pin_hash TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (id_karyawan) REFERENCES karyawan(id_karyawan) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS pesanan (
      id_pesanan TEXT PRIMARY KEY,
      tanggal_pesan TEXT NOT NULL,
      created_at TEXT NOT NULL,
      tipe_pesanan TEXT NOT NULL CHECK (tipe_pesanan IN ('Makan di tempat', 'Bawa pulang', 'Antar')),
      status_pesanan TEXT NOT NULL DEFAULT 'Diproses' CHECK (status_pesanan IN ('Diproses', 'Selesai', 'Batal')),
      id_pelanggan TEXT NOT NULL,
      id_karyawan TEXT NOT NULL,
      catatan TEXT NOT NULL DEFAULT '',
      FOREIGN KEY (id_pelanggan) REFERENCES pelanggan(id_pelanggan),
      FOREIGN KEY (id_karyawan) REFERENCES karyawan(id_karyawan)
    );

    CREATE TABLE IF NOT EXISTS detail_pesanan (
      id_detail TEXT PRIMARY KEY,
      id_pesanan TEXT NOT NULL,
      id_menu TEXT NOT NULL,
      jumlah INTEGER NOT NULL CHECK (jumlah > 0),
      harga_satuan INTEGER NOT NULL CHECK (harga_satuan >= 0),
      subtotal INTEGER NOT NULL CHECK (subtotal >= 0),
      FOREIGN KEY (id_pesanan) REFERENCES pesanan(id_pesanan) ON DELETE CASCADE,
      FOREIGN KEY (id_menu) REFERENCES menu(id_menu)
    );

    CREATE TABLE IF NOT EXISTS pembayaran (
      id_pembayaran TEXT PRIMARY KEY,
      id_pesanan TEXT NOT NULL UNIQUE,
      metode_bayar TEXT NOT NULL CHECK (metode_bayar IN ('Tunai', 'QRIS', 'Transfer')),
      jumlah_bayar INTEGER NOT NULL CHECK (jumlah_bayar >= 0),
      tanggal_bayar TEXT NOT NULL,
      status_bayar TEXT NOT NULL DEFAULT 'Lunas' CHECK (status_bayar IN ('Lunas', 'Menunggu Verifikasi')),
      FOREIGN KEY (id_pesanan) REFERENCES pesanan(id_pesanan) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS pemasok (
      id_pemasok TEXT PRIMARY KEY,
      nama_pemasok TEXT NOT NULL,
      kategori_pasokan TEXT NOT NULL,
      no_hp TEXT NOT NULL,
      alamat TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS bahan_baku (
      id_bahan TEXT PRIMARY KEY,
      nama_bahan TEXT NOT NULL,
      satuan TEXT NOT NULL,
      stok_saat_ini REAL NOT NULL DEFAULT 0,
      stok_minimum REAL NOT NULL DEFAULT 0,
      harga_rata_rata INTEGER NOT NULL DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS resep_menu (
      id_resep TEXT PRIMARY KEY,
      id_menu TEXT NOT NULL,
      id_bahan TEXT NOT NULL,
      takaran_per_porsi REAL NOT NULL,
      FOREIGN KEY (id_menu) REFERENCES menu(id_menu) ON DELETE CASCADE,
      FOREIGN KEY (id_bahan) REFERENCES bahan_baku(id_bahan) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS pembelian_bahan (
      id_pembelian TEXT PRIMARY KEY,
      tanggal_beli TEXT NOT NULL,
      id_bahan TEXT NOT NULL,
      id_pemasok TEXT NOT NULL,
      jumlah REAL NOT NULL CHECK (jumlah > 0),
      harga_satuan INTEGER NOT NULL CHECK (harga_satuan >= 0),
      total_biaya INTEGER NOT NULL CHECK (total_biaya >= 0),
      FOREIGN KEY (id_bahan) REFERENCES bahan_baku(id_bahan),
      FOREIGN KEY (id_pemasok) REFERENCES pemasok(id_pemasok)
    );
  `);

  const catCount = (db.prepare('SELECT COUNT(*) as c FROM kategori_menu').get() as { c: number }).c;
  if (catCount > 0) return;

  const seedTx = db.transaction(() => {
    const insertCat = db.prepare('INSERT INTO kategori_menu (id_kategori, nama_kategori) VALUES (?, ?)');
    [
      ['KTG01', 'Makanan Utama'],
      ['KTG02', 'Lauk Tambahan'],
      ['KTG03', 'Minuman'],
      ['KTG04', 'Camilan'],
      ['KTG05', 'Paket'],
    ].forEach((row) => insertCat.run(...row));

    const insertMenu = db.prepare(
      'INSERT INTO menu (id_menu, id_kategori, nama_menu, harga, status_stok, deskripsi, gambar_url) VALUES (?, ?, ?, ?, ?, ?, ?)'
    );
    [
      [
        'MNU01',
        'KTG01',
        'Pecel Lele',
        16000,
        'Tersedia',
        'Lele goreng garing khas Lamongan disajikan dengan sambal terasi segar, kemangi, dan lalapan.',
        '/assets/images/menu_pecel_lele_1796133131749.jpg',
      ],
      [
        'MNU02',
        'KTG01',
        'Pecel Ayam',
        17000,
        'Tersedia',
        'Ayam goreng ungkep bumbu kuning renyah bertabur kremesan gurih dan sambal tomat spesial Mbak Puji.',
        '/assets/images/menu_pecel_ayam_1796133131353.jpg',
      ],
      [
        'MNU10',
        'KTG01',
        'Bebek Goreng',
        29000,
        'Tersedia',
        'Bebek goreng empuk berbumbu rempah Jawa dengan kremesan melimpah dan sambal korek pedas.',
        '/assets/images/menu_bebek_goreng_1796133132651.jpg',
      ],
      [
        'MNU03',
        'KTG02',
        'Nasi Putih',
        4000,
        'Tersedia',
        'Nasi putih pulen hangat bertabur bawang goreng renyah.',
        '',
      ],
      [
        'MNU04',
        'KTG02',
        'Tahu Goreng',
        2000,
        'Tersedia',
        'Tahu kuning goreng hangat gurih di luar dan lembut di dalam.',
        '',
      ],
      [
        'MNU05',
        'KTG02',
        'Tempe Goreng',
        2000,
        'Tidak Tersedia',
        'Tempe goreng bumbu ketumbar bawang putih gurih.',
        '',
      ],
      [
        'MNU06',
        'KTG03',
        'Es Teh Manis',
        4000,
        'Tersedia',
        'Teh melati seduh segar dengan manis pas dan es batu kristal.',
        '',
      ],
      [
        'MNU07',
        'KTG03',
        'Es Jeruk',
        6000,
        'Tersedia',
        'Perasan jeruk manis segar tanpa pemanis buatan.',
        '',
      ],
      [
        'MNU08',
        'KTG04',
        'Kerupuk',
        3000,
        'Tidak Tersedia',
        'Kerupuk putih renyah pelengkap makan penyetan.',
        '',
      ],
      [
        'MNU09',
        'KTG05',
        'Paket Hemat (Lele+Nasi+Es Teh)',
        20000,
        'Tersedia',
        'Paket komplet andalan mahasiswa & pekerja: Pecel Lele, Nasi Putih hangat, dan Es Teh Manis.',
        '/assets/images/menu_paket_hemat_1796133132768.jpg',
      ],
    ].forEach((row) => insertMenu.run(...row));

    const insertCust = db.prepare(
      'INSERT INTO pelanggan (id_pelanggan, nama_pelanggan, no_hp, alamat, poin_loyalitas) VALUES (?, ?, ?, ?, ?)'
    );
    [
      ['PLG01', 'Budi Santoso', '081234567801', 'Jl. Pandanaran No. 10, Semarang', 14],
      ['PLG02', 'Siti Aminah', '081234567802', 'Jl. Pemuda No. 25, Semarang', 6],
      ['PLG03', 'Andi Wijaya', '081234567803', 'Jl. Setiabudi No. 7, Semarang', 12],
      ['PLG04', 'Dewi Lestari', '081234567804', 'Jl. Tembalang No. 15, Semarang', 5],
      ['PLG05', 'Rizky Pratama', '081234567805', 'Jl. Banyumanik No. 3, Semarang', 10],
    ].forEach((row) => insertCust.run(...row));

    const insertStaff = db.prepare(
      'INSERT INTO karyawan (id_karyawan, nama_karyawan, jabatan, no_hp) VALUES (?, ?, ?, ?)'
    );
    [
      ['KRY01', 'Agus Salim', 'Kasir', '085211110001'],
      ['KRY02', 'Rina Marlina', 'Pelayan', '085211110002'],
      ['KRY03', 'Joko Susilo', 'Koki', '085211110003'],
      ['KRY04', 'Wati Handayani', 'Pelayan', '085211110004'],
      ['KRY05', 'Bayu Nugroho', 'Kasir', '085211110005'],
      ['KRY06', 'Mbak Puji', 'Pemilik', '085211110000'],
    ].forEach((row) => insertStaff.run(...row));

    const insertOrder = db.prepare(
      'INSERT INTO pesanan (id_pesanan, tanggal_pesan, created_at, tipe_pesanan, status_pesanan, id_pelanggan, id_karyawan, catatan) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    );
    [
      ['PSN01', '2026-10-28', '2026-10-28T18:15:00.000Z', 'Makan di tempat', 'Selesai', 'PLG01', 'KRY01', 'Sambal sedang'],
      ['PSN02', '2026-10-28', '2026-10-28T19:05:00.000Z', 'Bawa pulang', 'Selesai', 'PLG02', 'KRY02', ''],
      ['PSN03', '2026-10-29', '2026-10-29T18:40:00.000Z', 'Antar', 'Selesai', 'PLG03', 'KRY01', 'Antar depan gerbang'],
      ['PSN04', '2026-10-30', '2026-10-30T20:10:00.000Z', 'Makan di tempat', 'Selesai', 'PLG04', 'KRY05', ''],
      ['PSN05', '2026-10-31', '2026-10-31T19:30:00.000Z', 'Makan di tempat', 'Selesai', 'PLG05', 'KRY02', 'Ekstra kemangi'],
      ['PSN06', '2026-11-01', '2026-11-01T18:20:00.000Z', 'Bawa pulang', 'Diproses', 'PLG01', 'KRY01', 'Sambal dipisah'],
    ].forEach((row) => insertOrder.run(...row));

    const insertDetail = db.prepare(
      'INSERT INTO detail_pesanan (id_detail, id_pesanan, id_menu, jumlah, harga_satuan, subtotal) VALUES (?, ?, ?, ?, ?, ?)'
    );
    [
      ['DTL01', 'PSN01', 'MNU01', 2, 15000, 30000],
      ['DTL02', 'PSN01', 'MNU06', 2, 4000, 8000],
      ['DTL03', 'PSN02', 'MNU02', 1, 17000, 17000],
      ['DTL04', 'PSN02', 'MNU03', 1, 4000, 4000],
      ['DTL05', 'PSN03', 'MNU09', 3, 20000, 60000],
      ['DTL06', 'PSN04', 'MNU01', 1, 15000, 15000],
      ['DTL07', 'PSN04', 'MNU04', 2, 2000, 4000],
      ['DTL08', 'PSN04', 'MNU07', 1, 6000, 6000],
      ['DTL09', 'PSN05', 'MNU02', 2, 17000, 34000],
      ['DTL10', 'PSN05', 'MNU08', 2, 3000, 6000],
      ['DTL11', 'PSN05', 'MNU06', 2, 4000, 8000],
      ['DTL12', 'PSN06', 'MNU01', 1, 15000, 15000],
      ['DTL13', 'PSN06', 'MNU03', 1, 4000, 4000],
      ['DTL14', 'PSN06', 'MNU05', 2, 2000, 4000],
      ['DTL15', 'PSN06', 'MNU06', 1, 4000, 4000],
    ].forEach((row) => insertDetail.run(...row));

    const insertPay = db.prepare(
      'INSERT INTO pembayaran (id_pembayaran, id_pesanan, metode_bayar, jumlah_bayar, tanggal_bayar, status_bayar) VALUES (?, ?, ?, ?, ?, ?)'
    );
    [
      ['BYR01', 'PSN01', 'Tunai', 38000, '2026-10-28', 'Lunas'],
      ['BYR02', 'PSN02', 'QRIS', 21000, '2026-10-28', 'Lunas'],
      ['BYR03', 'PSN03', 'Transfer', 60000, '2026-10-29', 'Lunas'],
      ['BYR04', 'PSN04', 'Tunai', 25000, '2026-10-30', 'Lunas'],
      ['BYR05', 'PSN05', 'QRIS', 48000, '2026-10-31', 'Lunas'],
      ['BYR06', 'PSN06', 'Tunai', 27000, '2026-11-01', 'Lunas'],
    ].forEach((row) => insertPay.run(...row));

    const insertSupplier = db.prepare(
      'INSERT INTO pemasok (id_pemasok, nama_pemasok, kategori_pasokan, no_hp, alamat) VALUES (?, ?, ?, ?, ?)'
    );
    [
      ['PMS01', 'Pengepul Lele Ungaran', 'Ikan Lele Segar', '081325001101', 'Pasar Ungaran, Kab. Semarang'],
      ['PMS02', 'Lapak Bumbu Pasar Johar', 'Cabai, Bawang & Tomat', '081325001102', 'Pasar Johar, Semarang Tengah'],
      ['PMS03', 'Grosir Sembako Banyumanik', 'Beras, Minyak & Gula', '081325001103', 'Jl. Sukun Raya, Banyumanik'],
      ['PMS04', 'Agen Elpiji Maju Jaya', 'Gas Elpiji 3kg', '081325001104', 'Tembalang, Semarang'],
      ['PMS05', 'Suplier Ayam & Bebek Demak', 'Ayam & Bebek Segar', '081325001105', 'Mranggen, Demak'],
    ].forEach((row) => insertSupplier.run(...row));

    const insertBahan = db.prepare(
      'INSERT INTO bahan_baku (id_bahan, nama_bahan, satuan, stok_saat_ini, stok_minimum, harga_rata_rata) VALUES (?, ?, ?, ?, ?, ?)'
    );
    [
      ['BHN01', 'Lele Segar', 'ekor', 45, 25, 4500],
      ['BHN02', 'Ayam Potong', 'potong', 38, 20, 6500],
      ['BHN03', 'Bebek Potong', 'potong', 14, 10, 14500],
      ['BHN04', 'Beras Pulen', 'kg', 18, 10, 14500],
      ['BHN05', 'Minyak Goreng', 'liter', 12, 8, 18000],
      ['BHN06', 'Cabai & Bumbu Sambal', 'kg', 4.5, 3, 42000],
      ['BHN07', 'Tahu & Tempe', 'potong', 30, 20, 800],
      ['BHN08', 'Teh & Gula Pasir', 'porsi', 60, 25, 1100],
    ].forEach((row) => insertBahan.run(...row));

    const insertRecipe = db.prepare(
      'INSERT INTO resep_menu (id_resep, id_menu, id_bahan, takaran_per_porsi) VALUES (?, ?, ?, ?)'
    );
    [
      ['RSP01', 'MNU01', 'BHN01', 1],
      ['RSP02', 'MNU01', 'BHN05', 0.08],
      ['RSP03', 'MNU01', 'BHN06', 0.05],
      ['RSP04', 'MNU02', 'BHN02', 1],
      ['RSP05', 'MNU02', 'BHN05', 0.08],
      ['RSP06', 'MNU02', 'BHN06', 0.05],
      ['RSP11', 'MNU10', 'BHN03', 1],
      ['RSP12', 'MNU10', 'BHN05', 0.1],
      ['RSP13', 'MNU10', 'BHN06', 0.06],
      ['RSP07', 'MNU03', 'BHN04', 0.15],
      ['RSP08', 'MNU04', 'BHN07', 1],
      ['RSP09', 'MNU06', 'BHN08', 1],
      ['RSP10', 'MNU09', 'BHN01', 1],
      ['RSP14', 'MNU09', 'BHN04', 0.15],
      ['RSP15', 'MNU09', 'BHN08', 1],
    ].forEach((row) => insertRecipe.run(...row));

    const insertPurchase = db.prepare(
      'INSERT INTO pembelian_bahan (id_pembelian, tanggal_beli, id_bahan, id_pemasok, jumlah, harga_satuan, total_biaya) VALUES (?, ?, ?, ?, ?, ?, ?)'
    );
    [
      ['PBL01', '2026-10-28', 'BHN01', 'PMS01', 10, 4500, 45000],
      ['PBL02', '2026-10-29', 'BHN05', 'PMS03', 2, 18000, 36000],
      ['PBL03', '2026-10-30', 'BHN06', 'PMS02', 0.5, 42000, 21000],
      ['PBL04', '2026-10-31', 'BHN02', 'PMS05', 5, 6500, 32500],
      ['PBL05', '2026-11-01', 'BHN04', 'PMS03', 2, 14500, 29000],
    ].forEach((row) => insertPurchase.run(...row));
  });

  seedTx();
}

export function getSnapshot(db: Database.Database): WarungSnapshot {
  const kategori = db.prepare('SELECT * FROM kategori_menu ORDER BY id_kategori').all() as KategoriMenu[];
  const menu = db
    .prepare(
      `SELECT m.*, k.nama_kategori
       FROM menu m
       JOIN kategori_menu k ON m.id_kategori = k.id_kategori
       ORDER BY k.id_kategori, m.id_menu`
    )
    .all() as MenuItem[];
  const pelanggan = db.prepare('SELECT * FROM pelanggan ORDER BY id_pelanggan').all() as Pelanggan[];
  const karyawan = db.prepare('SELECT * FROM karyawan ORDER BY id_karyawan').all() as Karyawan[];
  const pesananRows = db.prepare('SELECT * FROM pesanan ORDER BY created_at DESC').all() as Array<{
    id_pesanan: string;
    tanggal_pesan: string;
    created_at: string;
    tipe_pesanan: TipePesanan;
    status_pesanan: StatusPesanan;
    id_pelanggan: string;
    id_karyawan: string;
    catatan: string;
  }>;
  const detailRows = db.prepare('SELECT * FROM detail_pesanan').all() as DetailPesanan[];
  const pembayaranRows = db.prepare('SELECT * FROM pembayaran').all() as Pembayaran[];
  const pemasok = db.prepare('SELECT * FROM pemasok ORDER BY id_pemasok').all() as Pemasok[];
  const bahan_baku = db.prepare('SELECT * FROM bahan_baku ORDER BY id_bahan').all() as BahanBaku[];
  const resep_menu = db
    .prepare(
      `SELECT r.*, m.nama_menu, b.nama_bahan, b.satuan, b.harga_rata_rata
       FROM resep_menu r
       JOIN menu m ON r.id_menu = m.id_menu
       JOIN bahan_baku b ON r.id_bahan = b.id_bahan`
    )
    .all() as ResepMenu[];
  const pembelian_bahan = db
    .prepare(
      `SELECT pb.*, b.nama_bahan, b.satuan, p.nama_pemasok
       FROM pembelian_bahan pb
       JOIN bahan_baku b ON pb.id_bahan = b.id_bahan
       JOIN pemasok p ON pb.id_pemasok = p.id_pemasok
       ORDER BY pb.tanggal_beli DESC, pb.id_pembelian DESC`
    )
    .all() as PembelianBahan[];

  const pesanan = hydrateOrders({
    pesananRows,
    detailRows,
    pembayaranRows,
    pelangganRows: pelanggan,
    karyawanRows: karyawan,
    menuRows: menu,
  });

  // Enrich pelanggan with order counts and total spend
  const custAgg = new Map<string, { count: number; total: number }>();
  for (const p of pesanan) {
    if (p.status_pesanan === 'Batal') continue;
    const prev = custAgg.get(p.id_pelanggan) ?? { count: 0, total: 0 };
    prev.count += 1;
    prev.total += p.total_tagihan;
    custAgg.set(p.id_pelanggan, prev);
  }
  const enrichedPelanggan = pelanggan.map((pl) => ({
    ...pl,
    total_pesanan: custAgg.get(pl.id_pelanggan)?.count ?? 0,
    total_belanja: custAgg.get(pl.id_pelanggan)?.total ?? 0,
  }));

  const sim1 = computeSim1Analytics({
    menu,
    pelanggan: enrichedPelanggan,
    karyawan,
    pesanan,
  });

  const sim2 = computeSim2Analytics({
    menu,
    pesanan,
    bahan_baku,
    resep_menu,
    pembelian_bahan,
    pemasok,
  });

  return {
    mode: 'sqlite',
    kategori,
    menu,
    pelanggan: enrichedPelanggan,
    karyawan,
    pesanan,
    pemasok,
    bahan_baku,
    resep_menu,
    pembelian_bahan,
    sim1,
    sim2,
  };
}

export function nextPrefixedId(db: Database.Database, table: string, column: string, prefix: string, pad = 2): string {
  const rows = db.prepare(`SELECT ${column} as id FROM ${table}`).all() as Array<{ id: string }>;
  let maxNum = 0;
  for (const row of rows) {
    if (row.id.startsWith(prefix)) {
      const parsed = Number.parseInt(row.id.slice(prefix.length), 10);
      if (!Number.isNaN(parsed) && parsed > maxNum) {
        maxNum = parsed;
      }
    }
  }
  const next = maxNum + 1;
  return `${prefix}${String(next).padStart(pad, '0')}`;
}

export function hashPin(pin: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(pin, salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

export function verifyPinHash(pin: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const keyBuf = Buffer.from(keyHex, 'hex');
  const derived = crypto.scryptSync(pin, salt, 64);
  if (keyBuf.length !== derived.length) return false;
  return crypto.timingSafeEqual(keyBuf, derived);
}

export function createOrderInDb(
  db: Database.Database,
  input: {
    nama_pelanggan: string;
    no_hp: string;
    alamat: string;
    tipe_pesanan: TipePesanan;
    metode_bayar: MetodeBayar;
    id_karyawan?: string;
    catatan?: string;
    tukar_poin?: boolean;
    items: Array<{ id_menu: string; jumlah: number }>;
  }
) {
  const tx = db.transaction(() => {
    const cleanPhone = input.no_hp.trim();
    const cleanName = input.nama_pelanggan.trim();
    const cleanAddress = input.alamat.trim() || 'Makan di tempat — Warung Mbak Puji';

    // Nomor HP kosong / placeholder (0000000000) bukan identitas: selalu buat pelanggan baru,
    // supaya nama pelanggan lain tidak tertimpa. Untuk HP asli, cocokkan HP + nama.
    const hasRealPhone = /[1-9]/.test(cleanPhone);
    let existingCustomer = hasRealPhone
      ? (db
          .prepare('SELECT * FROM pelanggan WHERE no_hp = ? AND LOWER(TRIM(nama_pelanggan)) = LOWER(?)')
          .get(cleanPhone, cleanName) as Pelanggan | undefined)
      : undefined;

    let idPelanggan: string;
    if (existingCustomer) {
      idPelanggan = existingCustomer.id_pelanggan;
      db.prepare('UPDATE pelanggan SET alamat = ? WHERE id_pelanggan = ?').run(
        cleanAddress || existingCustomer.alamat,
        idPelanggan
      );
    } else {
      idPelanggan = nextPrefixedId(db, 'pelanggan', 'id_pelanggan', 'PLG');
      db.prepare(
        'INSERT INTO pelanggan (id_pelanggan, nama_pelanggan, no_hp, alamat, poin_loyalitas) VALUES (?, ?, ?, ?, 0)'
      ).run(idPelanggan, cleanName, cleanPhone, cleanAddress);
      existingCustomer = {
        id_pelanggan: idPelanggan,
        nama_pelanggan: cleanName,
        no_hp: cleanPhone,
        alamat: cleanAddress,
        poin_loyalitas: 0,
      };
    }

    const staffId =
      input.id_karyawan &&
      db.prepare('SELECT 1 FROM karyawan WHERE id_karyawan = ?').get(input.id_karyawan)
        ? input.id_karyawan
        : 'KRY01';

    const idPesanan = nextPrefixedId(db, 'pesanan', 'id_pesanan', 'PSN');
    const now = new Date();
    const tanggal = now.toISOString().slice(0, 10);
    const createdAt = now.toISOString();

    db.prepare(
      `INSERT INTO pesanan (id_pesanan, tanggal_pesan, created_at, tipe_pesanan, status_pesanan, id_pelanggan, id_karyawan, catatan)
       VALUES (?, ?, ?, ?, 'Diproses', ?, ?, ?)`
    ).run(idPesanan, tanggal, createdAt, input.tipe_pesanan, idPelanggan, staffId, (input.catatan ?? '').trim());

    let totalTagihan = 0;
    const insertDetail = db.prepare(
      'INSERT INTO detail_pesanan (id_detail, id_pesanan, id_menu, jumlah, harga_satuan, subtotal) VALUES (?, ?, ?, ?, ?, ?)'
    );

    const getMenu = db.prepare('SELECT * FROM menu WHERE id_menu = ?');
    const getRecipes = db.prepare('SELECT * FROM resep_menu WHERE id_menu = ?');
    const deductStock = db.prepare(
      'UPDATE bahan_baku SET stok_saat_ini = MAX(0, stok_saat_ini - ?) WHERE id_bahan = ?'
    );

    for (const item of input.items) {
      const menuRow = getMenu.get(item.id_menu) as MenuItem | undefined;
      if (!menuRow) {
        throw new Error(`Menu ${item.id_menu} tidak ditemukan`);
      }
      if (menuRow.status_stok !== 'Tersedia') {
        throw new Error(`Menu ${menuRow.nama_menu} sedang tidak tersedia`);
      }
      const qty = Math.max(1, Math.floor(item.jumlah));
      const subtotal = menuRow.harga * qty;
      totalTagihan += subtotal;

      const idDetail = nextPrefixedId(db, 'detail_pesanan', 'id_detail', 'DTL');
      insertDetail.run(idDetail, idPesanan, menuRow.id_menu, qty, menuRow.harga, subtotal);

      // Deduct SIM 2 raw materials automatically based on recipe
      const recipes = getRecipes.all(menuRow.id_menu) as ResepMenu[];
      for (const r of recipes) {
        deductStock.run(r.takaran_per_porsi * qty, r.id_bahan);
      }
    }

    // Apply loyalty discount if requested and eligible (>= 10 points -> Rp 5.000 off)
    let poinDelta = Math.floor(totalTagihan / 10000);
    let finalAmount = totalTagihan;
    if (input.tukar_poin && existingCustomer.poin_loyalitas >= 10 && totalTagihan >= 10000) {
      finalAmount = Math.max(0, totalTagihan - 5000);
      poinDelta -= 10;
    }

    db.prepare('UPDATE pelanggan SET poin_loyalitas = MAX(0, poin_loyalitas + ?) WHERE id_pelanggan = ?').run(
      poinDelta,
      idPelanggan
    );

    const idPembayaran = nextPrefixedId(db, 'pembayaran', 'id_pembayaran', 'BYR');
    const statusBayar = input.metode_bayar === 'Tunai' ? 'Lunas' : 'Menunggu Verifikasi';
    db.prepare(
      `INSERT INTO pembayaran (id_pembayaran, id_pesanan, metode_bayar, jumlah_bayar, tanggal_bayar, status_bayar)
       VALUES (?, ?, ?, ?, ?, ?)`
    ).run(idPembayaran, idPesanan, input.metode_bayar, finalAmount, tanggal, statusBayar);

    return {
      id_pesanan: idPesanan,
      id_pelanggan: idPelanggan,
      id_pembayaran: idPembayaran,
      total_tagihan: finalAmount,
      poin_didapat: poinDelta,
    };
  });

  return tx();
}

export function updateOrderStatusInDb(db: Database.Database, idPesanan: string, status: StatusPesanan) {
  const existing = db.prepare('SELECT * FROM pesanan WHERE id_pesanan = ?').get(idPesanan);
  if (!existing) throw new Error('Pesanan tidak ditemukan');
  db.prepare('UPDATE pesanan SET status_pesanan = ? WHERE id_pesanan = ?').run(status, idPesanan);
  if (status === 'Selesai') {
    db.prepare("UPDATE pembayaran SET status_bayar = 'Lunas' WHERE id_pesanan = ?").run(idPesanan);
  }
}

export function updateMenuInDb(
  db: Database.Database,
  idMenu: string,
  updates: {
    nama_menu?: string;
    id_kategori?: string;
    harga?: number;
    status_stok?: StatusStok;
    deskripsi?: string;
    gambar_url?: string;
  }
) {
  const existing = db.prepare('SELECT * FROM menu WHERE id_menu = ?').get(idMenu) as MenuItem | undefined;
  if (!existing) throw new Error('Menu tidak ditemukan');
  db.prepare(
    `UPDATE menu
     SET nama_menu = ?, id_kategori = ?, harga = ?, status_stok = ?, deskripsi = ?, gambar_url = ?
     WHERE id_menu = ?`
  ).run(
    updates.nama_menu?.trim() || existing.nama_menu,
    updates.id_kategori || existing.id_kategori,
    typeof updates.harga === 'number' && updates.harga >= 0 ? Math.round(updates.harga) : existing.harga,
    updates.status_stok || existing.status_stok,
    updates.deskripsi !== undefined ? updates.deskripsi.trim() : existing.deskripsi,
    updates.gambar_url !== undefined ? updates.gambar_url.trim() : existing.gambar_url,
    idMenu
  );
}

export function createMenuInDb(
  db: Database.Database,
  input: {
    nama_menu: string;
    id_kategori: string;
    harga: number;
    status_stok: StatusStok;
    deskripsi: string;
    gambar_url?: string;
  }
) {
  const idMenu = nextPrefixedId(db, 'menu', 'id_menu', 'MNU');
  db.prepare(
    'INSERT INTO menu (id_menu, id_kategori, nama_menu, harga, status_stok, deskripsi, gambar_url) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(
    idMenu,
    input.id_kategori,
    input.nama_menu.trim(),
    Math.max(0, Math.round(input.harga)),
    input.status_stok,
    input.deskripsi.trim(),
    (input.gambar_url || '').trim()
  );
  return idMenu;
}

export function deleteMenuInDb(db: Database.Database, idMenu: string) {
  const used = db.prepare('SELECT COUNT(*) as c FROM detail_pesanan WHERE id_menu = ?').get(idMenu) as { c: number };
  if (used.c > 0) {
    throw new Error('Menu sudah tercatat pada riwayat transaksi. Ubah status stok menjadi Tidak Tersedia.');
  }
  db.prepare('DELETE FROM menu WHERE id_menu = ?').run(idMenu);
}

export function recordPurchaseInDb(
  db: Database.Database,
  input: {
    id_bahan: string;
    id_pemasok: string;
    jumlah: number;
    harga_satuan: number;
    tanggal_beli?: string;
  }
) {
  const tx = db.transaction(() => {
    const idPembelian = nextPrefixedId(db, 'pembelian_bahan', 'id_pembelian', 'PBL');
    const tanggal = input.tanggal_beli || new Date().toISOString().slice(0, 10);
    const totalBiaya = Math.round(input.jumlah * input.harga_satuan);

    db.prepare(
      `INSERT INTO pembelian_bahan (id_pembelian, tanggal_beli, id_bahan, id_pemasok, jumlah, harga_satuan, total_biaya)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    ).run(idPembelian, tanggal, input.id_bahan, input.id_pemasok, input.jumlah, Math.round(input.harga_satuan), totalBiaya);

    db.prepare(
      `UPDATE bahan_baku
       SET stok_saat_ini = stok_saat_ini + ?, harga_rata_rata = ?
       WHERE id_bahan = ?`
    ).run(input.jumlah, Math.round(input.harga_satuan), input.id_bahan);

    return idPembelian;
  });
  return tx();
}
