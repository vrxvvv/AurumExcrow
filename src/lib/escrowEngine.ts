export type ScreenId = 'home' | 'offer' | 'deals';

export type OfferRole = 'buyer' | 'seller';

export type PaymentMethod = 'crypto' | 'card';

export type BuyerCurrency = 'TON' | 'GRAM';

export type CryptoTransferStatus =
  | 'pending'
  | 'buyer_marked_paid'
  | 'verifying'
  | 'confirmed';

export type GiftTransferStatus =
  | 'pending'
  | 'awaiting_gift'
  | 'seller_marked_sent'
  | 'verifying'
  | 'confirmed';

export type PayoutStatus = 'pending' | 'sending' | 'completed';

export type OfferFilter = 'all' | 'active' | 'completed';

export interface ParsedTelegramGift {
  url: string;
  displayLink: string;
  name: string;
  serial: string;
  collection: string;
  previewImageUrl?: string;
  isVectorEmblem?: boolean;
}

export interface EscrowOffer {
  offerId: string;
  gift: ParsedTelegramGift;
  priceTon: number;
  buyerCurrency: BuyerCurrency;
  escrowWalletAddress: string;
  receiverUsername: string;
  paymentMethod: PaymentMethod;
  cryptoTransferStatus: CryptoTransferStatus;
  giftTransferStatus: GiftTransferStatus;
  payoutStatus: PayoutStatus;
  sellerPayoutDetails: string;
  escrowKey: string | null;
  createdAt: string;
  updatedAt: string;
  keyCopied: boolean;
}

export interface AdminNotification {
  id: string;
  offerId: string;
  actor: 'buyer' | 'seller';
  title: string;
  detail: string;
  payoutDetails?: string;
  escrowKey?: string | null;
  timestamp: string;
  read: boolean;
}

export interface AdminFlags {
  networkError: boolean;
  userBanned: boolean;
}

export interface ToastNotice {
  id: number;
  message: string;
  tone: 'gold' | 'lime' | 'danger';
}

export interface AppState {
  screen: ScreenId;
  activeRole: OfferRole;
  offers: EscrowOffer[];
  activeOfferId: string | null;
  notifications: AdminNotification[];
  adminOpen: boolean;
  adminFlags: AdminFlags;
  pendingAdminAction: 'confirm_crypto' | 'confirm_gift' | 'send_funds' | null;
  toast: ToastNotice | null;
}

/** 1 TON = 95 RUB (so 1 000 TON = 95 000 RUB) */
export const TON_RUB_RATE = 95;
/** Indicative TON -> GRAM display conversion */
export const TON_GRAM_RATE = 1420;
export const CARD_FEE_PERCENT = 10;

export const DEFAULT_ESCROW_WALLETS: Record<BuyerCurrency, string> = {
  TON: 'UQBx9f72Lm4vK8qR3tW1pZ6nC0yH5jD4kPz8aN2m',
  GRAM: 'UQC7m9vR4kP2xL8nT1wQ5zB3yF6jH0dS9eK4gR7p',
};

export const DEFAULT_RECEIVER_USERNAME = '@escrow_vault';

export function normalizeReceiverUsername(raw: string): {
  valid: boolean;
  username: string;
  error?: string;
} {
  let cleaned = raw.trim();
  if (!cleaned) {
    return {
      valid: false,
      username: '',
      error: 'Укажите юзернейм аккаунта-получателя (например, @escrow_vault).',
    };
  }
  cleaned = cleaned
    .replace(/^https?:\/\/(www\.)?(t\.me|telegram\.me)\//i, '')
    .replace(/^\/+/, '');
  if (!cleaned.startsWith('@')) {
    cleaned = `@${cleaned}`;
  }
  if (!/^@[A-Za-z0-9_]{3,32}$/.test(cleaned)) {
    return {
      valid: false,
      username: cleaned,
      error: 'Некорректный юзернейм. Используйте формат @username (латиница, цифры, _).',
    };
  }
  return { valid: true, username: cleaned };
}

const FALLBACK_GALLERY = [
  '/src/assets/images/nft_golden_crown_1796706392163.jpg',
  '/src/assets/images/nft_obsidian_watch_1796707132938.jpg',
  '/src/assets/images/nft_amber_diamond_1796706351340.jpg',
];

function hashString(input: string): number {
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    hash = (hash * 31 + input.charCodeAt(i)) >>> 0;
  }
  return hash;
}

