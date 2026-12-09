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

  // 1. Берем название (Swag Bag -> swagbag)
  const collectionSlug = (gift.name || '').toLowerCase().replace(/\s+/g, '');
  
  // 2. Берем номер (191738)
  const serial = (gift.serial || '').replace('#', ''); 

  // 3. Собираем ссылку на Fragment
  const fragmentUrl = `https://nft.fragment.com/gift/${collectionSlug}-${serial}.large.jpg`;

  // 4. Используем внешний прокси (обходит блокировки CORS и блокировки Vercel)
  const proxyUrl = `https://images.weserv.nl/?url=${encodeURIComponent(fragmentUrl)}`;

  // --- ЛОГ ДЛЯ ПРОВЕРКИ (Потом можешь удалить) ---
  console.log("ДАННЫЕ В КОМПОНЕНТЕ:", { 
    name: gift.name, 
    serial: gift.serial, 
    slug: collectionSlug,
    finalUrl: proxyUrl 
  });

  // Заглушка, если картинка не загрузилась
  if (imgFailed) {
    return (
      <div
        className={`${sizeClass} relative overflow-hidden flex items-center justify-center bg-gradient-to-br from-[#1b1912] via-[#111114] to-[#0d140c] border border-[#d4af37]/25 ${className}`}
        aria-label={gift.name}
      >
        <svg viewBox="0 0 120 120" className="w-[74%] h-[74%]" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <defs>
            <linearGradient id="vaultGold" x1="16" y1="16" x2="104" y2="104" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#f3dc8a" />
              <stop offset="50%" stopColor="#d4af37" />
              <stop offset="100%" stopColor="#8a6c16" />
            </linearGradient>
            <linearGradient id="vaultLime" x1="36" y1="30" x2="84" y2="90" gradientUnits="userSpaceOnUse">
              <stop offset="0%" stopColor="#a3e635" />
              <stop offset="100%" stopColor="#4d7c0f" />
            </linearGradient>
          </defs>
          <polygon points="60,10 104,35 104,85 60,110 16,85 16,35" stroke="url(#vaultGold)" strokeWidth="2.5" fill="rgba(212,175,55,0.08)" />
          <polygon points="60,22 93,41 93,79 60,98 27,79 27,41" stroke="rgba(212,175,55,0.35)" strokeWidth="1.2" fill="rgba(9,9,11,0.75)" />
          <path d="M60 34L79 60L60 86L41 60L60 34Z" stroke="url(#vaultLime)" strokeWidth="2" fill="rgba(163,230,53,0.12)" />
          <circle cx="60" cy="60" r="8" fill="url(#vaultGold)" />
          <circle cx="60" cy="60" r="3" fill="#09090b" />
        </svg>
      </div>
    );
  }

  return (
    <div className={`${sizeClass} relative overflow-hidden bg-[#0d0d10] border border-white/10 ${className}`}>
      <img
        src={proxyUrl}
        alt={`${gift.name} ${gift.serial}`}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className="w-full h-full object-cover"
        loading="lazy"
      />
    </div>
  );
}
