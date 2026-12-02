import crypto from 'node:crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import type { Karyawan, MetodeBayar, StatusPesanan, StatusStok, TipePesanan } from '../src/types/database';
import {
  createMenuInDb,
  createOrderInDb,
  deleteMenuInDb,
  getDb,
  getSnapshot,
  hashPin,
  nextPrefixedId,
  recordPurchaseInDb,
  updateMenuInDb,
  updateOrderStatusInDb,
  verifyPinHash,
} from './db';

const SESSION_SECRET = process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');

const VALID_TIPE_PESANAN: TipePesanan[] = ['Makan di tempat', 'Bawa pulang', 'Antar'];
const VALID_STATUS_PESANAN: StatusPesanan[] = ['Diproses', 'Selesai', 'Batal'];
const VALID_METODE_BAYAR: MetodeBayar[] = ['Tunai', 'QRIS', 'Transfer'];
const VALID_STATUS_STOK: StatusStok[] = ['Tersedia', 'Tidak Tersedia'];

// SSE clients for real-time updates in local/Express mode
const sseClients = new Set<Response>();

function broadcastEvent(type: string, payload: unknown) {
  const message = `data: ${JSON.stringify({ type, payload, timestamp: new Date().toISOString() })}\n\n`;
  for (const client of sseClients) {
    try {
      client.write(message);
    } catch {
      sseClients.delete(client);
    }
  }
}

function parseEnvPinMap(): Record<string, string> {
  const raw = process.env.STAFF_PIN_HASHES;
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') return parsed as Record<string, string>;
  } catch {
    // ignore malformed env JSON
  }
  return {};
}

function signSessionToken(employee: Karyawan): string {
  const payload = Buffer.from(
    JSON.stringify({
      id_karyawan: employee.id_karyawan,
      nama_karyawan: employee.nama_karyawan,
      jabatan: employee.jabatan,
      exp: Date.now() + 1000 * 60 * 60 * 12,
    })
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  return `${payload}.${sig}`;
}

function verifySessionToken(token: string): { id_karyawan: string; nama_karyawan: string; jabatan: string } | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(payload).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const data = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (typeof data.exp !== 'number' || data.exp < Date.now()) return null;
    return data;
  } catch {
    return null;
  }
}

interface AuthenticatedRequest extends Request {
  staff?: { id_karyawan: string; nama_karyawan: string; jabatan: string };
}

function requireStaffAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const auth = req.headers.authorization;
  if (!auth || !auth.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Sesi karyawan diperlukan. Silakan masuk dengan PIN Karyawan.' });
    return;
  }
  const token = auth.slice(7);
  const staff = verifySessionToken(token);
  if (!staff) {
    res.status(401).json({ error: 'Sesi PIN telah berakhir atau tidak valid. Silakan masuk kembali.' });
    return;
  }
  req.staff = staff;
  next();
}