function humanizeSlug(slug: string): string {
  const spaced = slug
    .replace(/[_-]+/g, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/\s+/g, ' ')
    .trim();
  if (!spaced) return 'Telegram NFT Gift';
  return spaced
    .split(' ')
    .map((word) => (word ? word[0].toUpperCase() + word.slice(1) : ''))
    .join(' ');
}

/**
 * Parses a Telegram gift link such as:
 * - https://t.me/nft/PlushPepe-1234
 * - t.me/nft/DurovCap-77
 * - https://t.me/gift/ImperialCrown-412
 * - https://telegram.me/nft/SwissWatch-89
 */
export function parseTelegramGiftLink(rawUrl: string): {
  valid: boolean;
  gift?: ParsedTelegramGift;
  error?: string;
} {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { valid: false, error: 'Укажите ссылку на подарок в Telegram (например, https://t.me/nft/PlushPepe-1234).' };
  }

  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let parsed: URL;
  try {
    parsed = new URL(withProtocol);
  } catch {
    return { valid: false, error: 'Некорректный формат ссылки. Пример: https://t.me/nft/PlushPepe-1234' };
  }

  const host = parsed.hostname.toLowerCase().replace(/^www\./, '');
  if (host !== 't.me' && host !== 'telegram.me' && host !== 'telegram.dog') {
    return { valid: false, error: 'Ссылка должна вести на Telegram (t.me/nft/... или t.me/...).' };
  }

  const segments = parsed.pathname.split('/').filter(Boolean);
  if (segments.length === 0) {
    return { valid: false, error: 'Укажите полную ссылку на конкретный подарок, например t.me/nft/PlushPepe-1234.' };
  }

  const lastSegment = decodeURIComponent(segments[segments.length - 1]);
  const serialMatch = lastSegment.match(/^(.+?)[-–_#](\d+)$/);
  const rawName = serialMatch ? serialMatch[1] : lastSegment;
  const serial = serialMatch ? `#${serialMatch[2]}` : '#NFT';
  const name = humanizeSlug(rawName);
  const collection =
    segments[0]?.toLowerCase() === 'nft'
      ? 'Telegram NFT Collectible'
      : 'Telegram Gift';

  const normalizedUrl = `https://t.me/${segments.join('/')}`;
  const displayLink = `t.me/${segments.join('/')}`;

  // Pick a cohesive luxury preview image deterministically based on name
  const lower = rawName.toLowerCase();
  let previewImageUrl: string | undefined;
  let isVectorEmblem = false;
  if (lower.includes('crown') || lower.includes('pepe') || lower.includes('king') || lower.includes('royal')) {
    previewImageUrl = FALLBACK_GALLERY[0];
  } else if (lower.includes('watch') || lower.includes('tourbillon') || lower.includes('clock') || lower.includes('swiss')) {
    previewImageUrl = FALLBACK_GALLERY[1];
  } else if (lower.includes('diamond') || lower.includes('prism') || lower.includes('crystal') || lower.includes('ring') || lower.includes('star')) {
    previewImageUrl = FALLBACK_GALLERY[2];
  } else {
    const idx = hashString(lastSegment) % (FALLBACK_GALLERY.length + 1);
    if (idx < FALLBACK_GALLERY.length) {
      previewImageUrl = FALLBACK_GALLERY[idx];
    } else {
      isVectorEmblem = true;
    }
  }

  return {
    valid: true,
    gift: {
      url: normalizedUrl,
      displayLink,
      name,
      serial,
      collection,
      previewImageUrl,
      isVectorEmblem,
    },
  };
}

const KEY_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/** Generates short TX-XXXX key for seller transfer confirmation */
export function generateShortEscrowKey(rand: () => number = Math.random): string {
  let out = '';
  for (let i = 0; i < 4; i++) {
    const idx = Math.floor(rand() * KEY_ALPHABET.length) % KEY_ALPHABET.length;
    out += KEY_ALPHABET[idx];
  }
  return `TX-${out}`;
}

export function generateOfferId(
  existingIds: string[] = [],
  rand: () => number = Math.random,
): string {
  for (let attempt = 0; attempt < 20; attempt++) {
    const num = 10000 + Math.floor(rand() * 89999);
    const id = String(num);
    if (!existingIds.includes(id)) return id;
  }
  return String(Date.now()).slice(-6);
}

/** Extracts offerId and optional role (?offer_id=123&role=buyer) from URL, query string, or raw ID */
export function parseOfferLinkInput(raw: string): { offerId: string; role?: OfferRole } | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const idMatch = trimmed.match(/[?&]offer_id=([A-Za-z0-9_-]+)/i);
  const roleMatch = trimmed.match(/[?&]role=(buyer|seller)/i);
  const role = roleMatch?.[1]?.toLowerCase() as OfferRole | undefined;

  if (idMatch?.[1]) {
    return { offerId: idMatch[1], role };
  }

  const directMatch = trimmed.match(/^([A-Za-z0-9_-]{2,32})$/);
  if (directMatch?.[1]) {
    return { offerId: directMatch[1] };
  }

  return null;
}

