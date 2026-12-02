import { useMemo, useState } from 'react';
import {
  BarChart3,
  CheckCircle2,
  ClipboardList,
  ImagePlus,
  LogOut,
  Package,
  Plus,
  Search,
  Trash2,
  Users,
  Utensils,
  X,
} from 'lucide-react';
import type {
  Karyawan,
  MenuItem,
  MetodeBayar,
  StatusPesanan,
  StatusStok,
  TipePesanan,
  WarungSnapshot,
} from '../types/database';
import {
  createMenuItem,
  createOrder,
  createSupplier,
  deleteMenuItem,
  formatDateId,
  formatRupiah,
  recordMaterialPurchase,
  updateMenuItem,
  updateOrderStaff,
  updateOrderStatus,
  updateStaffPin,
  verifyOrderPayment,
} from '../services/warungApi';

type AdminTab = 'orders' | 'menu' | 'sim1' | 'sim2' | 'people';

interface AdminDashboardViewProps {
  snapshot: WarungSnapshot;
  employee: Karyawan;
  token: string;
  realtimeConnected: boolean;
  onLogout: () => void;
  onRefresh: () => Promise<void>;
}

export function AdminDashboardView({
  snapshot,
  employee,
  token,
  realtimeConnected,
  onLogout,
  onRefresh,
}: AdminDashboardViewProps) {
  const [activeTab, setActiveTab] = useState<AdminTab>('orders');
  const [orderFilter, setOrderFilter] = useState<'ALL' | StatusPesanan>('ALL');
  const [orderSearch, setOrderSearch] = useState('');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // POS Modal State
  const [showPosModal, setShowPosModal] = useState(false);
  const [posName, setPosName] = useState('');
  const [posPhone, setPosPhone] = useState('');
  const [posTipe, setPosTipe] = useState<TipePesanan>('Makan di tempat');
  const [posMetode, setPosMetode] = useState<MetodeBayar>('Tunai');
  const [posMenuId, setPosMenuId] = useState(snapshot.menu[0]?.id_menu ?? 'MNU01');
  const [posQty, setPosQty] = useState(1);

  // Menu Form State
  const [showMenuForm, setShowMenuForm] = useState(false);
  const [editingMenu, setEditingMenu] = useState<MenuItem | null>(null);
  const [menuNama, setMenuNama] = useState('');
  const [menuKat, setMenuKat] = useState(snapshot.kategori[0]?.id_kategori ?? 'KTG01');
  const [menuHarga, setMenuHarga] = useState('15000');
  const [menuStok, setMenuStok] = useState<StatusStok>('Tersedia');
  const [menuDesc, setMenuDesc] = useState('');
  const [menuGambar, setMenuGambar] = useState('');

  // SIM 2 Purchase Form State
  const [buyBahan, setBuyBahan] = useState(snapshot.bahan_baku[0]?.id_bahan ?? 'BHN01');
  const [buyPemasok, setBuyPemasok] = useState(snapshot.pemasok[0]?.id_pemasok ?? 'PMS01');
  const [buyJumlah, setBuyJumlah] = useState('5');
  const [buyHarga, setBuyHarga] = useState('4500');

  // New Supplier State
  const [supNama, setSupNama] = useState('');
  const [supKat, setSupKat] = useState('');
  const [supHp, setSupHp] = useState('');
  const [supAlamat, setSupAlamat] = useState('');

  // PIN Update State
  const [pinTargetId, setPinTargetId] = useState(employee.id_karyawan);
  const [newPinValue, setNewPinValue] = useState('');

  // Staff Monthly Attendance State (hari masuk kerja dalam sebulan)
  const [attendanceMap, setAttendanceMap] = useState<Record<string, number>>(() => {
    try {
      const raw = localStorage.getItem('mbakpuji_staff_attendance');
      if (raw) return JSON.parse(raw) as Record<string, number>;
    } catch {
      // ignore storage error
    }
    return {};
  });

  const isKasir = employee.jabatan === 'Kasir';

  const adjustAttendance = (idKaryawan: string, baseDays: number, delta: number) => {
    setAttendanceMap((prev) => {
      const current = prev[idKaryawan] ?? baseDays;
      const nextVal = Math.max(0, Math.min(31, current + delta));
      const updated = { ...prev, [idKaryawan]: nextVal };
      try {
        localStorage.setItem('mbakpuji_staff_attendance', JSON.stringify(updated));
      } catch {
        // ignore storage error
      }
      return updated;
    });
  };

  const notify = (type: 'ok' | 'err', text: string) => {
    setFeedback({ type, text });
    setTimeout(() => setFeedback(null), 4000);
  };

  const filteredOrders = useMemo(() => {
    const q = orderSearch.trim().toLowerCase();
    return snapshot.pesanan.filter((p) => {
      const statusOk = orderFilter === 'ALL' || p.status_pesanan === orderFilter;
      const searchOk =
        !q ||
        p.id_pesanan.toLowerCase().includes(q) ||
        (p.nama_pelanggan ?? '').toLowerCase().includes(q) ||
        (p.no_hp_pelanggan ?? '').toLowerCase().includes(q);
      return statusOk && searchOk;
    });
  }, [snapshot.pesanan, orderFilter, orderSearch]);

  const handleAssignStaff = async (idPesanan: string, idKaryawan: string) => {
    setBusyAction(idPesanan);
    try {
      await updateOrderStaff(idPesanan, idKaryawan, token);
      notify('ok', `Staf pelayan untuk ${idPesanan} berhasil diperbarui.`);
      await onRefresh();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Gagal mengubah staf pelayan');
    } finally {
      setBusyAction(null);
    }
  };

  const handleOrderStatus = async (idPesanan: string, status: StatusPesanan) => {
    if (!isKasir) {
      notify('err', 'Hanya Kasir yang dapat memverifikasi dan menyelesaikan pesanan pembeli.');
      return;
    }
    setBusyAction(idPesanan);
    try {
      await updateOrderStatus(idPesanan, status, token);
      await onRefresh();
      notify('ok', `Pesanan ${idPesanan} diubah menjadi ${status}.`);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Gagal mengubah status');
    } finally {
      setBusyAction(null);
    }
  };

  const handleVerifyPay = async (idPesanan: string) => {
    if (!isKasir) {
      notify('err', 'Hanya Kasir yang dapat memverifikasi pembayaran pesanan.');
      return;
    }
    setBusyAction(idPesanan);
    try {
      await verifyOrderPayment(idPesanan, 'Lunas', token);
      await onRefresh();
      notify('ok', `Pembayaran ${idPesanan} ditandai Lunas.`);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Gagal memverifikasi pembayaran');
    } finally {
      setBusyAction(null);
    }
  };

  const handleQuickPosSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction('pos');
    try {
      const res = await createOrder({
        nama_pelanggan: posName.trim() || 'Pelanggan Tunai',
        no_hp: posPhone.trim() || '080000000001',
        alamat: posTipe === 'Makan di tempat' ? 'Meja Warung' : 'Ambil di Kasir',
        tipe_pesanan: posTipe,
        metode_bayar: posMetode,
        id_karyawan: employee.id_karyawan,
        items: [{ id_menu: posMenuId, jumlah: posQty }],
      });
      setShowPosModal(false);
      setPosName('');
      setPosPhone('');
      setPosQty(1);
      await onRefresh();
      notify('ok', `Pesanan kasir ${res.id_pesanan} berhasil dicatat.`);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Gagal membuat pesanan kasir');
    } finally {
      setBusyAction(null);
    }
  };

  const handleToggleStock = async (item: MenuItem) => {
    const nextStatus: StatusStok = item.status_stok === 'Tersedia' ? 'Tidak Tersedia' : 'Tersedia';
    setBusyAction(item.id_menu);
    try {
      await updateMenuItem(item.id_menu, { status_stok: nextStatus }, token);
      await onRefresh();
      notify('ok', `Stok ${item.nama_menu} diubah ke ${nextStatus}.`);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Gagal mengubah stok');
    } finally {
      setBusyAction(null);
    }
  };

  const openEditMenu = (item: MenuItem) => {
    setEditingMenu(item);
    setMenuNama(item.nama_menu);
    setMenuKat(item.id_kategori);
    setMenuHarga(String(item.harga));
    setMenuStok(item.status_stok);
    setMenuDesc(item.deskripsi);
    setMenuGambar(item.gambar_url || '');
    setShowMenuForm(true);
  };

  const openCreateMenu = () => {
    setEditingMenu(null);
    setMenuNama('');
    setMenuKat(snapshot.kategori[0]?.id_kategori ?? 'KTG01');
    setMenuHarga('15000');
    setMenuStok('Tersedia');
    setMenuDesc('');
    setMenuGambar('');
    setShowMenuForm(true);
  };

  const handleMenuImageFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 640;
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          if (width >= height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, width, height);
          setMenuGambar(canvas.toDataURL('image/jpeg', 0.8));
        } else if (typeof reader.result === 'string') {
          setMenuGambar(reader.result);
        }
      };
      if (typeof reader.result === 'string') {
        img.src = reader.result;
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSaveMenu = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction('menu-form');
    try {
      const hargaNum = Number(menuHarga);
      if (editingMenu) {
        await updateMenuItem(
          editingMenu.id_menu,
          {
            nama_menu: menuNama,
            id_kategori: menuKat,
            harga: hargaNum,
            status_stok: menuStok,
            deskripsi: menuDesc,
            gambar_url: menuGambar,
          },
          token
        );
        notify('ok', `Menu ${menuNama} berhasil diperbarui.`);
      } else {
        await createMenuItem(
          {
            nama_menu: menuNama,
            id_kategori: menuKat,
            harga: hargaNum,
            status_stok: menuStok,
            deskripsi: menuDesc,
            gambar_url: menuGambar,
          },
          token
        );
        notify('ok', `Menu baru ${menuNama} berhasil ditambahkan.`);
      }
      setShowMenuForm(false);
      await onRefresh();
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Gagal menyimpan menu');
    } finally {
      setBusyAction(null);
    }
  };

  const handleDeleteMenu = async (item: MenuItem) => {
    setBusyAction(item.id_menu);
    try {
      await deleteMenuItem(item.id_menu, token);
      await onRefresh();
      notify('ok', `Menu ${item.nama_menu} dihapus.`);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Menu tidak dapat dihapus');
    } finally {
      setBusyAction(null);
    }
  };

  const handleRecordPurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction('purchase');
    try {
      await recordMaterialPurchase(
        {
          id_bahan: buyBahan,
          id_pemasok: buyPemasok,
          jumlah: Number(buyJumlah),
          harga_satuan: Number(buyHarga),
        },
        token
      );
      await onRefresh();
      notify('ok', 'Belanja bahan baku tercatat dan stok diperbarui.');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Gagal mencatat pembelian bahan');
    } finally {
      setBusyAction(null);
    }
  };

  const handleAddSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction('supplier');
    try {
      await createSupplier(
        {
          nama_pemasok: supNama,
          kategori_pasokan: supKat,
          no_hp: supHp,
          alamat: supAlamat,
        },
        token
      );
      setSupNama('');
      setSupKat('');
      setSupHp('');
      setSupAlamat('');
      await onRefresh();
      notify('ok', 'Pemasok baru berhasil ditambahkan.');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Gagal menambah pemasok');
    } finally {
      setBusyAction(null);
    }
  };

  const handleUpdatePin = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusyAction('pin');
    try {
      await updateStaffPin({ id_karyawan: pinTargetId, pin: newPinValue }, token);
      setNewPinValue('');
      notify('ok', 'PIN karyawan berhasil diperbarui.');
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Gagal memperbarui PIN');
    } finally {
      setBusyAction(null);
    }
  };

  const navItems: Array<{ id: AdminTab; label: string; Icon: typeof ClipboardList }> = [
    { id: 'orders', label: 'Live Pesanan', Icon: ClipboardList },
    { id: 'menu', label: 'Menu & Stok', Icon: Utensils },
    { id: 'sim1', label: 'Analitik', Icon: BarChart3 },
    { id: 'sim2', label: 'Bahan & Laba', Icon: Package },
    { id: 'people', label: 'Pelanggan & Staf', Icon: Users },
  ];

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-6">
      <div className="flex flex-col lg:flex-row gap-6 items-start">
        {/* Sidebar Navigation (240px on desktop) */}
        <aside className="w-full lg:w-60 shrink-0 rounded-2xl border border-black/8 bg-white p-4 space-y-4">
          <div className="pb-3 border-b border-black/8">
            <p className="text-xs text-[#52525B]">Masuk sebagai</p>
            <p className="font-display font-bold text-sm text-[#18181B] mt-0.5">{employee.nama_karyawan}</p>
            <p className="text-xs text-[#165B33] font-medium">
              {employee.jabatan} · {employee.id_karyawan}
            </p>
          </div>

          <nav className="flex lg:flex-col gap-1 overflow-x-auto pb-1 lg:pb-0">
            {navItems.map((item) => {
              const Icon = item.Icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#165B33] text-white'
                      : 'text-[#52525B] hover:bg-[#F3EFE8] hover:text-[#18181B]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="pt-3 border-t border-black/8 flex items-center justify-between text-xs">
            <div className="flex items-center gap-1.5 text-[#52525B]">
              <span
                className={`w-2 h-2 rounded-full ${realtimeConnected ? 'bg-emerald-600' : 'bg-amber-500'}`}
                aria-hidden="true"
              />
              <span>{realtimeConnected ? 'Realtime Aktif' : 'Sinkronisasi Lokal'}</span>
            </div>
            <button
              type="button"
              onClick={onLogout}
              className="text-red-600 hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Keluar</span>
            </button>
          </div>
        </aside>

        {/* Main Workspace Viewport */}
        <div className="flex-1 min-w-0 w-full space-y-6">
          {/* Contextual Header */}
          <div className="flex flex-wrap items-center justify-between gap-4 bg-white rounded-2xl border border-black/8 px-6 py-4">
            <div>
              <p className="text-xs text-[#52525B]">
                Dashboard Admin / {navItems.find((n) => n.id === activeTab)?.label}
              </p>
              <h1 className="font-display font-bold text-xl text-[#18181B] mt-0.5">
                Operasional Ayam Goreng Mbak Puji
              </h1>
            </div>

            <div className="flex items-center gap-3">
              {activeTab === 'orders' && (
                <button
                  type="button"
                  onClick={() => setShowPosModal(true)}
                  className="px-4 py-2 rounded-xl bg-[#D97706] hover:bg-[#B45309] text-white text-xs font-display font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  <span>Pesanan Kasir (POS)</span>
                </button>
              )}
              {activeTab === 'menu' && (
                <button
                  type="button"
                  onClick={openCreateMenu}
                  className="px-4 py-2 rounded-xl bg-[#165B33] hover:bg-[#104426] text-white text-xs font-display font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  <span>Tambah Menu</span>
                </button>
              )}
            </div>
          </div>

          {feedback && (
            <div
              className={`rounded-xl border px-4 py-3 text-xs font-medium flex items-center gap-2 ${
                feedback.type === 'ok'
                  ? 'border-[#165B33]/30 bg-[#165B33]/10 text-[#165B33]'
                  : 'border-red-200 bg-red-50 text-red-700'
              }`}
            >
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{feedback.text}</span>
            </div>
          )}

          {/* TAB 1: LIVE PESANAN */}
          {activeTab === 'orders' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-1 p-1 bg-[#EFEAE1] rounded-xl w-fit">
                  {(['ALL', 'Diproses', 'Selesai', 'Batal'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setOrderFilter(st)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer ${
                        orderFilter === st ? 'bg-white text-[#18181B] shadow-sm' : 'text-[#52525B] hover:text-[#18181B]'
                      }`}
                    >
                      {st === 'ALL' ? `Semua (${snapshot.pesanan.length})` : st}
                    </button>
                  ))}
                </div>

                <div className="relative w-full sm:w-64">
                  <Search className="w-4 h-4 text-[#52525B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value={orderSearch}
                    onChange={(e) => setOrderSearch(e.target.value)}
                    placeholder="Cari ID atau pelanggan..."
                    className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-black/12 bg-white focus:outline-none focus:border-[#165B33]"
                  />
                </div>
              </div>

              <div className="rounded-2xl border border-black/8 bg-white overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead>
                    <tr className="border-b border-black/8 text-xs text-[#52525B] bg-[#FAF8F5]">
                      <th className="py-3 px-4 font-medium">ID &amp; Tanggal</th>
                      <th className="py-3 px-4 font-medium">Pelanggan &amp; Tipe</th>
                      <th className="py-3 px-4 font-medium">Item Pesanan</th>
                      <th className="py-3 px-4 font-medium">Pembayaran</th>
                      <th className="py-3 px-4 font-medium text-right">Total</th>
                      <th className="py-3 px-4 font-medium">Status</th>
                      <th className="py-3 px-4 font-medium text-right">Aksi Dapur / Kasir</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/8">
                    {filteredOrders.map((order) => (
                      <tr key={order.id_pesanan} className="hover:bg-[#FAF8F5]/70">
                        <td className="py-3.5 px-4 align-top">
                          <p className="font-mono font-bold text-xs text-[#18181B]">{order.id_pesanan}</p>
                          <p className="font-mono text-xs text-[#52525B] mt-0.5">{formatDateId(order.tanggal_pesan)}</p>
                        </td>
                        <td className="py-3.5 px-4 align-top">
                          <p className="font-medium text-xs text-[#18181B]">{order.nama_pelanggan}</p>
                          <p className="text-xs text-[#52525B] mt-0.5">{order.tipe_pesanan}</p>
                          <div className="mt-1.5">
                            <label className="block text-[10px] text-[#52525B] mb-0.5">Dilayani Oleh:</label>
                            <select
                              value={order.id_karyawan}
                              disabled={busyAction === order.id_pesanan}
                              onChange={(e) => handleAssignStaff(order.id_pesanan, e.target.value)}
                              className="px-2 py-1 text-[11px] rounded-md border border-black/15 bg-[#FAF8F5] text-[#18181B]"
                            >
                              {snapshot.karyawan.map((k) => (
                                <option key={k.id_karyawan} value={k.id_karyawan}>
                                  {k.nama_karyawan} ({k.jabatan})
                                </option>
                              ))}
                            </select>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 align-top max-w-xs">
                          <p className="text-xs text-[#18181B]">
                            {order.items.map((i) => `${i.nama_menu} (${i.jumlah}×)`).join(', ')}
                          </p>
                          {order.catatan && (
                            <p className="text-xs text-[#B45309] mt-0.5">Catatan: {order.catatan}</p>
                          )}
                        </td>
                        <td className="py-3.5 px-4 align-top">
                          <p className="text-xs font-medium text-[#18181B]">
                            {order.pembayaran?.metode_bayar ?? '-'}
                          </p>
                          <p
                            className={`text-xs mt-0.5 ${
                              order.pembayaran?.status_bayar === 'Lunas' ? 'text-[#165B33]' : 'text-[#B45309]'
                            }`}
                          >
                            {order.pembayaran?.status_bayar ?? '-'}
                          </p>
                        </td>
                        <td className="py-3.5 px-4 align-top text-right font-mono font-semibold text-xs tabular-nums text-[#18181B]">
                          {formatRupiah(order.pembayaran?.jumlah_bayar ?? order.total_tagihan)}
                        </td>
                        <td className="py-3.5 px-4 align-top">
                          <span
                            className={`text-xs font-semibold ${
                              order.status_pesanan === 'Selesai'
                                ? 'text-[#165B33]'
                                : order.status_pesanan === 'Batal'
                                  ? 'text-red-700'
                                  : 'text-[#B45309]'
                            }`}
                          >
                            {order.status_pesanan}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 align-top text-right whitespace-nowrap space-x-1.5">
                          {!isKasir ? (
                            <span className="inline-block px-2.5 py-1 rounded-lg bg-[#F3EFE8] text-[#52525B] text-[11px]">
                              Verifikasi khusus Kasir
                            </span>
                          ) : (
                            <>
                              {order.pembayaran?.status_bayar === 'Menunggu Verifikasi' && (
                                <button
                                  type="button"
                                  disabled={busyAction === order.id_pesanan}
                                  onClick={() => handleVerifyPay(order.id_pesanan)}
                                  className="px-2.5 py-1 rounded-lg border border-[#165B33]/30 text-[#165B33] hover:bg-[#165B33]/10 text-xs font-medium cursor-pointer"
                                >
                                  Verifikasi Bayar
                                </button>
                              )}
                              {order.status_pesanan === 'Diproses' && (
                                <>
                                  <button
                                    type="button"
                                    disabled={busyAction === order.id_pesanan}
                                    onClick={() => handleOrderStatus(order.id_pesanan, 'Selesai')}
                                    className="px-2.5 py-1 rounded-lg bg-[#165B33] hover:bg-[#104426] text-white text-xs font-medium cursor-pointer"
                                  >
                                    Verifikasi &amp; Selesai
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busyAction === order.id_pesanan}
                                    onClick={() => handleOrderStatus(order.id_pesanan, 'Batal')}
                                    className="px-2.5 py-1 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 text-xs font-medium cursor-pointer"
                                  >
                                    Batal
                                  </button>
                                </>
                              )}
                              {order.status_pesanan !== 'Diproses' && order.pembayaran?.status_bayar !== 'Menunggu Verifikasi' && (
                                <span className="text-xs text-[#52525B]">Terverifikasi</span>
                              )}
                              {order.status_pesanan !== 'Diproses' && (
                                <button
                                  type="button"
                                  disabled={busyAction === order.id_pesanan}
                                  onClick={() => handleOrderStatus(order.id_pesanan, 'Diproses')}
                                  className="px-2.5 py-1 rounded-lg border border-black/15 text-[#52525B] hover:text-[#18181B] text-xs cursor-pointer"
                                >
                                  Proses Ulang
                                </button>
                              )}
                            </>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* TAB 2: MENU & STOK CRUD */}
          {activeTab === 'menu' && (
            <div className="rounded-2xl border border-black/8 bg-white overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead>
                  <tr className="border-b border-black/8 text-xs text-[#52525B] bg-[#FAF8F5]">
                    <th className="py-3 px-4 font-medium">ID</th>
                    <th className="py-3 px-4 font-medium">Nama Menu</th>
                    <th className="py-3 px-4 font-medium">Kategori</th>
                    <th className="py-3 px-4 font-medium text-right">Harga</th>
                    <th className="py-3 px-4 font-medium">Status Stok</th>
                    <th className="py-3 px-4 font-medium text-right">Kelola</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/8">
                  {snapshot.menu.map((item) => (
                    <tr key={item.id_menu} className="hover:bg-[#FAF8F5]/70">
                      <td className="py-3 px-4 font-mono text-xs text-[#52525B]">{item.id_menu}</td>
                      <td className="py-3 px-4">
                        <p className="font-medium text-sm text-[#18181B]">{item.nama_menu}</p>
                        <p className="text-xs text-[#52525B] line-clamp-1">{item.deskripsi}</p>
                      </td>
                      <td className="py-3 px-4 text-xs text-[#52525B]">{item.nama_kategori}</td>
                      <td className="py-3 px-4 text-right font-mono font-semibold text-xs tabular-nums text-[#18181B]">
                        {formatRupiah(item.harga)}
                      </td>
                      <td className="py-3 px-4">
                        <button
                          type="button"
                          disabled={busyAction === item.id_menu}
                          onClick={() => handleToggleStock(item)}
                          className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                            item.status_stok === 'Tersedia'
                              ? 'bg-[#165B33]/12 text-[#165B33] hover:bg-[#165B33]/20'
                              : 'bg-red-50 text-red-700 hover:bg-red-100'
                          }`}
                        >
                          {item.status_stok}
                        </button>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                        <button
                          type="button"
                          onClick={() => openEditMenu(item)}
                          className="text-xs font-medium text-[#165B33] hover:underline cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          disabled={busyAction === item.id_menu}
                          onClick={() => handleDeleteMenu(item)}
                          className="text-xs text-red-600 hover:underline inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {/* TAB 3: ANALITIK SIM 1 */}
          {activeTab === 'sim1' && (
            <div className="space-y-6">
              {/* 4 KPI Strip */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="rounded-2xl border border-black/8 bg-white p-5">
                  <p className="text-xs text-[#52525B]">Total Omzet (Non-Batal)</p>
                  <p className="font-mono font-bold text-xl tabular-nums text-[#18181B] mt-1">
                    {formatRupiah(snapshot.sim1.totalOmzet)}
                  </p>
                </div>
                <div className="rounded-2xl border border-black/8 bg-white p-5">
                  <p className="text-xs text-[#52525B]">Total Pesanan Tercatat</p>
                  <p className="font-mono font-bold text-xl tabular-nums text-[#18181B] mt-1">
                    {snapshot.sim1.totalPesanan}
                  </p>
                </div>
                <div className="rounded-2xl border border-black/8 bg-white p-5">
                  <p className="text-xs text-[#52525B]">Sedang Diproses</p>
                  <p className="font-mono font-bold text-xl tabular-nums text-[#D97706] mt-1">
                    {snapshot.sim1.pesananAktif}
                  </p>
                </div>
                <div className="rounded-2xl border border-black/8 bg-white p-5">
                  <p className="text-xs text-[#52525B]">Pesanan Selesai</p>
                  <p className="font-mono font-bold text-xl tabular-nums text-[#165B33] mt-1">
                    {snapshot.sim1.pesananSelesai}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Query 6: Penjualan Harian */}
                <div className="rounded-2xl border border-black/8 bg-white p-6 space-y-4">
                  <h2 className="font-display font-semibold text-base text-[#18181B]">
                    Total Penjualan per Hari
                  </h2>
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-black/8 text-[#52525B] text-left">
                        <th className="pb-2 font-medium">Tanggal</th>
                        <th className="pb-2 font-medium text-right">Jumlah Pesanan</th>
                        <th className="pb-2 font-medium text-right">Total Penjualan</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/6">
                      {snapshot.sim1.penjualanHarian.map((d) => (
                        <tr key={d.tanggal_pesan}>
                          <td className="py-2.5 font-mono">{formatDateId(d.tanggal_pesan)}</td>
                          <td className="py-2.5 text-right font-mono tabular-nums">{d.jumlah_pesanan}</td>
                          <td className="py-2.5 text-right font-mono tabular-nums font-semibold">
                            {formatRupiah(d.total_penjualan)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Query 7: Menu Terlaris */}
                <div className="rounded-2xl border border-black/8 bg-white p-6 space-y-4">
                  <h2 className="font-display font-semibold text-base text-[#18181B]">Menu Terlaris</h2>
                  <div className="space-y-3">
                    {snapshot.sim1.menuTerlaris.map((m) => {
                      const maxQty = snapshot.sim1.menuTerlaris[0]?.total_terjual || 1;
                      const pct = Math.round((m.total_terjual / maxQty) * 100);
                      return (
                        <div key={m.id_menu} className="space-y-1">
                          <div className="flex justify-between text-xs">
                            <span className="font-medium text-[#18181B]">{m.nama_menu}</span>
                            <span className="font-mono tabular-nums text-[#52525B]">
                              {m.total_terjual} porsi · {formatRupiah(m.total_pendapatan)}
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-[#EFEAE1] overflow-hidden">
                            <div className="h-full bg-[#165B33] rounded-full" style={{ width: `${pct}%` }} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Query 8: Rekap Pembayaran */}
                <div className="rounded-2xl border border-black/8 bg-white p-6 space-y-4">
                  <h2 className="font-display font-semibold text-base text-[#18181B]">
                    Rekap Pembayaran per Metode (Cocok Laci &amp; Bank)
                  </h2>
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-black/8 text-[#52525B] text-left">
                        <th className="pb-2 font-medium">Metode Bayar</th>
                        <th className="pb-2 font-medium text-right">Transaksi</th>
                        <th className="pb-2 font-medium text-right">Total Nominal</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/6">
                      {snapshot.sim1.rekapPembayaran.map((r) => (
                        <tr key={r.metode_bayar}>
                          <td className="py-2.5 font-medium text-[#18181B]">{r.metode_bayar}</td>
                          <td className="py-2.5 text-right font-mono tabular-nums">{r.jumlah_transaksi}</td>
                          <td className="py-2.5 text-right font-mono tabular-nums font-semibold">
                            {formatRupiah(r.total)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Kinerja Karyawan (Hari Masuk Kerja per Bulan) */}
                <div className="rounded-2xl border border-black/8 bg-white p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <h2 className="font-display font-semibold text-base text-[#18181B]">Kinerja Karyawan</h2>
                    <span className="text-xs text-[#52525B]">Kehadiran per Bulan</span>
                  </div>
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-black/8 text-[#52525B] text-left">
                        <th className="pb-2 font-medium">Nama Karyawan</th>
                        <th className="pb-2 font-medium">Jabatan</th>
                        <th className="pb-2 font-medium text-right">Hari Masuk / Bulan</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/6">
                      {snapshot.sim1.kinerjaKaryawan.map((k) => {
                        const hariMasuk = attendanceMap[k.id_karyawan] ?? k.hari_masuk_kerja;
                        return (
                          <tr key={k.id_karyawan}>
                            <td className="py-2.5 font-medium text-[#18181B]">{k.nama_karyawan}</td>
                            <td className="py-2.5 text-[#52525B]">{k.jabatan}</td>
                            <td className="py-2.5 text-right font-mono tabular-nums font-semibold">
                              <div className="inline-flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => adjustAttendance(k.id_karyawan, k.hari_masuk_kerja, -1)}
                                  className="w-6 h-6 rounded border border-black/15 bg-[#FAF8F5] hover:bg-[#EFEAE1] text-[#18181B] cursor-pointer"
                                  aria-label={`Kurangi hari masuk ${k.nama_karyawan}`}
                                >
                                  -
                                </button>
                                <span className="min-w-[4.5rem] text-center text-[#165B33]">
                                  {hariMasuk} / 30 hari
                                </span>
                                <button
                                  type="button"
                                  onClick={() => adjustAttendance(k.id_karyawan, k.hari_masuk_kerja, 1)}
                                  className="w-6 h-6 rounded border border-black/15 bg-[#FAF8F5] hover:bg-[#EFEAE1] text-[#18181B] cursor-pointer"
                                  aria-label={`Tambah hari masuk ${k.nama_karyawan}`}
                                >
                                  +
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: BAHAN BAKU, PEMASOK & LABA (SIM 2) */}
          {activeTab === 'sim2' && (
            <div className="space-y-6">
              {/* Laba Kotor Summary */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="rounded-2xl border border-black/8 bg-white p-5">
                  <p className="text-xs text-[#52525B]">Total Penjualan</p>
                  <p className="font-mono font-bold text-xl tabular-nums text-[#18181B] mt-1">
                    {formatRupiah(snapshot.sim1.totalOmzet)}
                  </p>
                </div>
                <div className="rounded-2xl border border-black/8 bg-white p-5">
                  <p className="text-xs text-[#52525B]">Total Belanja Bahan Baku</p>
                  <p className="font-mono font-bold text-xl tabular-nums text-[#B45309] mt-1">
                    {formatRupiah(snapshot.sim2.totalBelanjaBahan)}
                  </p>
                </div>
                <div className="rounded-2xl border border-black/8 bg-white p-5">
                  <p className="text-xs text-[#52525B]">Laba Kotor ({snapshot.sim2.marginPersen}%)</p>
                  <p className="font-mono font-bold text-xl tabular-nums text-[#165B33] mt-1">
                    {formatRupiah(snapshot.sim2.labaKotor)}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Catat Belanja Bahan Harian */}
                <form
                  onSubmit={handleRecordPurchase}
                  className="lg:col-span-5 rounded-2xl border border-black/8 bg-white p-6 space-y-4 h-fit"
                >
                  <h2 className="font-display font-semibold text-base text-[#18181B]">
                    Catat Belanja Bahan Baku (Low-Cost Leadership)
                  </h2>
                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs text-[#52525B] mb-1">Bahan Baku</label>
                      <select
                        value={buyBahan}
                        onChange={(e) => setBuyBahan(e.target.value)}
                        className="w-full px-3 py-2 text-xs rounded-xl border border-black/15 bg-[#FAF8F5]"
                      >
                        {snapshot.bahan_baku.map((b) => (
                          <option key={b.id_bahan} value={b.id_bahan}>
                            {b.nama_bahan} ({b.satuan})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs text-[#52525B] mb-1">Pemasok</label>
                      <select
                        value={buyPemasok}
                        onChange={(e) => setBuyPemasok(e.target.value)}
                        className="w-full px-3 py-2 text-xs rounded-xl border border-black/15 bg-[#FAF8F5]"
                      >
                        {snapshot.pemasok.map((pm) => (
                          <option key={pm.id_pemasok} value={pm.id_pemasok}>
                            {pm.nama_pemasok}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs text-[#52525B] mb-1">Jumlah Beli</label>
                        <input
                          type="number"
                          step="0.1"
                          min="0.1"
                          value={buyJumlah}
                          onChange={(e) => setBuyJumlah(e.target.value)}
                          className="w-full px-3 py-2 text-xs font-mono rounded-xl border border-black/15 bg-[#FAF8F5]"
                          required
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-[#52525B] mb-1">Harga Satuan (Rp)</label>
                        <input
                          type="number"
                          min="0"
                          value={buyHarga}
                          onChange={(e) => setBuyHarga(e.target.value)}
                          className="w-full px-3 py-2 text-xs font-mono rounded-xl border border-black/15 bg-[#FAF8F5]"
                          required
                        />
                      </div>
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={busyAction === 'purchase'}
                    className="w-full py-2.5 rounded-xl bg-[#165B33] hover:bg-[#104426] text-white text-xs font-display font-semibold cursor-pointer"
                  >
                    {busyAction === 'purchase' ? 'Menyimpan...' : 'Simpan Belanja & Tambah Stok'}
                  </button>
                </form>

                {/* Stok & Perkiraan Kebutuhan */}
                <div className="lg:col-span-7 rounded-2xl border border-black/8 bg-white p-6 space-y-4 overflow-x-auto">
                  <h2 className="font-display font-semibold text-base text-[#18181B]">
                    Stok Bahan &amp; Perkiraan Kebutuhan Harian
                  </h2>
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-black/8 text-[#52525B] text-left">
                        <th className="pb-2 font-medium">Bahan</th>
                        <th className="pb-2 font-medium text-right">Stok</th>
                        <th className="pb-2 font-medium text-right">Min</th>
                        <th className="pb-2 font-medium text-right">Est. Pakai/Hari</th>
                        <th className="pb-2 font-medium text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/6">
                      {snapshot.sim2.perkiraanKebutuhan.map((b) => (
                        <tr key={b.id_bahan}>
                          <td className="py-2.5 font-medium text-[#18181B]">{b.nama_bahan}</td>
                          <td className="py-2.5 text-right font-mono tabular-nums">
                            {b.stok_saat_ini} {b.satuan}
                          </td>
                          <td className="py-2.5 text-right font-mono tabular-nums text-[#52525B]">
                            {b.stok_minimum}
                          </td>
                          <td className="py-2.5 text-right font-mono tabular-nums">
                            {b.kebutuhan_harian_estimasi} {b.satuan}
                          </td>
                          <td className="py-2.5 text-right">
                            <span
                              className={`font-semibold ${
                                b.status_stok_bahan === 'Aman' ? 'text-[#165B33]' : 'text-red-700'
                              }`}
                            >
                              {b.status_stok_bahan}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Biaya Per Porsi & Supplier Intimacy */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="rounded-2xl border border-black/8 bg-white p-6 space-y-4">
                  <h2 className="font-display font-semibold text-base text-[#18181B]">
                    Biaya Bahan per Porsi &amp; Margin Menu
                  </h2>
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-black/8 text-[#52525B] text-left">
                        <th className="pb-2 font-medium">Menu</th>
                        <th className="pb-2 font-medium text-right">Harga Jual</th>
                        <th className="pb-2 font-medium text-right">Biaya Bahan</th>
                        <th className="pb-2 font-medium text-right">Margin</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/6">
                      {snapshot.sim2.biayaPerPorsi.map((bp) => (
                        <tr key={bp.id_menu}>
                          <td className="py-2.5 font-medium text-[#18181B]">{bp.nama_menu}</td>
                          <td className="py-2.5 text-right font-mono tabular-nums">{formatRupiah(bp.harga_jual)}</td>
                          <td className="py-2.5 text-right font-mono tabular-nums text-[#B45309]">
                            {formatRupiah(bp.biaya_bahan)}
                          </td>
                          <td className="py-2.5 text-right font-mono tabular-nums font-semibold text-[#165B33]">
                            {formatRupiah(bp.margin_porsi)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="rounded-2xl border border-black/8 bg-white p-6 space-y-4">
                  <h2 className="font-display font-semibold text-base text-[#18181B]">
                    Mitra Pemasok (Supplier Intimacy)
                  </h2>
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-black/8 text-[#52525B] text-left">
                        <th className="pb-2 font-medium">Pemasok</th>
                        <th className="pb-2 font-medium">Kategori</th>
                        <th className="pb-2 font-medium text-right">Frek.</th>
                        <th className="pb-2 font-medium text-right">Total Belanja</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/6">
                      {snapshot.sim2.ringkasanPemasok.map((sp) => (
                        <tr key={sp.id_pemasok}>
                          <td className="py-2.5 font-medium text-[#18181B]">{sp.nama_pemasok}</td>
                          <td className="py-2.5 text-[#52525B]">{sp.kategori_pasokan}</td>
                          <td className="py-2.5 text-right font-mono tabular-nums">{sp.frekuensi_belanja}×</td>
                          <td className="py-2.5 text-right font-mono tabular-nums font-semibold">
                            {formatRupiah(sp.total_transaksi)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>

                  <form onSubmit={handleAddSupplier} className="pt-3 border-t border-black/8 grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      placeholder="Nama Pemasok Baru"
                      value={supNama}
                      onChange={(e) => setSupNama(e.target.value)}
                      className="px-2.5 py-1.5 text-xs rounded-lg border border-black/15 bg-[#FAF8F5]"
                      required
                    />
                    <input
                      type="text"
                      placeholder="Pasokan (mis. Cabai)"
                      value={supKat}
                      onChange={(e) => setSupKat(e.target.value)}
                      className="px-2.5 py-1.5 text-xs rounded-lg border border-black/15 bg-[#FAF8F5]"
                      required
                    />
                    <input
                      type="text"
                      placeholder="No. HP"
                      value={supHp}
                      onChange={(e) => setSupHp(e.target.value)}
                      className="px-2.5 py-1.5 text-xs rounded-lg border border-black/15 bg-[#FAF8F5]"
                    />
                    <button
                      type="submit"
                      disabled={busyAction === 'supplier'}
                      className="px-3 py-1.5 rounded-lg bg-[#18181B] text-white text-xs font-medium cursor-pointer"
                    >
                      + Tambah Pemasok
                    </button>
                  </form>
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: PELANGGAN & KARYAWAN */}
          {activeTab === 'people' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-7 rounded-2xl border border-black/8 bg-white p-6 space-y-4 overflow-x-auto">
                <h2 className="font-display font-semibold text-base text-[#18181B]">
                  Daftar Pelanggan &amp; Poin Loyalitas
                </h2>
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-black/8 text-[#52525B] text-left">
                      <th className="pb-2 font-medium">Pelanggan</th>
                      <th className="pb-2 font-medium">No. HP</th>
                      <th className="pb-2 font-medium text-right">Pesanan</th>
                      <th className="pb-2 font-medium text-right">Poin</th>
                      <th className="pb-2 font-medium text-right">Total Belanja</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/6">
                    {snapshot.pelanggan.map((pl) => (
                      <tr key={pl.id_pelanggan}>
                        <td className="py-2.5">
                          <p className="font-medium text-[#18181B]">{pl.nama_pelanggan}</p>
                          <p className="text-[#52525B]">{pl.alamat}</p>
                        </td>
                        <td className="py-2.5 font-mono tabular-nums">{pl.no_hp}</td>
                        <td className="py-2.5 text-right font-mono tabular-nums">{pl.total_pesanan ?? 0}</td>
                        <td className="py-2.5 text-right font-mono tabular-nums font-semibold text-[#D97706]">
                          {pl.poin_loyalitas}
                        </td>
                        <td className="py-2.5 text-right font-mono tabular-nums font-semibold">
                          {formatRupiah(pl.total_belanja ?? 0)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="lg:col-span-5 rounded-2xl border border-black/8 bg-white p-6 space-y-5">
                <h2 className="font-display font-semibold text-base text-[#18181B]">
                  Daftar Karyawan &amp; Pengaturan PIN
                </h2>
                <div className="divide-y divide-black/8 text-xs">
                  {snapshot.karyawan.map((k) => (
                    <div key={k.id_karyawan} className="py-2.5 flex items-center justify-between">
                      <div>
                        <p className="font-medium text-[#18181B]">{k.nama_karyawan}</p>
                        <p className="text-[#52525B]">
                          {k.jabatan} · {k.id_karyawan}
                        </p>
                      </div>
                      <span className="font-mono tabular-nums text-[#52525B]">{k.no_hp}</span>
                    </div>
                  ))}
                </div>

                <form onSubmit={handleUpdatePin} className="pt-4 border-t border-black/8 space-y-3">
                  <p className="text-xs font-medium text-[#18181B]">Perbarui PIN Karyawan</p>
                  <select
                    value={pinTargetId}
                    onChange={(e) => setPinTargetId(e.target.value)}
                    className="w-full px-3 py-2 text-xs rounded-xl border border-black/15 bg-[#FAF8F5]"
                  >
                    {snapshot.karyawan.map((k) => (
                      <option key={k.id_karyawan} value={k.id_karyawan}>
                        {k.nama_karyawan} ({k.jabatan})
                      </option>
                    ))}
                  </select>
                  <div className="flex gap-2">
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={8}
                      value={newPinValue}
                      onChange={(e) => setNewPinValue(e.target.value.replace(/\D/g, ''))}
                      placeholder="PIN baru (4–8 digit)"
                      className="flex-1 px-3 py-2 text-xs font-mono rounded-xl border border-black/15 bg-[#FAF8F5]"
                      required
                    />
                    <button
                      type="submit"
                      disabled={busyAction === 'pin'}
                      className="px-4 py-2 rounded-xl bg-[#165B33] text-white text-xs font-semibold cursor-pointer"
                    >
                      Simpan
                    </button>
                  </div>
                </form>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Modal: POS Quick Order */}
      {showPosModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white border border-black/10 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-[#18181B]">Catat Pesanan Kasir (POS)</h3>
              <button type="button" onClick={() => setShowPosModal(false)} className="text-[#52525B] hover:text-[#18181B]">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleQuickPosSubmit} className="space-y-3">
              <input
                type="text"
                placeholder="Nama Pelanggan (opsional)"
                value={posName}
                onChange={(e) => setPosName(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-black/15 bg-[#FAF8F5]"
              />
              <input
                type="tel"
                placeholder="No. HP (opsional)"
                value={posPhone}
                onChange={(e) => setPosPhone(e.target.value)}
                className="w-full px-3 py-2 text-sm rounded-xl border border-black/15 bg-[#FAF8F5]"
              />
              <div className="grid grid-cols-3 gap-2">
                <select
                  value={posMenuId}
                  onChange={(e) => setPosMenuId(e.target.value)}
                  className="col-span-2 px-3 py-2 text-sm rounded-xl border border-black/15 bg-[#FAF8F5]"
                >
                  {snapshot.menu
                    .filter((m) => m.status_stok === 'Tersedia')
                    .map((m) => (
                      <option key={m.id_menu} value={m.id_menu}>
                        {m.nama_menu} ({formatRupiah(m.harga)})
                      </option>
                    ))}
                </select>
                <input
                  type="number"
                  min={1}
                  value={posQty}
                  onChange={(e) => setPosQty(Math.max(1, Number(e.target.value)))}
                  className="px-3 py-2 text-sm font-mono rounded-xl border border-black/15 bg-[#FAF8F5]"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={posTipe}
                  onChange={(e) => setPosTipe(e.target.value as TipePesanan)}
                  className="px-3 py-2 text-sm rounded-xl border border-black/15 bg-[#FAF8F5]"
                >
                  <option value="Makan di tempat">Makan di tempat</option>
                  <option value="Bawa pulang">Bawa pulang</option>
                  <option value="Antar">Antar</option>
                </select>
                <select
                  value={posMetode}
                  onChange={(e) => setPosMetode(e.target.value as MetodeBayar)}
                  className="px-3 py-2 text-sm rounded-xl border border-black/15 bg-[#FAF8F5]"
                >
                  <option value="Tunai">Tunai</option>
                  <option value="QRIS">QRIS</option>
                  <option value="Transfer">Transfer</option>
                </select>
              </div>
              <button
                type="submit"
                disabled={busyAction === 'pos'}
                className="w-full py-2.5 rounded-xl bg-[#D97706] hover:bg-[#B45309] text-white text-sm font-display font-semibold cursor-pointer"
              >
                {busyAction === 'pos' ? 'Menyimpan...' : 'Simpan Pesanan Kasir'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Create / Edit Menu */}
      {showMenuForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4">
          <div className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-2xl bg-white border border-black/10 p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base text-[#18181B]">
                {editingMenu ? `Edit Menu ${editingMenu.id_menu}` : 'Tambah Menu Baru'}
              </h3>
              <button type="button" onClick={() => setShowMenuForm(false)} className="text-[#52525B] hover:text-[#18181B]">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveMenu} className="space-y-3">
              <div>
                <label className="block text-xs text-[#52525B] mb-1">Nama Menu</label>
                <input
                  type="text"
                  value={menuNama}
                  onChange={(e) => setMenuNama(e.target.value)}
                  placeholder="Contoh: Ayam Bakar Madu"
                  className="w-full px-3 py-2 text-sm rounded-xl border border-black/15 bg-[#FAF8F5]"
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-[#52525B] mb-1">Kategori</label>
                  <select
                    value={menuKat}
                    onChange={(e) => setMenuKat(e.target.value)}
                    className="w-full px-3 py-2 text-sm rounded-xl border border-black/15 bg-[#FAF8F5]"
                  >
                    {snapshot.kategori.map((k) => (
                      <option key={k.id_kategori} value={k.id_kategori}>
                        {k.nama_kategori}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-[#52525B] mb-1">Harga (Rp)</label>
                  <input
                    type="number"
                    min="0"
                    step="500"
                    value={menuHarga}
                    onChange={(e) => setMenuHarga(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-mono rounded-xl border border-black/15 bg-[#FAF8F5]"
                    required
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs text-[#52525B] mb-1">Status Stok</label>
                <select
                  value={menuStok}
                  onChange={(e) => setMenuStok(e.target.value as StatusStok)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-black/15 bg-[#FAF8F5]"
                >
                  <option value="Tersedia">Tersedia</option>
                  <option value="Tidak Tersedia">Tidak Tersedia</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-[#52525B] mb-1">Deskripsi Singkat</label>
                <textarea
                  rows={2}
                  value={menuDesc}
                  onChange={(e) => setMenuDesc(e.target.value)}
                  className="w-full px-3 py-2 text-sm rounded-xl border border-black/15 bg-[#FAF8F5]"
                />
              </div>
              <div>
                <label className="block text-xs text-[#52525B] mb-1">Gambar Makanan</label>
                <div className="space-y-2">
                  {menuGambar && (
                    <div className="relative rounded-xl overflow-hidden border border-black/10 bg-[#FAF8F5] h-36">
                      <img src={menuGambar} alt="Preview menu" className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={() => setMenuGambar('')}
                        className="absolute top-2 right-2 px-2.5 py-1 rounded-lg bg-black/70 hover:bg-black text-white text-xs font-medium cursor-pointer"
                      >
                        Hapus Gambar
                      </button>
                    </div>
                  )}
                  <label className="w-full py-2.5 px-3 rounded-xl border border-dashed border-[#165B33]/40 bg-[#165B33]/5 hover:bg-[#165B33]/10 text-[#165B33] text-xs font-display font-semibold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer">
                    <ImagePlus className="w-4 h-4" />
                    <span>{menuGambar ? 'Ganti Gambar Makanan' : 'Upload Gambar Makanan'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleMenuImageFile}
                      className="hidden"
                    />
                  </label>
                  <input
                    type="text"
                    value={menuGambar.startsWith('data:') ? '' : menuGambar}
                    onChange={(e) => setMenuGambar(e.target.value)}
                    placeholder="Atau tempel URL gambar (https://...)"
                    className="w-full px-3 py-2 text-xs rounded-xl border border-black/15 bg-[#FAF8F5]"
                  />
                </div>
              </div>
              <button
                type="submit"
                disabled={busyAction === 'menu-form'}
                className="w-full py-2.5 rounded-xl bg-[#165B33] hover:bg-[#104426] text-white text-sm font-display font-semibold cursor-pointer"
              >
                {busyAction === 'menu-form' ? 'Menyimpan...' : 'Simpan Menu'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
