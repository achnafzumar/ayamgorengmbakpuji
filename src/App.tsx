import { useCallback, useEffect, useState } from 'react';
import type { CartItem, MenuItem, WarungSnapshot } from './types/database';
import { fetchSnapshot, subscribeRealtime } from './services/warungApi';
import { AdminPinGate } from './components/AdminPinGate';
import { AdminDashboardView } from './components/AdminDashboardView';
import { KasirView } from './components/KasirView';
import { CartDrawer } from './components/CartDrawer';

type StaffView = 'kasir' | 'dashboard';

export default function App() {
  // Sesi staf hanya disimpan di memori React (tidak di localStorage)
  const [staffSession, setStaffSession] = useState<{ token: string } | null>(null);
  // Karyawan yang melayani pesanan — diisi manual oleh kasir di keranjang/checkout
  const [servedBy, setServedBy] = useState('');
  const [view, setView] = useState<StaffView>('kasir');
  const [snapshot, setSnapshot] = useState<WarungSnapshot | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [realtimeConnected, setRealtimeConnected] = useState(false);
  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [notice, setNotice] = useState('');

  const loadSnapshot = useCallback(async () => {
    try {
      setSnapshot(await fetchSnapshot());
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data warung');
    } finally {
      setLoading(false);
    }
  }, []);

  // Data baru dimuat setelah karyawan berhasil masuk
  useEffect(() => {
    if (!staffSession) return;
    setLoading(true);
    loadSnapshot();
    setRealtimeConnected(true);
    const unsubscribe = subscribeRealtime(() => {
      loadSnapshot();
    });
    return () => {
      setRealtimeConnected(false);
      unsubscribe();
    };
  }, [staffSession, loadSnapshot]);

  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => setNotice(''), 6000);
    return () => clearTimeout(t);
  }, [notice]);

  const handleLogout = () => {
    setStaffSession(null);
    setSnapshot(null);
    setCart([]);
    setServedBy('');
    setCartOpen(false);
    setView('kasir');
  };

  const handleAddToCart = (item: MenuItem) => {
    if (item.status_stok !== 'Tersedia') return;
    setCart((prev) => {
      const existing = prev.find((c) => c.menu.id_menu === item.id_menu);
      if (existing) return prev.map((c) => (c.menu.id_menu === item.id_menu ? { ...c, jumlah: c.jumlah + 1 } : c));
      return [...prev, { menu: item, jumlah: 1 }];
    });
  };

  const handleUpdateQty = (idMenu: string, delta: number) => {
    setCart((prev) =>
      prev.map((c) => (c.menu.id_menu === idMenu ? { ...c, jumlah: c.jumlah + delta } : c)).filter((c) => c.jumlah > 0)
    );
  };

  const tabs: Array<{ id: StaffView; label: string }> = [
    { id: 'kasir', label: 'Kasir' },
    { id: 'dashboard', label: 'Dashboard' },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F5] text-[#18181B]">
      <header className="sticky top-0 z-40 bg-[#FAF8F5]/95 backdrop-blur-sm border-b border-black/8">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-6">
          <span className="font-display font-bold text-lg tracking-tight whitespace-nowrap">Ayam Goreng Mbak Puji</span>
          {staffSession && (
            <>
              <nav className="flex items-center gap-6 text-sm font-medium text-[#52525B]" aria-label="Navigasi staf">
                {tabs.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    aria-current={view === t.id ? 'page' : undefined}
                    onClick={() => setView(t.id)}
                    className={`py-1 cursor-pointer ${
                      view === t.id ? 'text-[#165B33] font-semibold underline underline-offset-8 decoration-2' : 'hover:text-[#18181B]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </nav>
              <div className="flex items-center gap-3 text-xs">
                <button type="button" onClick={handleLogout} className="px-3.5 py-2 rounded-xl border border-black/15 bg-white font-semibold cursor-pointer">
                  Keluar
                </button>
              </div>
            </>
          )}
        </div>
      </header>

      {notice && (
        <div role="status" className="bg-[#165B33] text-white text-sm text-center py-2.5 px-6">
          {notice}
        </div>
      )}

      <main className="flex-1">
        {!staffSession ? (
          <AdminPinGate onAuthenticated={(session) => setStaffSession({ token: session.token })} />
        ) : loading && !snapshot ? (
          <p className="max-w-6xl mx-auto px-6 py-16 text-sm text-[#52525B]">Memuat data warung…</p>
        ) : error && !snapshot ? (
          <div className="max-w-lg mx-auto px-6 py-16 text-center space-y-4">
            <p className="font-display font-bold text-lg">Gagal Memuat Data Warung</p>
            <p className="text-sm text-[#52525B]">{error}</p>
            <button type="button" onClick={loadSnapshot} className="px-5 py-2.5 rounded-xl bg-[#165B33] text-white text-sm font-medium cursor-pointer">
              Muat Ulang
            </button>
          </div>
        ) : snapshot ? (
          view === 'kasir' ? (
            <KasirView
              kategori={snapshot.kategori}
              menu={snapshot.menu}
              karyawan={snapshot.karyawan}
              servedBy={servedBy}
              onServedByChange={setServedBy}
              cart={cart}
              onAddToCart={handleAddToCart}
              onUpdateQty={handleUpdateQty}
              onCheckout={() => setCartOpen(true)}
            />
          ) : (
            <AdminDashboardView
              snapshot={snapshot}
              token={staffSession.token}
              realtimeConnected={realtimeConnected}
              onLogout={handleLogout}
              onRefresh={loadSnapshot}
            />
          )
        ) : null}
      </main>

      {snapshot && staffSession && (
        <CartDrawer
          open={cartOpen}
          onClose={() => setCartOpen(false)}
          cart={cart}
          karyawan={snapshot.karyawan}
          servedBy={servedBy}
          onServedByChange={setServedBy}
          pelangganList={snapshot.pelanggan}
          onUpdateQty={handleUpdateQty}
          onClearCart={() => setCart([])}
          onOrderSuccess={(orderId) => {
            setCartOpen(false);
            setNotice(`Pesanan ${orderId} berhasil dicatat.`);
            loadSnapshot();
          }}
        />
      )}
    </div>
  );
}