export function buildOfferShareUrl(
  offerId: string,
  role: OfferRole,
  origin: string = '',
): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const query = `?offer_id=${encodeURIComponent(offerId)}&role=${role}`;
  return cleanOrigin ? `${cleanOrigin}/${query}` : query;
}

export function buildBuyerPaymentLink(offer: EscrowOffer): string {
  if (offer.buyerCurrency === 'GRAM') {
    const gramAmount = calculateGramAmount(offer.priceTon);
    return `https://app.tonkeeper.com/transfer/${offer.escrowWalletAddress}?text=${encodeURIComponent(`ESCROW-${offer.offerId}-GRAM-${gramAmount}`)}`;
  }
  const nanoTon = Math.round(offer.priceTon * 1_000_000_000);
  return `ton://transfer/${offer.escrowWalletAddress}?amount=${nanoTon}&text=${encodeURIComponent(`ESCROW-${offer.offerId}`)}`;
}

export function formatSpacedInteger(value: number): string {
  const rounded = Math.round(value);
  return String(rounded).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

export function formatTonAmount(amount: number): string {
  const isWhole = Math.abs(amount - Math.round(amount)) < 0.005;
  if (isWhole) {
    return `${formatSpacedInteger(amount)} TON`;
  }
  const fixed = amount.toFixed(2);
  const [intPart, decPart] = fixed.split('.');
  return `${intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ' ')}.${decPart} TON`;
}

export function calculateGramAmount(tonAmount: number): number {
  return Math.round(tonAmount * TON_GRAM_RATE);
}

export function formatBuyerCryptoAmount(tonAmount: number, currency: BuyerCurrency): string {
  if (currency === 'GRAM') {
    return `${formatSpacedInteger(calculateGramAmount(tonAmount))} GRAM`;
  }
  return formatTonAmount(tonAmount);
}

export function calculateRubAmount(tonAmount: number): number {
  return Math.round(tonAmount * TON_RUB_RATE);
}

export function calculateCardNetRub(tonAmount: number): {
  grossRub: number;
  feeRub: number;
  netRub: number;
} {
  const grossRub = calculateRubAmount(tonAmount);
  const feeRub = Math.round((grossRub * CARD_FEE_PERCENT) / 100);
  const netRub = grossRub - feeRub;
  return { grossRub, feeRub, netRub };
}

export function formatRubAmount(rubAmount: number): string {
  return `${formatSpacedInteger(rubAmount)} RUB`;
}

export function currentTimeLabel(date: Date = new Date()): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

export function getCryptoStatusLabel(status: CryptoTransferStatus): string {
  switch (status) {
    case 'pending':
      return 'Ожидает перевода покупателем';
    case 'buyer_marked_paid':
      return 'Покупатель отметил перевод · Ожидает проверки Escrow';
    case 'verifying':
      return 'Проверка поступления криптовалюты...';
    case 'confirmed':
      return 'Средства покупателя успешно зарезервированы в Escrow';
  }
}

export function getGiftStatusLabel(
  status: GiftTransferStatus,
  receiverUsername?: string,
): string {
  const target = receiverUsername?.trim();
  switch (status) {
    case 'pending':
      return 'Ожидает подтверждения продавцом';
    case 'awaiting_gift':
      return target
        ? `Ожидает отправки подарка на ${target}`
        : 'Ожидает отправки подарка в систему Escrow';
    case 'seller_marked_sent':
      return target
        ? `Продавец отметил отправку · Проверка ${target}`
        : 'Продавец отметил отправку · Проверка системой Escrow';
    case 'verifying':
      return 'Автоматическая проверка получения подарка...';
    case 'confirmed':
      return target
        ? `Подарок получен системой Escrow (${target})`
        : 'Подарок получен системой Escrow';
  }
}

export function getPayoutStatusLabel(status: PayoutStatus): string {
  switch (status) {
    case 'pending':
      return 'Ожидает завершения обоих этапов';
    case 'sending':
      return 'Отправка выплаты продавцу...';
    case 'completed':
      return 'Сделка завершена · Выплата отправлена';
  }
}

export function getPaymentMethodLabel(method: PaymentMethod): string {
  return method === 'card' ? 'Банковская карта' : 'Крипто-кошелек';
}

export function validateAdminOfferInput(input: {
  giftLinkRaw: string;
  priceTonRaw: string;
  escrowWalletRaw: string;
  receiverUsernameRaw: string;
}): {
  valid: boolean;
  priceTon: number;
  gift?: ParsedTelegramGift;
  escrowWallet: string;
  receiverUsername: string;
  error?: string;
} {
  const parsedGift = parseTelegramGiftLink(input.giftLinkRaw);
  if (!parsedGift.valid || !parsedGift.gift) {
    return {
      valid: false,
      priceTon: 0,
      escrowWallet: '',
      receiverUsername: '',
      error: parsedGift.error ?? 'Укажите корректную ссылку на подарок в Telegram.',
    };
  }

  const normalized = input.priceTonRaw.replace(',', '.').replace(/\s+/g, '').trim();
  const priceTon = Number(normalized);
  if (!normalized || !Number.isFinite(priceTon) || priceTon < 10) {
    return {
      valid: false,
      priceTon: 0,
      escrowWallet: '',
      receiverUsername: '',
      error: 'Укажите цену покупки не менее 10 TON.',
    };
  }
  if (priceTon > 500000) {
    return {
      valid: false,
      priceTon: 0,
      escrowWallet: '',
      receiverUsername: '',
      error: 'Максимальная сумма оффера — 500 000 TON.',
    };
  }

  const escrowWallet = input.escrowWalletRaw.trim();
  if (escrowWallet.length < 10) {
    return {
      valid: false,
      priceTon: 0,
      escrowWallet: '',
      receiverUsername: '',
      error: 'Укажите корректный адрес кошелька Escrow для перевода покупателем.',
    };
  }

  const parsedReceiver = normalizeReceiverUsername(input.receiverUsernameRaw);
  if (!parsedReceiver.valid) {
    return {
      valid: false,
      priceTon: 0,
      escrowWallet: '',
      receiverUsername: '',
      error: parsedReceiver.error,
    };
  }

  return {
    valid: true,
    priceTon,
    gift: parsedGift.gift,
    escrowWallet,
    receiverUsername: parsedReceiver.username,
  };
}

export function validateSellerPayoutDetails(
  raw: string,
  method: PaymentMethod,
): { valid: boolean; cleaned: string; error?: string } {
  const cleaned = raw.trim();
  if (!cleaned) {
    return {
      valid: false,
      cleaned: '',
      error:
        method === 'card'
          ? 'Укажите номер банковской карты для получения средств.'
          : 'Укажите адрес TON-кошелька для получения средств.',
    };
  }

  if (method === 'card') {
    const digits = cleaned.replace(/\D/g, '');
    if (digits.length < 16 || digits.length > 19) {
      return {
        valid: false,
        cleaned,
        error: 'Введите корректный номер банковской карты (16–19 цифр).',
      };
    }
    return { valid: true, cleaned };
  }

  if (cleaned.length < 10) {
    return {
      valid: false,
      cleaned,
      error: 'Введите корректный адрес кошелька TON (минимум 10 символов).',
    };
  }

  return { valid: true, cleaned };
}

export function createSeededOffers(): EscrowOffer[] {
  const crownGift = parseTelegramGiftLink('https://t.me/nft/ImperialCrown-0412').gift!;
  const watchGift = parseTelegramGiftLink('https://t.me/nft/SwissTourbillon-0089').gift!;

  return [
    {
      offerId: '123',
      gift: crownGift,
      priceTon: 1000,
      buyerCurrency: 'TON',
      escrowWalletAddress: DEFAULT_ESCROW_WALLETS.TON,
      receiverUsername: DEFAULT_RECEIVER_USERNAME,
      paymentMethod: 'card',
      cryptoTransferStatus: 'pending',
      giftTransferStatus: 'pending',
      payoutStatus: 'pending',
      sellerPayoutDetails: '',
      escrowKey: null,
      createdAt: '21:15:00',
      updatedAt: '21:15:00',
      keyCopied: false,
    },
    {
      offerId: '742',
      gift: watchGift,
      priceTon: 1650,
      buyerCurrency: 'GRAM',
      escrowWalletAddress: DEFAULT_ESCROW_WALLETS.GRAM,
      receiverUsername: DEFAULT_RECEIVER_USERNAME,
      paymentMethod: 'crypto',
      cryptoTransferStatus: 'pending',
      giftTransferStatus: 'pending',
      payoutStatus: 'pending',
      sellerPayoutDetails: '',
      escrowKey: null,
      createdAt: '20:40:12',
      updatedAt: '20:40:12',
      keyCopied: false,
    },
  ];
}

export function createInitialState(
  initialOfferId?: string | null,
  initialRole: OfferRole = 'seller',
): AppState {
  const seeded = createSeededOffers();
  let offers = seeded;
  let activeOfferId: string | null = null;
  let screen: ScreenId = 'home';

  if (initialOfferId) {
    const existing = offers.find((o) => o.offerId === initialOfferId);
    if (existing) {
      activeOfferId = existing.offerId;
      screen = 'offer';
    } else {
      const fallbackGift = parseTelegramGiftLink(`https://t.me/nft/TelegramGift-${initialOfferId}`).gift!;
      const generatedFallback: EscrowOffer = {
        offerId: initialOfferId,
        gift: fallbackGift,
        priceTon: 1000,
        buyerCurrency: 'TON',
        escrowWalletAddress: DEFAULT_ESCROW_WALLETS.TON,
        receiverUsername: DEFAULT_RECEIVER_USERNAME,
        paymentMethod: 'crypto',
        cryptoTransferStatus: 'pending',
        giftTransferStatus: 'pending',
        payoutStatus: 'pending',
        sellerPayoutDetails: '',
        escrowKey: null,
        createdAt: currentTimeLabel(),
        updatedAt: currentTimeLabel(),
        keyCopied: false,
      };
      offers = [generatedFallback, ...offers];
      activeOfferId = generatedFallback.offerId;
      screen = 'offer';
    }
  }

  return {
    screen,
    activeRole: initialRole,
    offers,
    activeOfferId,
    notifications: [],
    adminOpen: false,
    adminFlags: {
      networkError: false,
      userBanned: false,
    },
    pendingAdminAction: null,
    toast: null,
  };
}

export function getActiveOffer(state: AppState): EscrowOffer | null {
  if (!state.offers.length) return null;
  if (state.activeOfferId) {
    const found = state.offers.find((o) => o.offerId === state.activeOfferId);
    if (found) return found;
  }
  return state.offers[0];
}

export function createAdminOffer(
  state: AppState,
  input: {
    gift: ParsedTelegramGift;
    priceTon: number;
    buyerCurrency: BuyerCurrency;
    escrowWalletAddress: string;
    receiverUsername: string;
    paymentMethod: PaymentMethod;
  },
  now: string = currentTimeLabel(),
  rand: () => number = Math.random,
): { state: AppState; offer: EscrowOffer } {
  const offerId = generateOfferId(
    state.offers.map((o) => o.offerId),
    rand,
  );

  const offer: EscrowOffer = {
    offerId,
    gift: input.gift,
    priceTon: input.priceTon,
    buyerCurrency: input.buyerCurrency,
    escrowWalletAddress: input.escrowWalletAddress,
    receiverUsername: input.receiverUsername,
    paymentMethod: input.paymentMethod,
    cryptoTransferStatus: 'pending',
    giftTransferStatus: 'pending',
    payoutStatus: 'pending',
    sellerPayoutDetails: '',
    escrowKey: null,
    createdAt: now,
    updatedAt: now,
    keyCopied: false,
  };

  return {
    offer,
    state: {
      ...state,
      offers: [offer, ...state.offers],
      activeOfferId: offer.offerId,
    },
  };
}

export function openOfferWithRole(
  state: AppState,
  offerId: string,
  role: OfferRole,
  now: string = currentTimeLabel(),
): AppState {
  const existing = state.offers.find((o) => o.offerId === offerId);
  if (existing) {
    return {
      ...state,
      screen: 'offer',
      activeRole: role,
      activeOfferId: existing.offerId,
    };
  }

  const fallbackGift = parseTelegramGiftLink(`https://t.me/nft/TelegramGift-${offerId}`).gift!;
  const fallbackOffer: EscrowOffer = {
    offerId,
    gift: fallbackGift,
    priceTon: 1000,
    buyerCurrency: 'TON',
    escrowWalletAddress: DEFAULT_ESCROW_WALLETS.TON,
    receiverUsername: DEFAULT_RECEIVER_USERNAME,
    paymentMethod: 'crypto',
    cryptoTransferStatus: 'pending',
    giftTransferStatus: 'pending',
    payoutStatus: 'pending',
    sellerPayoutDetails: '',
    escrowKey: null,
    createdAt: now,
    updatedAt: now,
    keyCopied: false,
  };

  return {
    ...state,
    screen: 'offer',
    activeRole: role,
    activeOfferId: fallbackOffer.offerId,
    offers: [fallbackOffer, ...state.offers],
  };
}

export function buyerMarkCryptoPaid(
  state: AppState,
  offerId: string,
  now: string = currentTimeLabel(),
  rand: () => number = Math.random,
): AppState {
  const target = state.offers.find((o) => o.offerId === offerId);
  if (!target || target.cryptoTransferStatus === 'confirmed') return state;

  const offers = state.offers.map((o) =>
    o.offerId === offerId
      ? {
          ...o,
          cryptoTransferStatus: 'buyer_marked_paid' as CryptoTransferStatus,
          updatedAt: now,
        }
      : o,
  );

  const notification: AdminNotification = {
    id: `notif-buyer-${Date.now()}-${Math.floor(rand() * 10000)}`,
    offerId,
    actor: 'buyer',
    title: `Покупатель отметил перевод крипты (#${offerId})`,
    detail: `${formatBuyerCryptoAmount(target.priceTon, target.buyerCurrency)} → ${target.escrowWalletAddress.slice(0, 10)}...`,
    timestamp: now,
    read: false,
  };

  return {
    ...state,
    offers,
    notifications: [notification, ...state.notifications].slice(0, 30),
  };
}

export function sellerConfirmOffer(
  state: AppState,
  offerId: string,
  payoutDetails: string,
  now: string = currentTimeLabel(),
  rand: () => number = Math.random,
): { state: AppState; key: string | null } {
  const target = state.offers.find((o) => o.offerId === offerId);
  if (!target) return { state, key: null };

  const escrowKey = target.escrowKey ?? generateShortEscrowKey(rand);
  const offers = state.offers.map((o) =>
    o.offerId === offerId
      ? {
          ...o,
          sellerPayoutDetails: payoutDetails,
          escrowKey,
          giftTransferStatus: 'awaiting_gift' as GiftTransferStatus,
          updatedAt: now,
        }
      : o,
  );

  const notification: AdminNotification = {
    id: `notif-seller-${Date.now()}-${Math.floor(rand() * 10000)}`,
    offerId,
    actor: 'seller',
    title: `Продавец подтвердил оффер #${offerId}`,
    detail: `${target.gift.name} ${target.gift.serial} · ${formatTonAmount(target.priceTon)} (${getPaymentMethodLabel(target.paymentMethod)})`,
    payoutDetails,
    escrowKey,
    timestamp: now,
    read: false,
  };

  return {
    key: escrowKey,
    state: {
      ...state,
      offers,
      notifications: [notification, ...state.notifications].slice(0, 30),
    },
  };
}

export function sellerMarkGiftSent(
  state: AppState,
  offerId: string,
  now: string = currentTimeLabel(),
  rand: () => number = Math.random,
): AppState {
  const target = state.offers.find((o) => o.offerId === offerId);
  if (!target || target.giftTransferStatus === 'confirmed') return state;

  const offers = state.offers.map((o) =>
    o.offerId === offerId
      ? {
          ...o,
          giftTransferStatus: 'seller_marked_sent' as GiftTransferStatus,
          updatedAt: now,
        }
      : o,
  );

  const notification: AdminNotification = {
    id: `notif-sent-${Date.now()}-${Math.floor(rand() * 10000)}`,
    offerId,
    actor: 'seller',
    title: `Продавец нажал «Я отправил» (#${offerId})`,
    detail: `Ожидается проверка подарка ${target.gift.name} (${target.gift.displayLink}) на ${target.receiverUsername}`,
    payoutDetails: target.sellerPayoutDetails,
    escrowKey: target.escrowKey,
    timestamp: now,
    read: false,
  };

  return {
    ...state,
    offers,
    notifications: [notification, ...state.notifications].slice(0, 30),
  };
}

export function markOfferKeyCopied(state: AppState, offerId: string): AppState {
  return {
    ...state,
    offers: state.offers.map((o) =>
      o.offerId === offerId ? { ...o, keyCopied: true } : o,
    ),
  };
}

export function markAllNotificationsRead(state: AppState): AppState {
  return {
    ...state,
    notifications: state.notifications.map((n) => ({ ...n, read: true })),
  };
}

export function beginAdminConfirmCrypto(state: AppState, targetOfferId?: string): AppState {
  const offerId = targetOfferId ?? getActiveOffer(state)?.offerId;
  if (!offerId) return state;
  const offer = state.offers.find((o) => o.offerId === offerId);
  if (!offer || offer.cryptoTransferStatus === 'confirmed') return state;

  return {
    ...state,
    activeOfferId: offerId,
    pendingAdminAction: 'confirm_crypto',
    offers: state.offers.map((o) =>
      o.offerId === offerId ? { ...o, cryptoTransferStatus: 'verifying' } : o,
    ),
  };
}

export function finishAdminConfirmCrypto(
  state: AppState,
  targetOfferId?: string,
  now: string = currentTimeLabel(),
): AppState {
  const offerId = targetOfferId ?? getActiveOffer(state)?.offerId;
  if (!offerId) return { ...state, pendingAdminAction: null };

  return {
    ...state,
    pendingAdminAction: null,
    offers: state.offers.map((o) =>
      o.offerId === offerId
        ? { ...o, cryptoTransferStatus: 'confirmed', updatedAt: now }
        : o,
    ),
  };
}

export function beginAdminConfirmGift(state: AppState, targetOfferId?: string): AppState {
  const offerId = targetOfferId ?? getActiveOffer(state)?.offerId;
  if (!offerId) return state;
  const offer = state.offers.find((o) => o.offerId === offerId);
  if (!offer || offer.giftTransferStatus === 'confirmed') return state;

  return {
    ...state,
    activeOfferId: offerId,
    pendingAdminAction: 'confirm_gift',
    offers: state.offers.map((o) =>
      o.offerId === offerId ? { ...o, giftTransferStatus: 'verifying' } : o,
    ),
  };
}

export function finishAdminConfirmGift(
  state: AppState,
  targetOfferId?: string,
  now: string = currentTimeLabel(),
): AppState {
  const offerId = targetOfferId ?? getActiveOffer(state)?.offerId;
  if (!offerId) return { ...state, pendingAdminAction: null };

  return {
    ...state,
    pendingAdminAction: null,
    offers: state.offers.map((o) =>
      o.offerId === offerId
        ? { ...o, giftTransferStatus: 'confirmed', updatedAt: now }
        : o,
    ),
  };
}

export function beginAdminSendFunds(state: AppState, targetOfferId?: string): AppState {
  const offerId = targetOfferId ?? getActiveOffer(state)?.offerId;
  if (!offerId) return state;
  const offer = state.offers.find((o) => o.offerId === offerId);
  if (!offer || offer.payoutStatus === 'completed') return state;

  return {
    ...state,
    activeOfferId: offerId,
    pendingAdminAction: 'send_funds',
    offers: state.offers.map((o) =>
      o.offerId === offerId ? { ...o, payoutStatus: 'sending' } : o,
    ),
  };
}

export function finishAdminSendFunds(
  state: AppState,
  targetOfferId?: string,
  now: string = currentTimeLabel(),
): AppState {
  const offerId = targetOfferId ?? getActiveOffer(state)?.offerId;
  if (!offerId) return { ...state, pendingAdminAction: null };

  return {
    ...state,
    pendingAdminAction: null,
    offers: state.offers.map((o) =>
      o.offerId === offerId
        ? { ...o, payoutStatus: 'completed', updatedAt: now }
        : o,
    ),
  };
}

export function adminSetCryptoStatus(
  state: AppState,
  offerId: string,
  status: CryptoTransferStatus,
  now: string = currentTimeLabel(),
): AppState {
  return {
    ...state,
    pendingAdminAction: null,
    offers: state.offers.map((o) =>
      o.offerId === offerId ? { ...o, cryptoTransferStatus: status, updatedAt: now } : o,
    ),
  };
}

export function adminSetGiftStatus(
  state: AppState,
  offerId: string,
  status: GiftTransferStatus,
  now: string = currentTimeLabel(),
): AppState {
  return {
    ...state,
    pendingAdminAction: null,
    offers: state.offers.map((o) =>
      o.offerId === offerId ? { ...o, giftTransferStatus: status, updatedAt: now } : o,
    ),
  };
}

export function adminSetPayoutStatus(
  state: AppState,
  offerId: string,
  status: PayoutStatus,
  now: string = currentTimeLabel(),
): AppState {
  return {
    ...state,
    pendingAdminAction: null,
    offers: state.offers.map((o) =>
      o.offerId === offerId ? { ...o, payoutStatus: status, updatedAt: now } : o,
    ),
  };
}

export function adminResetOffer(
  state: AppState,
  offerId: string,
  now: string = currentTimeLabel(),
): AppState {
  return {
    ...state,
    pendingAdminAction: null,
    offers: state.offers.map((o) =>
      o.offerId === offerId
        ? {
            ...o,
            cryptoTransferStatus: 'pending',
            giftTransferStatus: 'pending',
            payoutStatus: 'pending',
            sellerPayoutDetails: '',
            escrowKey: null,
            keyCopied: false,
            updatedAt: now,
          }
        : o,
    ),
  };
}

export function adminDeleteOffer(state: AppState, offerId: string): AppState {
  const remaining = state.offers.filter((o) => o.offerId !== offerId);
  const deletedActive = state.activeOfferId === offerId;
  return {
    ...state,
    offers: remaining,
    notifications: state.notifications.filter((n) => n.offerId !== offerId),
    activeOfferId: deletedActive ? (remaining[0]?.offerId ?? null) : state.activeOfferId,
    screen: deletedActive && state.screen === 'offer' ? 'home' : state.screen,
  };
}

export function filterOffers(offers: EscrowOffer[], filter: OfferFilter): EscrowOffer[] {
  if (filter === 'all') return offers;
  if (filter === 'active') return offers.filter((o) => o.payoutStatus !== 'completed');
  return offers.filter((o) => o.payoutStatus === 'completed');
}
