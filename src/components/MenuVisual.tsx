import { useState } from 'react';
import { Coffee, Flame, UtensilsCrossed } from 'lucide-react';
import type { MenuItem } from '../types/database';

interface MenuVisualProps {
  item: MenuItem;
  className?: string;
}

export function MenuVisual({ item, className = 'w-full h-full' }: MenuVisualProps) {
  const [imgFailed, setImgFailed] = useState(false);

  const imageSrc = item.gambar_url && !imgFailed ? item.gambar_url : '';

  if (imageSrc) {
    return (
      <img
        src={imageSrc}
        alt={item.nama_menu}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${className} object-cover`}
      />
    );
  }

  const isDrink = item.id_kategori === 'KTG03' || /teh|jeruk|es /i.test(item.nama_menu);
  const isSnack = item.id_kategori === 'KTG04' || /kerupuk/i.test(item.nama_menu);
  const isRice = /nasi/i.test(item.nama_menu);

  return (
    <div
      className={`${className} flex flex-col items-center justify-center bg-gradient-to-br ${
        isDrink
          ? 'from-[#F3EFE8] via-[#E9E4D8] to-[#DCE8DF] text-[#165B33]'
          : isSnack
            ? 'from-[#F3EFE8] via-[#EFE7D6] to-[#F7DFC2] text-[#B45309]'
            : 'from-[#F3EFE8] via-[#ECE5D8] to-[#E5DDD0] text-[#18181B]'
      } p-6 select-none`}
    >
      <div className="w-14 h-14 rounded-full border border-black/10 bg-white/75 flex items-center justify-center mb-3">
        {isDrink ? (
          <Coffee className="w-6 h-6 text-[#165B33]" />
        ) : isRice ? (
          <UtensilsCrossed className="w-6 h-6 text-[#165B33]" />
        ) : (
          <Flame className="w-6 h-6 text-[#D97706]" />
        )}
      </div>
      <span className="font-display font-semibold text-sm text-center text-[#18181B] line-clamp-1">
        {item.nama_menu}
      </span>
      <span className="text-xs text-[#52525B] mt-0.5">{item.nama_kategori || 'Sajian Warung'}</span>
    </div>
  );
}
