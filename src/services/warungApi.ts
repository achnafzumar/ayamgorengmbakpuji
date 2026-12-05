import { isSupabaseConfigured, supabase } from '../lib/supabase';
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
  Pesanan,
  ResepMenu,
  StatusPesanan,
  StatusStok,
  TipePesanan,
  WarungSnapshot,
} from '../types/database';
import { computeSim1Analytics, computeSim2Analytics, hydrateOrders } from '../utils/analytics';

export function formatRupiah(amount: number): string {
  return `Rp ${Math.round(amount).toLocaleString('id-ID')}`;
}

export function formatDateId(dateStr: string): string {
  if (!dateStr) return '-';
  const d = new Date(dateStr.includes('T') ? dateStr : `${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
}

function nextId(existingIds: string[], prefix: string, pad = 2): string {
  let max = 0;
  for (const id of existingIds) {
    if (id.startsWith(prefix)) {
      const n = Number.parseInt(id.slice(prefix.length), 10);
      if (!Number.isNaN(n) && n > max) max = n;
    }
  }
  return `${prefix}${String(max + 1).padStart(pad, '0')}`;
}

const IMAGE_BY_MENU: Record<string, string> = {
  MNU01: '/assets/images/menu_pecel_lele_1796133131749.jpg',
  MNU02: '/assets/images/menu_pecel_ayam_1796133131353.jpg',
  MNU09: '/assets/images/menu_paket_hemat_1796133132768.jpg',
  MNU10: '/assets/images/menu_bebek_goreng_1796133132651.jpg',
};

export async function fetchSnapshot(): Promise<WarungSnapshot> {
  if (isSupabaseConfigured && supabase) {
    const [
      { data: kat, error: e1 },
      { data: mnu, error: e2 },
      { data: plg, error: e3 },
      { data: kry, error: e4 },
      { data: psn, error: e5 },
      { data: dtl, error: e6 },
      { data: byr, error: e7 },
      { data: pms, error: e8 },
      { data: bhn, error: e9 },
      { data: rsp, error: e10 },
      { data: pbl, error: e11 },
    ] = await Promise.all([
      supabase.from('kategori_menu').select('*').order('id_kategori'),
      supabase.from('menu').select('*').order('id_kategori').order('id_menu'),
      supabase.from('pelanggan').select('*').order('id_pelanggan'),
      supabase.from('karyawan').select('*').order('id_karyawan'),
      supabase.from('pesanan').select('*').order('created_at', { ascending: false }),
      supabase.from('detail_pesanan').select('*'),
      supabase.from('pembayaran').select('*'),
      supabase.from('pemasok').select('*').order('id_pemasok'),
      supabase.from('bahan_baku').select('*').order('id_bahan'),
      supabase.from('resep_menu').select('*'),
      supabase.from('pembelian_bahan').select('*').order('tanggal_beli', { ascending: false }),
    ]);

    const firstErr = e1 || e2 || e3 || e4 || e5 || e6 || e7 || e8 || e9 || e10 || e11;
    if (firstErr) {
      throw new Error(`Supabase query error: ${firstErr.message}`);
    }

    const kategori = (kat ?? []) as KategoriMenu[];
    const katMap = new Map(kategori.map((k) => [k.id_kategori, k.nama_kategori]));
    const menu = ((mnu ?? []) as MenuItem[]).map((m) => ({
      ...m,
      nama_kategori: katMap.get(m.id_kategori) ?? m.id_kategori,
      gambar_url: m.gambar_url || IMAGE_BY_MENU[m.id_menu] || '',
    }));

    const pelangganRaw = (plg ?? []) as Pelanggan[];
    const karyawan = (kry ?? []) as Karyawan[];
    const pesanan = hydrateOrders({
      pesananRows: (psn ?? []) as Array<{
        id_pesanan: string;
        tanggal_pesan: string;
        created_at: string;
        tipe_pesanan: TipePesanan;
        status_pesanan: StatusPesanan;
        id_pelanggan: string;
        id_karyawan: string;
        catatan: string;
      }>,
      detailRows: (dtl ?? []) as DetailPesanan[],
      pembayaranRows: (byr ?? []) as Pembayaran[],
      pelangganRows: pelangganRaw,
      karyawanRows: karyawan,
      menuRows: menu,
    });

    const custAgg = new Map<string, { count: number; total: number }>();
    for (const p of pesanan) {
      if (p.status_pesanan === 'Batal') continue;
      const cur = custAgg.get(p.id_pelanggan) ?? { count: 0, total: 0 };
      cur.count += 1;
      cur.total += p.total_tagihan;
      custAgg.set(p.id_pelanggan, cur);
    }
    const pelanggan = pelangganRaw.map((pl) => ({
      ...pl,
      total_pesanan: custAgg.get(pl.id_pelanggan)?.count ?? 0,
      total_belanja: custAgg.get(pl.id_pelanggan)?.total ?? 0,
    }));

    const pemasok = (pms ?? []) as Pemasok[];
    const bahan_baku = (bhn ?? []) as BahanBaku[];
    const menuMap = new Map(menu.map((m) => [m.id_menu, m.nama_menu]));
    const bahanMap = new Map(bahan_baku.map((b) => [b.id_bahan, b]));
    const pemasokMap = new Map(pemasok.map((pm) => [pm.id_pemasok, pm.nama_pemasok]));

    const resep_menu = ((rsp ?? []) as ResepMenu[]).map((r) => ({
      ...r,
      nama_menu: menuMap.get(r.id_menu) ?? r.id_menu,
      nama_bahan: bahanMap.get(r.id_bahan)?.nama_bahan ?? r.id_bahan,
      satuan: bahanMap.get(r.id_bahan)?.satuan ?? '',
      harga_rata_rata: bahanMap.get(r.id_bahan)?.harga_rata_rata ?? 0,
    }));

    const pembelian_bahan = ((pbl ?? []) as PembelianBahan[]).map((pb) => ({
      ...pb,
      nama_bahan: bahanMap.get(pb.id_bahan)?.nama_bahan ?? pb.id_bahan,
      satuan: bahanMap.get(pb.id_bahan)?.satuan ?? '',
      nama_pemasok: pemasokMap.get(pb.id_pemasok) ?? pb.id_pemasok,
    }));

    return {
      mode: 'supabase',
      kategori,
      menu,
      pelanggan,
      karyawan,
      pesanan,
      pemasok,
      bahan_baku,
      resep_menu,
      pembelian_bahan,
      sim1: computeSim1Analytics({ menu, pelanggan, karyawan, pesanan }),
      sim2: computeSim2Analytics({ menu, pesanan, bahan_baku, resep_menu, pembelian_bahan, pemasok }),
    };
  }

  const res = await fetch('/api/snapshot');
  if (!res.ok) {
    throw new Error('Gagal mengambil data dari server warung.');
  }
  return (await res.json()) as WarungSnapshot;
}

export async function createOrder(input: {
  nama_pelanggan: string;
  no_hp: string;
  alamat: string;
  tipe_pesanan: TipePesanan;
  metode_bayar: MetodeBayar;
  id_karyawan?: string;
  catatan?: string;
  tukar_poin?: boolean;
  items: Array<{ id_menu: string; jumlah: number }>;
}): Promise<{ id_pesanan: string; total_tagihan: number; poin_didapat: number }> {
  if (isSupabaseConfigured && supabase) {
    const snap = await fetchSnapshot();
    const cleanPhone = input.no_hp.trim();
    const cleanName = input.nama_pelanggan.trim();
    // HP kosong / placeholder bukan identitas: selalu buat pelanggan baru agar nama tidak tertimpa.
    const hasRealPhone = /[1-9]/.test(cleanPhone);
    const existingCust = hasRealPhone
      ? snap.pelanggan.find(
          (p) => p.no_hp === cleanPhone && p.nama_pelanggan.trim().toLowerCase() === cleanName.toLowerCase()
        )
      : undefined;
    let idPelanggan = existingCust?.id_pelanggan;

    if (idPelanggan) {
      await supabase
        .from('pelanggan')
        .update({
          alamat: input.alamat.trim() || existingCust?.alamat || 'Makan di tempat',
        })
        .eq('id_pelanggan', idPelanggan);
    } else {
      idPelanggan = nextId(
        snap.pelanggan.map((p) => p.id_pelanggan),
        'PLG'
      );
      const { error: custErr } = await supabase.from('pelanggan').insert({
        id_pelanggan: idPelanggan,
        nama_pelanggan: input.nama_pelanggan.trim(),
        no_hp: cleanPhone,
        alamat: input.alamat.trim() || 'Makan di tempat — Warung Mbak Puji',
        poin_loyalitas: 0,
      });
      if (custErr) throw new Error(custErr.message);
    }

    const idPesanan = nextId(
      snap.pesanan.map((p) => p.id_pesanan),
      'PSN'
    );
    const today = new Date().toISOString().slice(0, 10);
    const { error: orderErr } = await supabase.from('pesanan').insert({
      id_pesanan: idPesanan,
      tanggal_pesan: today,
      created_at: new Date().toISOString(),
      tipe_pesanan: input.tipe_pesanan,
      status_pesanan: 'Diproses',
      id_pelanggan: idPelanggan,
      id_karyawan: input.id_karyawan || 'KRY01',
      catatan: input.catatan ?? '',
    });
    if (orderErr) throw new Error(orderErr.message);

    const { data: allDtl } = await supabase.from('detail_pesanan').select('id_detail');
    const detailIds = (allDtl ?? []).map((d: { id_detail: string }) => d.id_detail);
    let totalTagihan = 0;

    for (const item of input.items) {
      const m = snap.menu.find((x) => x.id_menu === item.id_menu);
      if (!m || m.status_stok !== 'Tersedia') {
        throw new Error(`Menu ${m?.nama_menu ?? item.id_menu} sedang tidak tersedia`);
      }
      const idDetail = nextId(detailIds, 'DTL');
      detailIds.push(idDetail);
      const qty = Math.max(1, Math.floor(item.jumlah));
      const subtotal = m.harga * qty;
      totalTagihan += subtotal;

      const { error: dErr } = await supabase.from('detail_pesanan').insert({
        id_detail: idDetail,
        id_pesanan: idPesanan,
        id_menu: m.id_menu,
        jumlah: qty,
        harga_satuan: m.harga,
        subtotal,
      });
      if (dErr) throw new Error(dErr.message);
    }

    let poinDelta = Math.floor(totalTagihan / 10000);
    let finalAmount = totalTagihan;
    const curPoints = existingCust?.poin_loyalitas ?? 0;
    if (input.tukar_poin && curPoints >= 10 && totalTagihan >= 10000) {
      finalAmount = Math.max(0, totalTagihan - 5000);
      poinDelta -= 10;
    }

    await supabase
      .from('pelanggan')
      .update({ poin_loyalitas: Math.max(0, curPoints + poinDelta) })
      .eq('id_pelanggan', idPelanggan);

    const { data: allPay } = await supabase.from('pembayaran').select('id_pembayaran');
    const idPembayaran = nextId(
      (allPay ?? []).map((p: { id_pembayaran: string }) => p.id_pembayaran),
      'BYR'
    );
    const { error: payErr } = await supabase.from('pembayaran').insert({
      id_pembayaran: idPembayaran,
      id_pesanan: idPesanan,
      metode_bayar: input.metode_bayar,
      jumlah_bayar: finalAmount,
      tanggal_bayar: today,
      status_bayar: input.metode_bayar === 'Tunai' ? 'Lunas' : 'Menunggu Verifikasi',
    });
    if (payErr) throw new Error(payErr.message);

    return { id_pesanan: idPesanan, total_tagihan: finalAmount, poin_didapat: poinDelta };
  }

  const res = await fetch('/api/orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Gagal membuat pesanan');
  return data;
}

export async function updateOrderStaff(
  idPesanan: string,
  idKaryawan: string,
  token: string
): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase
      .from('pesanan')
      .update({ id_karyawan: idKaryawan })
      .eq('id_pesanan', idPesanan);
    if (error) throw new Error(error.message);
    return;
  }
  const res = await fetch(`/api/orders/${encodeURIComponent(idPesanan)}/staff`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ id_karyawan: idKaryawan }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Gagal mengubah staf pelayan pesanan');
}

export async function updateOrderStatus(idPesanan: string, status: StatusPesanan, token: string): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.from('pesanan').update({ status_pesanan: status }).eq('id_pesanan', idPesanan);
    if (error) throw new Error(error.message);
    if (status === 'Selesai') {
      await supabase.from('pembayaran').update({ status_bayar: 'Lunas' }).eq('id_pesanan', idPesanan);
    }
    return;
  }
  const res = await fetch(`/api/orders/${encodeURIComponent(idPesanan)}/status`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ status_pesanan: status }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Gagal memperbarui status pesanan');
}

export async function verifyOrderPayment(
  idPesanan: string,
  statusBayar: 'Lunas' | 'Menunggu Verifikasi',
  token: string
): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.from('pembayaran').update({ status_bayar: statusBayar }).eq('id_pesanan', idPesanan);
    if (error) throw new Error(error.message);
    return;
  }
  const res = await fetch(`/api/orders/${encodeURIComponent(idPesanan)}/payment`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ status_bayar: statusBayar }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Gagal memperbarui status pembayaran');
}

export async function createMenuItem(
  input: {
    nama_menu: string;
    id_kategori: string;
    harga: number;
    status_stok: StatusStok;
    deskripsi: string;
    gambar_url?: string;
  },
  token: string
): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { data: rows } = await supabase.from('menu').select('id_menu');
    const idMenu = nextId(
      (rows ?? []).map((r: { id_menu: string }) => r.id_menu),
      'MNU'
    );
    const { error } = await supabase.from('menu').insert({
      id_menu: idMenu,
      ...input,
      gambar_url: input.gambar_url?.trim() || '',
    });
    if (error) throw new Error(error.message);
    return;
  }
  const res = await fetch('/api/menu', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(input),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Gagal menambah menu');
}

export async function updateMenuItem(
  idMenu: string,
  updates: Partial<{
    nama_menu: string;
    id_kategori: string;
    harga: number;
    status_stok: StatusStok;
    deskripsi: string;
    gambar_url: string;
  }>,
  token: string
): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.from('menu').update(updates).eq('id_menu', idMenu);
    if (error) throw new Error(error.message);
    return;
  }
  const res = await fetch(`/api/menu/${encodeURIComponent(idMenu)}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(updates),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Gagal memperbarui menu');
}

export async function deleteMenuItem(idMenu: string, token: string): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { error } = await supabase.from('menu').delete().eq('id_menu', idMenu);
    if (error) throw new Error(error.message);
    return;
  }
  const res = await fetch(`/api/menu/${encodeURIComponent(idMenu)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Gagal menghapus menu');
}

export async function recordMaterialPurchase(
  input: { id_bahan: string; id_pemasok: string; jumlah: number; harga_satuan: number; tanggal_beli?: string },
  token: string
): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { data: rows } = await supabase.from('pembelian_bahan').select('id_pembelian');
    const idPembelian = nextId(
      (rows ?? []).map((r: { id_pembelian: string }) => r.id_pembelian),
      'PBL'
    );
    const totalBiaya = Math.round(input.jumlah * input.harga_satuan);
    const { error } = await supabase.from('pembelian_bahan').insert({
      id_pembelian: idPembelian,
      tanggal_beli: input.tanggal_beli || new Date().toISOString().slice(0, 10),
      id_bahan: input.id_bahan,
      id_pemasok: input.id_pemasok,
      jumlah: input.jumlah,
      harga_satuan: Math.round(input.harga_satuan),
      total_biaya: totalBiaya,
    });
    if (error) throw new Error(error.message);

    const { data: curBhn } = await supabase.from('bahan_baku').select('stok_saat_ini').eq('id_bahan', input.id_bahan).single();
    const newStock = Number(curBhn?.stok_saat_ini ?? 0) + input.jumlah;
    await supabase
      .from('bahan_baku')
      .update({ stok_saat_ini: newStock, harga_rata_rata: Math.round(input.harga_satuan) })
      .eq('id_bahan', input.id_bahan);
    return;
  }
  const res = await fetch('/api/sim2/pembelian', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(input),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Gagal mencatat pembelian bahan');
}

export async function createSupplier(
  input: { nama_pemasok: string; kategori_pasokan: string; no_hp: string; alamat: string },
  token: string
): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const { data: rows } = await supabase.from('pemasok').select('id_pemasok');
    const idPemasok = nextId(
      (rows ?? []).map((r: { id_pemasok: string }) => r.id_pemasok),
      'PMS'
    );
    const { error } = await supabase.from('pemasok').insert({ id_pemasok: idPemasok, ...input });
    if (error) throw new Error(error.message);
    return;
  }
  const res = await fetch('/api/sim2/pemasok', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(input),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Gagal menambah pemasok');
}

const LOCAL_STAFF_PINS_KEY = 'mbakpuji_staff_pins';

async function hashPinClient(pin: string): Promise<string> {
  const bytes = new TextEncoder().encode(`mbakpuji-pin:${pin}`);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function readLocalStaffPins(): Record<string, string> {
  try {
    const raw = localStorage.getItem(LOCAL_STAFF_PINS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function writeLocalStaffPins(map: Record<string, string>): void {
  try {
    localStorage.setItem(LOCAL_STAFF_PINS_KEY, JSON.stringify(map));
  } catch {
    // ignore storage errors
  }
}

export async function fetchAuthStatus(): Promise<{ configured: boolean; employees: Karyawan[] }> {
  if (isSupabaseConfigured && supabase) {
    const { data: employees, error: empErr } = await supabase
      .from('karyawan')
      .select('*')
      .order('id_karyawan');
    if (empErr) throw new Error(`Gagal memuat data karyawan: ${empErr.message}`);

    const { data: creds, error: credErr } = await supabase
      .from('staff_credentials')
      .select('id_karyawan');

    if (!credErr && creds) {
      return {
        configured: creds.length > 0,
        employees: (employees ?? []) as Karyawan[],
      };
    }

    // Fallback ke localStorage jika tabel staff_credentials belum dibuat di Supabase
    const localPins = readLocalStaffPins();
    return {
      configured: Object.keys(localPins).length > 0,
      employees: (employees ?? []) as Karyawan[],
    };
  }

  const res = await fetch('/api/auth/status');
  if (!res.ok) {
    throw new Error('Gagal memuat status autentikasi karyawan');
  }
  return res.json();
}

export async function bootstrapStaffPins(input: {
  id_karyawan: string;
  pin: string;
  apply_all: boolean;
}): Promise<{ token: string; employee: Karyawan }> {
  if (isSupabaseConfigured && supabase) {
    const { data: employees, error: empErr } = await supabase
      .from('karyawan')
      .select('*')
      .order('id_karyawan');
    if (empErr) throw new Error(empErr.message);

    const allStaff = (employees ?? []) as Karyawan[];
    const employee = allStaff.find((e) => e.id_karyawan === input.id_karyawan);
    if (!employee) throw new Error('Data karyawan tidak ditemukan.');

    const pinHash = await hashPinClient(input.pin);
    const targets = input.apply_all ? allStaff : [employee];

    const { error: upsertErr } = await supabase.from('staff_credentials').upsert(
      targets.map((st) => ({
        id_karyawan: st.id_karyawan,
        pin_hash: pinHash,
        updated_at: new Date().toISOString(),
      }))
    );

    if (upsertErr) {
      // Fallback ke localStorage bila tabel staff_credentials belum dibuat
      const map = readLocalStaffPins();
      for (const st of targets) map[st.id_karyawan] = pinHash;
      writeLocalStaffPins(map);
    }

    return { token: `supabase-staff-${employee.id_karyawan}`, employee };
  }

  const res = await fetch('/api/auth/bootstrap-pins', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Gagal mengaktifkan PIN');
  return data;
}

export async function verifyStaffPin(input: {
  id_karyawan?: string;
  pin: string;
}): Promise<{ token: string; employee: Karyawan }> {
  if (isSupabaseConfigured && supabase) {
    const { data: employees, error: empErr } = await supabase
      .from('karyawan')
      .select('*')
      .order('id_karyawan');
    if (empErr) throw new Error(empErr.message);

    const allStaff = (employees ?? []) as Karyawan[];
    const pinHash = await hashPinClient(input.pin);

    const { data: creds, error: credErr } = await supabase
      .from('staff_credentials')
      .select('id_karyawan, pin_hash');

    const hashByStaff = new Map<string, string>();
    if (!credErr && creds) {
      for (const c of creds as Array<{ id_karyawan: string; pin_hash: string }>) {
        hashByStaff.set(c.id_karyawan, c.pin_hash);
      }
    } else {
      const localMap = readLocalStaffPins();
      for (const [k, v] of Object.entries(localMap)) {
        hashByStaff.set(k, v);
      }
    }

    if (input.id_karyawan) {
      const employee = allStaff.find((e) => e.id_karyawan === input.id_karyawan);
      if (!employee) throw new Error('Karyawan tidak ditemukan.');
      if (hashByStaff.get(employee.id_karyawan) !== pinHash) {
        throw new Error('PIN Toko salah.');
      }
      return { token: `supabase-staff-${employee.id_karyawan}`, employee };
    }

    // Prioritaskan akun Kasir jika PIN Toko dipakai bersama
    const prioritized = [
      ...allStaff.filter((e) => e.jabatan === 'Kasir'),
      ...allStaff.filter((e) => e.jabatan !== 'Kasir'),
    ];
    const matched = prioritized.find((e) => hashByStaff.get(e.id_karyawan) === pinHash);
    if (!matched) {
      throw new Error('PIN Toko salah. Silakan periksa kembali PIN Anda.');
    }

    return { token: `supabase-staff-${matched.id_karyawan}`, employee: matched };
  }

  const res = await fetch('/api/auth/pin', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'PIN Toko tidak valid');
  return data;
}

export async function updateStaffPin(
  input: { id_karyawan: string; pin: string },
  token: string
): Promise<void> {
  if (isSupabaseConfigured && supabase) {
    const pinHash = await hashPinClient(input.pin);
    const { error } = await supabase.from('staff_credentials').upsert({
      id_karyawan: input.id_karyawan,
      pin_hash: pinHash,
      updated_at: new Date().toISOString(),
    });
    if (error) {
      const map = readLocalStaffPins();
      map[input.id_karyawan] = pinHash;
      writeLocalStaffPins(map);
    }
    return;
  }

  const res = await fetch('/api/auth/update-pin', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(input),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Gagal memperbarui PIN');
}

export async function registerCustomer(input: {
  nama_pelanggan: string;
  no_hp: string;
  alamat: string;
}): Promise<Pelanggan> {
  const nama = input.nama_pelanggan.trim();
  const noHp = input.no_hp.trim();
  const alamat = input.alamat.trim();
  if (!nama || !noHp || !alamat) {
    throw new Error('Nama lengkap, nomor HP, dan alamat wajib diisi.');
  }

  if (isSupabaseConfigured && supabase) {
    const { data: existing } = await supabase
      .from('pelanggan')
      .select('*')
      .eq('no_hp', noHp)
      .maybeSingle();
    if (existing) {
      throw new Error('Nomor HP sudah terdaftar. Silakan masuk melalui tab Login.');
    }
    const { data: allCust } = await supabase.from('pelanggan').select('id_pelanggan');
    const idPelanggan = nextId(
      (allCust ?? []).map((p: { id_pelanggan: string }) => p.id_pelanggan),
      'PLG'
    );
    const { data: created, error } = await supabase
      .from('pelanggan')
      .insert({
        id_pelanggan: idPelanggan,
        nama_pelanggan: nama,
        no_hp: noHp,
        alamat,
        poin_loyalitas: 0,
      })
      .select('*')
      .single();
    if (error || !created) throw new Error(error?.message || 'Gagal mendaftarkan akun pelanggan');
    return created as Pelanggan;
  }

  const res = await fetch('/api/customers/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ nama_pelanggan: nama, no_hp: noHp, alamat }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Gagal mendaftarkan akun pelanggan');
  return data.customer as Pelanggan;
}

export async function loginCustomer(input: {
  nama_pelanggan: string;
  no_hp: string;
  alamat: string;
}): Promise<Pelanggan> {
  const nama = input.nama_pelanggan.trim();
  const noHp = input.no_hp.trim();
  const alamat = input.alamat.trim();
  if (!nama || !noHp || !alamat) {
    throw new Error('Nama lengkap, nomor HP, dan alamat wajib diisi untuk masuk.');
  }

  if (isSupabaseConfigured && supabase) {
    const { data: existing, error: findErr } = await supabase
      .from('pelanggan')
      .select('*')
      .eq('no_hp', noHp)
      .maybeSingle();
    if (findErr) throw new Error(findErr.message);
    if (!existing) {
      throw new Error('Nomor HP belum terdaftar. Silakan daftar akun baru terlebih dahulu.');
    }
    const { data: updated, error: updErr } = await supabase
      .from('pelanggan')
      .update({ nama_pelanggan: nama, alamat })
      .eq('id_pelanggan', existing.id_pelanggan)
      .select('*')
      .single();
    if (updErr || !updated) throw new Error(updErr?.message || 'Gagal memperbarui data akun');
    return updated as Pelanggan;
  }

  const res = await fetch('/api/customers/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ nama_pelanggan: nama, no_hp: noHp, alamat }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Gagal masuk ke akun pelanggan');
  return data.customer as Pelanggan;
}

export function subscribeRealtime(onEvent: (eventType: string) => void): () => void {
  if (isSupabaseConfigured && supabase) {
    const channel = supabase
      .channel('warung-mbak-puji-realtime')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'pesanan' }, () => onEvent('order:updated'))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'menu' }, () => onEvent('menu:updated'))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'pembayaran' }, () => onEvent('order:updated'))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'pelanggan' }, () => onEvent('customer:updated'))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'bahan_baku' }, () => onEvent('inventory:updated'))
      .on('postgres_changes', { event: '*', schema: 'public', table: 'pembelian_bahan' }, () => onEvent('inventory:updated'))
      .subscribe();

    return () => {
      supabase?.removeChannel(channel);
    };
  }

  let closed = false;
  let es: EventSource | null = null;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;

  const connect = () => {
    if (closed) return;
    es = new EventSource('/api/events');
    es.onmessage = (ev) => {
      try {
        const parsed = JSON.parse(ev.data);
        if (parsed.type && parsed.type !== 'connected') {
          onEvent(parsed.type);
        }
      } catch {
        // ignore keepalive parse
      }
    };
    es.onerror = () => {
      es?.close();
      if (!closed) {
        retryTimer = setTimeout(connect, 3000);
      }
    };
  };

  connect();

  return () => {
    closed = true;
    if (retryTimer) clearTimeout(retryTimer);
    es?.close();
  };
}
