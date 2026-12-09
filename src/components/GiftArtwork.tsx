import { useState } from 'react';
import type { ParsedTelegramGift } from '../lib/escrowEngine';

interface GiftArtworkProps {
  gift: ParsedTelegramGift;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function GiftArtwork({ gift, size = 'md', className = '' }: GiftArtworkProps) {
  const [imgFailed, setImgFailed] = useState(false);

  const sizeClass =
    size === 'sm'
      ? 'w-14 h-14 rounded-xl'
      : size === 'lg'
        ? 'w-28 h-28 sm:w-32 sm:h-32 rounded-2xl'
        : 'w-full aspect-square rounded-xl';

  // 1. Берем название (например, "Swag Bag") и делаем "swagbag"
  const collectionSlug = gift.name.toLowerCase().replace(/\s+/g, '');
  // 2. Берем номер (например, 191738)
  const serial = gift.serial; 
  
  // 3. Собираем прямую ссылку на Fragment
  const fragmentUrl = `https://nft.fragment.com/gift/${collectionSlug}-${serial}.large.jpg`;

  // 4. Прогоняем через наш прокси на Vercel, чтобы не было CORS
  const proxyUrl = `/api/proxy-image?url=${encodeURIComponent(fragmentUrl)}`;

  if (imgFailed) {
    return (
      <div
        className={`${sizeClass} relative overflow-hidden flex items-center justify-center bg-gradient-to-br from-[#1b1912] via-[#111114] to-[#0d140c] border border-[#d4af37]/25 ${className}`}
        aria-label={gift.name}
      >
        {/* Твоя заглушка (SVG) */}
        <svg viewBox="0 0 120 120" className="w-[74%] h-[74%]" fill="none" xmlns="http://www.w3.org/2000/svg">
           {/* ... (вставь свой SVG код заглушки сюда) ... */}
           <text x="50%" y="50%" dominantBaseline="middle" textAnchor="middle" fill="#d4af37" fontSize="12">Нет фото</text>
        </svg>
      </div>
    );
  }

  return (
    <div className={`${sizeClass} relative overflow-hidden bg-[#0d0d10] border border-white/10 ${className}`}>
      <img
        src={proxyUrl} // <--- ВСЕГДА БЕРЕМ С ФРАГМЕНТА ЧЕРЕЗ ПРОКСИ
        alt={`${gift.name} ${gift.serial}`}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className="w-full h-full object-cover"
        loading="lazy"
      />
    </div>
  );
}
