import { useCallback, useEffect, useState } from 'react';
import { Menu, ShoppingBag, User, X } from 'lucide-react';
import type { CartItem, Karyawan, MenuItem, Pelanggan, Pesanan, WarungSnapshot } from './types/database';
import { fetchSnapshot, subscribeRealtime } from './services/warungApi';
import { StorefrontView } from './components/StorefrontView';
import { TrackOrderView } from './components/TrackOrderView';
import { LoyaltyPortalView } from './components/LoyaltyPortalView';
import { StrategyErdView } from './components/StrategyErdView';
import { AdminPinGate } from './components/AdminPinGate';
import { AdminDashboardView } from './components/AdminDashboardView';
import { CustomerAuthView } from './components/CustomerAuthView';
import { CartDrawer } from './components/CartDrawer';

type PageView = 'menu' | 'track' | 'loyalty' | 'strategy' | 'admin' | 'auth';

const CUSTOMER_SESSION_KEY = 'mbakpuji_customer_session';

function loadSavedCustomerSession(): Pelanggan | null {
  try {
    const raw = localStorage.getItem(CUSTOMER_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Pelanggan;
    if (parsed && parsed.id_pelanggan && parsed.no_hp) return parsed;
  } catch {
    // ignore storage errors
  }
  return null;
}

function parseHashView(): PageView {
  const h = window.location.hash.replace('#', '');
  if (h === 'track' || h === 'loyalty' || h === 'strategy' || h === 'admin' || h === 'auth') return h;
  return 'menu';
}

export default function App() {
  const [view, setView] = useState<PageView>(parseHashView);
  const [snapshot, setSnapshot] = useState<WarungSnapshot | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [realtimeConnected, setRealtimeConnected] = useState(false);

  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartOpen, setCartOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [trackOrderId, setTrackOrderId] = useState('');
  const [customerSession, setCustomerSession] = useState<Pelanggan | null>(loadSavedCustomerSession);
  const [loyaltyPhone, setLoyaltyPhone] = useState(() => loadSavedCustomerSession()?.no_hp || '081234567801');

  // Staff session stored strictly in React memory (never localStorage)
  const [staffSession, setStaffSession] = useState<{ token: string; employee: Karyawan } | null>(null);

  const handleCustomerAuthenticated = useCallback((customer: Pelanggan) => {
    setCustomerSession(customer);
    setLoyaltyPhone(customer.no_hp);
    try {
      localStorage.setItem(CUSTOMER_SESSION_KEY, JSON.stringify(customer));
    } catch {
      // ignore storage errors
    }
  }, []);

  const handleCustomerLogout = useCallback(() => {
    setCustomerSession(null);
    try {
      localStorage.removeItem(CUSTOMER_SESSION_KEY);
    } catch {
      // ignore storage errors
    }
  }, []);

  const navigate = useCallback((nextView: PageView) => {
    setView(nextView);
    setMobileNavOpen(false);
    window.location.hash = nextView === 'menu' ? '' : `#${nextView}`;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const onHash = () => setView(parseHashView());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const loadSnapshot = useCallback(async () => {
    try {
      const data = await fetchSnapshot();
      setSnapshot(data);
      setError('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat data warung');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSnapshot();
    setRealtimeConnected(true);
    const unsubscribe = subscribeRealtime(() => {
      loadSnapshot();
    });
    return () => {
      setRealtimeConnected(false);
      unsubscribe();
    };
  }, [loadSnapshot]);

  const handleAddToCart = (item: MenuItem) => {
    if (item.status_stok !== 'Tersedia') return;
    setCart((prev) => {
      const existing = prev.find((c) => c.menu.id_menu === item.id_menu);
      if (existing) {
        return prev.map((c) => (c.menu.id_menu === item.id_menu ? { ...c, jumlah: c.jumlah + 1 } : c));
      }
      return [...prev, { menu: item, jumlah: 1 }];
    });
  };

  const handleUpdateQty = (idMenu: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) => (c.menu.id_menu === idMenu ? { ...c, jumlah: c.jumlah + delta } : c))
        .filter((c) => c.jumlah > 0)
    );
  };

  const handleReorder = (order: Pesanan) => {
    if (!snapshot) return;
    const menuMap = new Map(snapshot.menu.map((m) => [m.id_menu, m]));
    const nextItems: CartItem[] = [];
    for (const d of order.items) {
      const m = menuMap.get(d.id_menu);
      if (m && m.status_stok === 'Tersedia') {
        nextItems.push({ menu: m, jumlah: d.jumlah });
      }
    }
    if (nextItems.length > 0) {
      setCart(nextItems);
      setCartOpen(true);
    }
  };

  const totalCartItems = cart.reduce((sum, item) => sum + item.jumlah, 0);

  const navLinks: Array<{ id: PageView; label: string }> = [
    { id: 'menu', label: 'Menu' },
    { id: 'track', label: 'Lacak Pesanan' },
    { id: 'loyalty', label: 'Pelanggan & Poin' },
    { id: 'strategy', label: 'Strategi & ERD' },
    { id: 'admin', label: 'Dashboard Admin' },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F5] text-[#18181B]">
      {/* Strict 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-40 bg-[#FAF8F5]/95 backdrop-blur-sm border-b border-black/8">
        <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-line Brand Wordmark */}
          <button
            type="button"
            onClick={() => navigate('menu')}
            className="font-display font-bold text-lg tracking-tight text-[#18181B] whitespace-nowrap shrink-0 cursor-pointer text-left"
          >
            Ayam Goreng Mbak Puji
          </button>

          {/* Zone 2: 5 concise single-line text nav links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#52525B]" aria-label="Navigasi utama">
            {navLinks.map((link) => (
              <button
                key={link.id}
                type="button"
                onClick={() => navigate(link.id)}
                className={`whitespace-nowrap shrink-0 py-1 transition-colors cursor-pointer ${
                  view === link.id
                    ? 'text-[#165B33] font-semibold underline underline-offset-8 decoration-2'
                    : 'hover:text-[#18181B] hover:underline underline-offset-8'
                }`}
              >
                {link.label}
              </button>
            ))}
          </nav>

          {/* Zone 3: Account & Cart action buttons */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => navigate('auth')}
              className={`px-3.5 py-2 rounded-xl border text-xs font-display font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                view === 'auth'
                  ? 'border-[#165B33] bg-[#165B33] text-white'
                  : 'border-black/15 bg-white hover:bg-[#F3EFE8] text-[#18181B]'
              }`}
            >
              <User className="w-3.5 h-3.5" />
              <span>{customerSession ? customerSession.nama_pelanggan.split(' ')[0] : 'Masuk / Daftar'}</span>
            </button>

            <button
              type="button"
              onClick={() => setCartOpen(true)}
              className="px-4 py-2 rounded-xl bg-[#D97706] hover:bg-[#B45309] text-white text-xs font-display font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ShoppingBag className="w-4 h-4" />
              <span>Keranjang</span>
              <span className="font-mono tabular-nums">({totalCartItems})</span>
            </button>

            <button
              type="button"
              onClick={() => setMobileNavOpen((prev) => !prev)}
              className="md:hidden w-10 h-10 rounded-xl border border-black/12 bg-white flex items-center justify-center text-[#18181B]"
              aria-label="Buka menu navigasi"
            >
              {mobileNavOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Navigation Dropdown */}
        {mobileNavOpen && (
          <nav className="md:hidden border-t border-black/8 bg-white px-6 py-3 flex flex-col gap-1" aria-label="Navigasi seluler">
            {navLinks.map((link) => (
              <button
                key={link.id}
                type="button"
                onClick={() => navigate(link.id)}
                className={`text-left py-2.5 text-sm font-medium ${
                  view === link.id ? 'text-[#165B33] font-semibold' : 'text-[#52525B]'
                }`}
              >
                {link.label}
              </button>
            ))}
          </nav>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1">
        {loading ? (
          <div className="max-w-6xl mx-auto px-6 py-16 space-y-6">
            <div className="h-64 rounded-2xl bg-[#EFEAE1] animate-pulse" />
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="h-72 rounded-2xl bg-[#EFEAE1] animate-pulse" />
              <div className="h-72 rounded-2xl bg-[#EFEAE1] animate-pulse" />
              <div className="h-72 rounded-2xl bg-[#EFEAE1] animate-pulse" />
            </div>
          </div>
        ) : error && !snapshot ? (
          <div className="max-w-lg mx-auto px-6 py-16 text-center space-y-4">
            <p className="font-display font-bold text-lg text-[#18181B]">Gagal Memuat Data Warung</p>
            <p className="text-sm text-[#52525B]">{error}</p>
            <button
              type="button"
              onClick={loadSnapshot}
              className="px-5 py-2.5 rounded-xl bg-[#165B33] text-white text-sm font-medium cursor-pointer"
            >
              Muat Ulang
            </button>
          </div>
        ) : snapshot ? (
          <>
            {view === 'menu' && (
              <StorefrontView
                kategori={snapshot.kategori}
                menu={snapshot.menu}
                cart={cart}
                onAddToCart={handleAddToCart}
                onUpdateQty={handleUpdateQty}
                onNavigate={(next) => navigate(next)}
              />
            )}

            {view === 'track' && (
              <TrackOrderView
                pesanan={snapshot.pesanan}
                initialOrderId={trackOrderId}
                onReorder={handleReorder}
                onOpenCustomer={(phone) => {
                  if (phone) setLoyaltyPhone(phone);
                  navigate('loyalty');
                }}
              />
            )}

            {view === 'loyalty' && (
              <LoyaltyPortalView
                pelanggan={snapshot.pelanggan}
                pesanan={snapshot.pesanan}
                initialPhone={loyaltyPhone}
                onReorder={handleReorder}
                onTrackOrder={(orderId) => {
                  setTrackOrderId(orderId);
                  navigate('track');
                }}
              />
            )}

            {view === 'strategy' && (
              <StrategyErdView
                snapshot={snapshot}
                onNavigateAdmin={() => navigate('admin')}
              />
            )}

            {view === 'auth' && (
              <CustomerAuthView
                customerSession={customerSession}
                onAuthenticated={(customer) => {
                  handleCustomerAuthenticated(customer);
                  loadSnapshot();
                  navigate('menu');
                }}
                onLogout={handleCustomerLogout}
                onNavigate={(next) => navigate(next)}
              />
            )}

            {view === 'admin' &&
              (!staffSession ? (
                <AdminPinGate onAuthenticated={(session) => setStaffSession(session)} />
              ) : (
                <AdminDashboardView
                  snapshot={snapshot}
                  employee={staffSession.employee}
                  token={staffSession.token}
                  realtimeConnected={realtimeConnected}
                  onLogout={() => setStaffSession(null)}
                  onRefresh={loadSnapshot}
                />
              ))}
          </>
        ) : null}
      </main>

      {/* Clean Editorial Footer */}
      <footer className="border-t border-black/8 bg-white">
        <div className="max-w-7xl mx-auto px-6 py-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-[#52525B]">
          <div>
            <p className="font-display font-semibold text-sm text-[#18181B]">
              Warung Penyet Lamongan · Ayam Goreng Mbak Puji
            </p>
            <p className="mt-1">Kota Semarang · Buka Sore &amp; Malam Hari (16.00 – 23.30 WIB)</p>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <button type="button" onClick={() => navigate('menu')} className="hover:text-[#18181B] cursor-pointer">
              Katalog Menu
            </button>
            <button type="button" onClick={() => navigate('track')} className="hover:text-[#18181B] cursor-pointer">
              Lacak Pesanan
            </button>
            <button type="button" onClick={() => navigate('loyalty')} className="hover:text-[#18181B] cursor-pointer">
              Poin Loyalitas
            </button>
            <button type="button" onClick={() => navigate('auth')} className="hover:text-[#18181B] cursor-pointer">
              Masuk / Daftar
            </button>
            <button type="button" onClick={() => navigate('strategy')} className="hover:text-[#18181B] cursor-pointer">
              ERD &amp; SIM
            </button>
            <button type="button" onClick={() => navigate('admin')} className="hover:text-[#18181B] cursor-pointer">
              Admin
            </button>
          </div>
        </div>
      </footer>

      {/* Cart & Checkout Drawer */}
      {snapshot && (
        <CartDrawer
          open={cartOpen}
          onClose={() => setCartOpen(false)}
          cart={cart}
          karyawan={snapshot.karyawan}
          pelangganList={snapshot.pelanggan}
          loggedInCustomer={customerSession}
          onUpdateQty={handleUpdateQty}
          onClearCart={() => setCart([])}
          onOrderSuccess={(orderId) => {
            setCartOpen(false);
            setTrackOrderId(orderId);
            loadSnapshot();
            navigate('track');
          }}
        />
      )}
    </div>
  );
}
