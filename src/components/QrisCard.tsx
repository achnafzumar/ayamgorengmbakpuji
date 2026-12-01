import { formatRupiah } from '../services/warungApi';

interface QrisCardProps {
  amount: number;
}

export function QrisCard({ amount }: QrisCardProps) {
  return (
    <div className="rounded-xl border border-black/10 bg-white p-4">
      <div className="flex items-center justify-between border-b border-black/8 pb-2.5 mb-3">
        <div>
          <p className="font-display font-bold text-sm text-[#18181B]">QRIS · Ayam Goreng Mbak Puji</p>
          <p className="text-xs font-mono tabular-nums text-[#52525B]">NMID: ID1025438671281 · A01</p>
        </div>
        <span className="text-xs font-medium text-[#165B33]">GPN Terverifikasi</span>
      </div>

      <div className="flex items-center gap-4">
        {/* Crisp SVG QR matrix representation */}
        <div className="w-24 h-24 shrink-0 rounded-lg border border-black/10 bg-white p-2 flex items-center justify-center">
          <svg viewBox="0 0 36 36" className="w-full h-full text-[#18181B]" aria-label="QRIS Ayam Goreng Mbak Puji">
            <rect x="2" y="2" width="10" height="10" fill="none" stroke="currentColor" strokeWidth="2" />
            <rect x="5" y="5" width="4" height="4" fill="currentColor" />
            <rect x="24" y="2" width="10" height="10" fill="none" stroke="currentColor" strokeWidth="2" />
            <rect x="27" y="5" width="4" height="4" fill="currentColor" />
            <rect x="2" y="24" width="10" height="10" fill="none" stroke="currentColor" strokeWidth="2" />
            <rect x="5" y="27" width="4" height="4" fill="currentColor" />
            <path
              d="M15 3h3v3h-3zM19 5h2v4h-2zM15 9h3v4h-3zM3 15h4v3H3zM9 15h3v2H9zM15 15h6v6h-6zM23 15h4v3h-4zM29 15h4v5h-4zM14 23h4v4h-4zM20 23h5v3h-5zM27 23h6v4h-6zM15 29h4v4h-4zM22 29h3v4h-3zM28 30h5v3h-5z"
              fill="currentColor"
            />
          </svg>
        </div>

        <div className="min-w-0">
          <p className="text-xs text-[#52525B]">Total Tagihan QRIS</p>
          <p className="font-mono font-semibold text-lg tabular-nums text-[#18181B] mt-0.5">
            {formatRupiah(amount)}
          </p>
          <p className="text-xs text-[#52525B] mt-1.5 leading-relaxed">
            Scan menggunakan m-Banking, GoPay, OVO, DANA, atau ShopeePay. Pesanan langsung masuk ke kasir untuk verifikasi.
          </p>
        </div>
      </div>
    </div>
  );
}