export function createApiApp(): express.Express {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'ayam-goreng-mbak-puji', timestamp: new Date().toISOString() });
  });

  // Real-time SSE stream
  app.get('/api/events', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    sseClients.add(res);
    res.write(`data: ${JSON.stringify({ type: 'connected', timestamp: new Date().toISOString() })}\n\n`);

    const keepAlive = setInterval(() => {
      try {
        res.write(': ping\n\n');
      } catch {
        clearInterval(keepAlive);
        sseClients.delete(res);
      }
    }, 25000);

    req.on('close', () => {
      clearInterval(keepAlive);
      sseClients.delete(res);
    });
  });

  // Full database snapshot (Master, Transaksi, SIM 1 & SIM 2 Analytics)
  app.get('/api/snapshot', (_req, res) => {
    try {
      const db = getDb();
      const snapshot = getSnapshot(db);
      res.json(snapshot);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal memuat data warung' });
    }
  });

  // Lookup customer by phone number (Customer Loyalty Portal & Checkout autofill)
  app.get('/api/customers/lookup', (req, res) => {
    try {
      const phone = String(req.query.no_hp || '').trim();
      if (!phone) {
        res.status(400).json({ error: 'Nomor HP wajib diisi' });
        return;
      }
      const db = getDb();
      const snapshot = getSnapshot(db);
      const customer = snapshot.pelanggan.find((p) => p.no_hp === phone);
      if (!customer) {
        res.status(404).json({ error: 'Pelanggan belum terdaftar' });
        return;
      }
      const orders = snapshot.pesanan.filter((p) => p.id_pelanggan === customer.id_pelanggan);
      const favMap = new Map<string, { id_menu: string; nama_menu: string; jumlah: number }>();
      for (const o of orders) {
        if (o.status_pesanan === 'Batal') continue;
        for (const item of o.items) {
          const cur = favMap.get(item.id_menu) ?? {
            id_menu: item.id_menu,
            nama_menu: item.nama_menu ?? item.id_menu,
            jumlah: 0,
          };
          cur.jumlah += item.jumlah;
          favMap.set(item.id_menu, cur);
        }
      }
      const favoriteMenus = Array.from(favMap.values()).sort((a, b) => b.jumlah - a.jumlah);
      res.json({ customer, orders, favoriteMenus });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal mencari pelanggan' });
    }
  });

  // Customer Register (Nama, Nomor HP, dan Alamat wajib)
  app.post('/api/customers/register', (req, res) => {
    try {
      const body = req.body ?? {};
      const nama = String(body.nama_pelanggan || '').trim();
      const noHp = String(body.no_hp || '').trim();
      const alamat = String(body.alamat || '').trim();

      if (!nama || !noHp || !alamat) {
        res.status(400).json({ error: 'Nama lengkap, nomor HP, dan alamat wajib diisi.' });
        return;
      }

      const db = getDb();
      const existing = db.prepare('SELECT * FROM pelanggan WHERE no_hp = ?').get(noHp) as
        | { id_pelanggan: string }
        | undefined;
      if (existing) {
        res.status(409).json({ error: 'Nomor HP sudah terdaftar. Silakan masuk melalui tab Login.' });
        return;
      }

      const idPelanggan = nextPrefixedId(db, 'pelanggan', 'id_pelanggan', 'PLG');
      db.prepare(
        'INSERT INTO pelanggan (id_pelanggan, nama_pelanggan, no_hp, alamat, poin_loyalitas) VALUES (?, ?, ?, ?, 0)'
      ).run(idPelanggan, nama, noHp, alamat);

      const customer = db.prepare('SELECT * FROM pelanggan WHERE id_pelanggan = ?').get(idPelanggan);
      broadcastEvent('customer:registered', { id_pelanggan: idPelanggan });
      res.status(201).json({ customer });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal mendaftarkan akun pelanggan' });
    }
  });

  // Customer Login (Wajib menyertakan Nama, Nomor HP, dan Alamat)
  app.post('/api/customers/login', (req, res) => {
    try {
      const body = req.body ?? {};
      const nama = String(body.nama_pelanggan || '').trim();
      const noHp = String(body.no_hp || '').trim();
      const alamat = String(body.alamat || '').trim();

      if (!nama || !noHp || !alamat) {
        res.status(400).json({ error: 'Nama lengkap, nomor HP, dan alamat wajib diisi untuk masuk.' });
        return;
      }

      const db = getDb();
      const existing = db.prepare('SELECT * FROM pelanggan WHERE no_hp = ?').get(noHp) as
        | { id_pelanggan: string; nama_pelanggan: string; no_hp: string; alamat: string; poin_loyalitas: number }
        | undefined;

      if (!existing) {
        res.status(404).json({ error: 'Nomor HP belum terdaftar. Silakan daftar akun baru terlebih dahulu.' });
        return;
      }

      db.prepare('UPDATE pelanggan SET nama_pelanggan = ?, alamat = ? WHERE id_pelanggan = ?').run(
        nama,
        alamat,
        existing.id_pelanggan
      );

      const customer = db.prepare('SELECT * FROM pelanggan WHERE id_pelanggan = ?').get(existing.id_pelanggan);
      broadcastEvent('customer:updated', { id_pelanggan: existing.id_pelanggan });
      res.json({ customer });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal masuk ke akun pelanggan' });
    }
  });

  // Track order by id_pesanan or phone number
  app.get('/api/orders/track', (req, res) => {
    try {
      const q = String(req.query.q || '').trim().toLowerCase();
      const db = getDb();
      const snapshot = getSnapshot(db);
      if (!q) {
        res.json({ orders: snapshot.pesanan.slice(0, 6) });
        return;
      }
      const matched = snapshot.pesanan.filter(
        (p) =>
          p.id_pesanan.toLowerCase().includes(q) ||
          (p.no_hp_pelanggan ?? '').toLowerCase().includes(q) ||
          (p.nama_pelanggan ?? '').toLowerCase().includes(q)
      );
      res.json({ orders: matched });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal melacak pesanan' });
    }
  });

  // Public customer checkout / order submission
  app.post('/api/orders', (req, res) => {
    try {
      const body = req.body ?? {};
      const nama = String(body.nama_pelanggan || '').trim();
      const noHp = String(body.no_hp || '').trim();
      const alamat = String(body.alamat || '').trim();
      const tipe = body.tipe_pesanan as TipePesanan;
      const metode = body.metode_bayar as MetodeBayar;
      const items = Array.isArray(body.items) ? body.items : [];

      if (!nama || !noHp) {
        res.status(400).json({ error: 'Nama pelanggan dan nomor HP wajib diisi.' });
        return;
      }
      if (!VALID_TIPE_PESANAN.includes(tipe)) {
        res.status(400).json({ error: 'Tipe pesanan tidak valid.' });
        return;
      }
      if (!VALID_METODE_BAYAR.includes(metode)) {
        res.status(400).json({ error: 'Metode pembayaran tidak valid.' });
        return;
      }
      if (items.length === 0) {
        res.status(400).json({ error: 'Keranjang pesanan tidak boleh kosong.' });
        return;
      }

      const db = getDb();
      const created = createOrderInDb(db, {
        nama_pelanggan: nama,
        no_hp: noHp,
        alamat: alamat || (tipe === 'Makan di tempat' ? 'Makan di Tempat — Meja Warung' : 'Ambil di Warung'),
        tipe_pesanan: tipe,
        metode_bayar: metode,
        id_karyawan: typeof body.id_karyawan === 'string' ? body.id_karyawan : undefined,
        catatan: typeof body.catatan === 'string' ? body.catatan : '',
        tukar_poin: Boolean(body.tukar_poin),
        items: items.map((i: { id_menu?: string; jumlah?: number }) => ({
          id_menu: String(i.id_menu || ''),
          jumlah: Number(i.jumlah || 1),
        })),
      });

      broadcastEvent('order:created', { id_pesanan: created.id_pesanan });
      res.status(201).json(created);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal membuat pesanan' });
    }
  });

  // Employee PIN Auth Status (no secret leaked)
  app.get('/api/auth/status', (_req, res) => {
    try {
      const db = getDb();
      const envPins = parseEnvPinMap();
      const dbCreds = db.prepare('SELECT id_karyawan FROM staff_credentials').all() as Array<{ id_karyawan: string }>;
      const envSet = new Set(Object.keys(envPins));
      const dbSet = new Set(dbCreds.map((c) => c.id_karyawan));

      const employees = (db.prepare('SELECT * FROM karyawan ORDER BY id_karyawan').all() as Karyawan[]).map((emp) => ({
        ...emp,
        has_pin: envSet.has(emp.id_karyawan) || dbSet.has(emp.id_karyawan),
      }));

      const configured = envSet.size > 0 || dbSet.size > 0;
      res.json({ configured, employees });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal memeriksa status PIN' });
    }
  });

  // First-Run Employee PIN Setup / Bootstrap (locks automatically once claimed)
  app.post('/api/auth/bootstrap-pins', (req, res) => {
    try {
      const db = getDb();
      const envPins = parseEnvPinMap();
      const existingCount = (db.prepare('SELECT COUNT(*) as c FROM staff_credentials').get() as { c: number }).c;

      if (Object.keys(envPins).length > 0 || existingCount > 0) {
        res.status(409).json({ error: 'PIN Karyawan sudah diaktifkan sebelumnya. Silakan masuk menggunakan PIN.' });
        return;
      }

      const pin = String(req.body?.pin || '').trim();
      const idKaryawan = String(req.body?.id_karyawan || 'KRY06').trim();
      const applyAll = Boolean(req.body?.apply_all ?? true);

      if (!/^\d{4,8}$/.test(pin)) {
        res.status(400).json({ error: 'PIN harus berupa 4 hingga 8 digit angka.' });
        return;
      }

      const employee = db.prepare('SELECT * FROM karyawan WHERE id_karyawan = ?').get(idKaryawan) as
        | Karyawan
        | undefined;
      if (!employee) {
        res.status(404).json({ error: 'Data karyawan tidak ditemukan.' });
        return;
      }

      const insertCred = db.prepare(
        'INSERT OR REPLACE INTO staff_credentials (id_karyawan, pin_hash, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP)'
      );
      if (applyAll) {
        const allStaff = db.prepare('SELECT id_karyawan FROM karyawan').all() as Array<{ id_karyawan: string }>;
        const tx = db.transaction(() => {
          for (const st of allStaff) {
            insertCred.run(st.id_karyawan, hashPin(pin));
          }
        });
        tx();
      } else {
        insertCred.run(employee.id_karyawan, hashPin(pin));
      }

      const token = signSessionToken(employee);
      res.status(201).json({ token, employee });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal mengaktifkan PIN' });
    }
  });

  // Employee PIN Login (PIN Toko saja atau dengan id_karyawan)
  app.post('/api/auth/pin', (req, res) => {
    try {
      const idKaryawan = String(req.body?.id_karyawan || '').trim();
      const pin = String(req.body?.pin || '').trim();
      if (!pin) {
        res.status(400).json({ error: 'Masukkan PIN Toko.' });
        return;
      }

      const db = getDb();
      const envPins = parseEnvPinMap();
      const dbCreds = db.prepare('SELECT id_karyawan, pin_hash FROM staff_credentials').all() as Array<{
        id_karyawan: string;
        pin_hash: string;
      }>;
      const dbMap = new Map(dbCreds.map((c) => [c.id_karyawan, c.pin_hash]));

      const allStaff = db.prepare('SELECT * FROM karyawan ORDER BY id_karyawan').all() as Karyawan[];
      const candidates = idKaryawan
        ? allStaff.filter((e) => e.id_karyawan === idKaryawan)
        : [
            ...allStaff.filter((e) => e.jabatan === 'Kasir'),
            ...allStaff.filter((e) => e.jabatan !== 'Kasir'),
          ];

      const matched = candidates.find((emp) => {
        const storedHash = envPins[emp.id_karyawan] ?? dbMap.get(emp.id_karyawan);
        return Boolean(storedHash && verifyPinHash(pin, storedHash));
      });

      if (!matched) {
        res.status(401).json({ error: 'PIN Toko salah.' });
        return;
      }

      const token = signSessionToken(matched);
      res.json({ token, employee: matched });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal verifikasi PIN' });
    }
  });

  // Update employee PIN (requires Pemilik or authenticated staff)
  app.post('/api/auth/update-pin', requireStaffAuth, (req: AuthenticatedRequest, res) => {
    try {
      const targetId = String(req.body?.id_karyawan || '').trim();
      const newPin = String(req.body?.pin || '').trim();
      if (!/^\d{4,8}$/.test(newPin)) {
        res.status(400).json({ error: 'PIN baru harus 4 hingga 8 digit angka.' });
        return;
      }
      if (req.staff?.jabatan !== 'Pemilik' && req.staff?.id_karyawan !== targetId) {
        res.status(403).json({ error: 'Hanya Pemilik yang dapat mengubah PIN karyawan lain.' });
        return;
      }
      const db = getDb();
      const exists = db.prepare('SELECT 1 FROM karyawan WHERE id_karyawan = ?').get(targetId);
      if (!exists) {
        res.status(404).json({ error: 'Karyawan tidak ditemukan.' });
        return;
      }
      db.prepare(
        'INSERT OR REPLACE INTO staff_credentials (id_karyawan, pin_hash, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP)'
      ).run(targetId, hashPin(newPin));
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Gagal memperbarui PIN' });
    }
  });

  // Admin: Assign / update staff serving an order
  app.patch('/api/orders/:id/staff', requireStaffAuth, (req, res) => {
    try {
      const idKaryawan = String(req.body?.id_karyawan || '').trim();
      if (!idKaryawan) {
        res.status(400).json({ error: 'ID karyawan wajib diisi.' });
        return;
      }
      const db = getDb();
      db.prepare('UPDATE pesanan SET id_karyawan = ? WHERE id_pesanan = ?').run(idKaryawan, req.params.id);
      broadcastEvent('order:updated', { id_pesanan: req.params.id, id_karyawan: idKaryawan });
      res.json({ ok: true });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal memperbarui staf pesanan' });
    }
  });

  // Admin: Update Order Status
  app.patch('/api/orders/:id/status', requireStaffAuth, (req, res) => {
    try {
      const status = req.body?.status_pesanan as StatusPesanan;
      if (!VALID_STATUS_PESANAN.includes(status)) {
        res.status(400).json({ error: 'Status pesanan tidak valid.' });
        return;
      }
      const db = getDb();
      updateOrderStatusInDb(db, req.params.id, status);
      broadcastEvent('order:updated', { id_pesanan: req.params.id, status_pesanan: status });
      res.json({ ok: true });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal mengubah status pesanan' });
    }
  });

  // Admin: Verify payment
  app.patch('/api/orders/:id/payment', requireStaffAuth, (req, res) => {
    try {
      const statusBayar = req.body?.status_bayar === 'Lunas' ? 'Lunas' : 'Menunggu Verifikasi';
      const db = getDb();
      db.prepare('UPDATE pembayaran SET status_bayar = ? WHERE id_pesanan = ?').run(statusBayar, req.params.id);
      broadcastEvent('order:updated', { id_pesanan: req.params.id, status_bayar: statusBayar });
      res.json({ ok: true });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal memverifikasi pembayaran' });
    }
  });

  // Admin: Menu CRUD
  app.post('/api/menu', requireStaffAuth, (req, res) => {
    try {
      const body = req.body ?? {};
      const status = (body.status_stok || 'Tersedia') as StatusStok;
      if (!VALID_STATUS_STOK.includes(status)) {
        res.status(400).json({ error: 'Status stok tidak valid.' });
        return;
      }
      if (!body.nama_menu || !body.id_kategori || typeof body.harga !== 'number') {
        res.status(400).json({ error: 'Nama menu, kategori, dan harga wajib diisi.' });
        return;
      }
      const db = getDb();
      const idMenu = createMenuInDb(db, {
        nama_menu: String(body.nama_menu),
        id_kategori: String(body.id_kategori),
        harga: Number(body.harga),
        status_stok: status,
        deskripsi: String(body.deskripsi || ''),
        gambar_url: typeof body.gambar_url === 'string' ? body.gambar_url : '',
      });
      broadcastEvent('menu:updated', { id_menu: idMenu });
      res.status(201).json({ id_menu: idMenu });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal menambah menu' });
    }
  });

  app.patch('/api/menu/:id', requireStaffAuth, (req, res) => {
    try {
      const body = req.body ?? {};
      if (body.status_stok && !VALID_STATUS_STOK.includes(body.status_stok)) {
        res.status(400).json({ error: 'Status stok tidak valid.' });
        return;
      }
      const db = getDb();
      updateMenuInDb(db, req.params.id, {
        nama_menu: typeof body.nama_menu === 'string' ? body.nama_menu : undefined,
        id_kategori: typeof body.id_kategori === 'string' ? body.id_kategori : undefined,
        harga: typeof body.harga === 'number' ? body.harga : undefined,
        status_stok: body.status_stok,
        deskripsi: typeof body.deskripsi === 'string' ? body.deskripsi : undefined,
        gambar_url: typeof body.gambar_url === 'string' ? body.gambar_url : undefined,
      });
      broadcastEvent('menu:updated', { id_menu: req.params.id });
      res.json({ ok: true });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal memperbarui menu' });
    }
  });

  app.delete('/api/menu/:id', requireStaffAuth, (req, res) => {
    try {
      const db = getDb();
      deleteMenuInDb(db, req.params.id);
      broadcastEvent('menu:updated', { id_menu: req.params.id });
      res.json({ ok: true });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal menghapus menu' });
    }
  });

  // Admin: SIM 2 Bahan Baku & Pembelian Bahan & Pemasok
  app.post('/api/sim2/pembelian', requireStaffAuth, (req, res) => {
    try {
      const body = req.body ?? {};
      const jumlah = Number(body.jumlah);
      const hargaSatuan = Number(body.harga_satuan);
      if (!body.id_bahan || !body.id_pemasok || !(jumlah > 0) || !(hargaSatuan >= 0)) {
        res.status(400).json({ error: 'Data pembelian bahan tidak lengkap.' });
        return;
      }
      const db = getDb();
      const id = recordPurchaseInDb(db, {
        id_bahan: String(body.id_bahan),
        id_pemasok: String(body.id_pemasok),
        jumlah,
        harga_satuan: hargaSatuan,
        tanggal_beli: typeof body.tanggal_beli === 'string' ? body.tanggal_beli : undefined,
      });
      broadcastEvent('inventory:updated', { id_pembelian: id });
      res.status(201).json({ id_pembelian: id });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal mencatat pembelian bahan' });
    }
  });

  app.post('/api/sim2/pemasok', requireStaffAuth, (req, res) => {
    try {
      const body = req.body ?? {};
      if (!body.nama_pemasok || !body.kategori_pasokan) {
        res.status(400).json({ error: 'Nama pemasok dan kategori pasokan wajib diisi.' });
        return;
      }
      const db = getDb();
      const id = nextPrefixedId(db, 'pemasok', 'id_pemasok', 'PMS');
      db.prepare('INSERT INTO pemasok (id_pemasok, nama_pemasok, kategori_pasokan, no_hp, alamat) VALUES (?, ?, ?, ?, ?)').run(
        id,
        String(body.nama_pemasok).trim(),
        String(body.kategori_pasokan).trim(),
        String(body.no_hp || '').trim(),
        String(body.alamat || '').trim()
      );
      broadcastEvent('inventory:updated', { id_pemasok: id });
      res.status(201).json({ id_pemasok: id });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Gagal menambah pemasok' });
    }
  });

  return app;
}
