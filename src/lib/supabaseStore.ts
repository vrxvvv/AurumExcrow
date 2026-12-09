import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import {
  DEFAULT_ESCROW_WALLETS,
  DEFAULT_RECEIVER_USERNAME,
  normalizeReceiverUsername,
  parseTelegramGiftLink,
  type AdminNotification,
  type BuyerCurrency,
  type CryptoTransferStatus,
  type EscrowOffer,
  type GiftTransferStatus,
  type PaymentMethod,
  type PayoutStatus,
} from './escrowEngine';

export interface EscrowOfferRow {
  offer_id: string;
  gift_url: string;
  gift_display_link: string;
  gift_name: string;
  gift_serial: string;
  gift_collection: string;
  price_ton: number | string;
  buyer_currency: string;
  escrow_wallet_address: string;
  receiver_username: string;
  payment_method: string;
  crypto_transfer_status: string;
  gift_transfer_status: string;
  payout_status: string;
  seller_payout_details: string;
  escrow_key: string | null;
  key_copied: boolean;
  created_at: string;
  updated_at: string;
}

export interface AdminNotificationRow {
  id: string | number;
  offer_id: string;
  actor: string;
  title: string;
  detail: string;
  payout_details: string | null;
  escrow_key: string | null;
  is_read: boolean;
  created_at: string;
}

export interface SupabaseSnapshotResult {
  ok: boolean;
  offers: EscrowOffer[];
  notifications: AdminNotification[];
  error?: string;
}

export interface SupabaseMutationResult {
  ok: boolean;
  error?: string;
}

export interface SupabaseDiagnostics {
  configured: boolean;
  hasUrl: boolean;
  hasKey: boolean;
  urlHost: string | null;
}

const VALID_CURRENCIES: ReadonlySet<string> = new Set(['TON', 'GRAM']);
const VALID_METHODS: ReadonlySet<string> = new Set(['crypto', 'card']);
const VALID_CRYPTO_STATUSES: ReadonlySet<string> = new Set([
  'pending',
  'buyer_marked_paid',
  'verifying',
  'confirmed',
]);
const VALID_GIFT_STATUSES: ReadonlySet<string> = new Set([
  'pending',
  'awaiting_gift',
  'seller_marked_sent',
  'verifying',
  'confirmed',
]);
const VALID_PAYOUT_STATUSES: ReadonlySet<string> = new Set([
  'pending',
  'sending',
  'completed',
]);

function isPlaceholder(value: string): boolean {
  const upper = value.toUpperCase();
  return !value || upper.includes('YOUR_') || upper.includes('MY_');
}

/**
 * IMPORTANT: Vite replaces static `import.meta.env.VITE_*` member expressions at build time.
 * Never access `import.meta.env[dynamicKey]`, otherwise production builds (e.g. Vercel) receive empty strings.
 */
function getStaticSupabaseUrl(): string {
  try {
    return String(import.meta.env.VITE_SUPABASE_URL ?? '').trim();
  } catch {
    return '';
  }
}

function getStaticSupabaseKey(): string {
  try {
    const publishable = String(import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? '').trim();
    if (!isPlaceholder(publishable)) return publishable;
    const anon = String(import.meta.env.VITE_SUPABASE_ANON_KEY ?? '').trim();
    return anon;
  } catch {
    return '';
  }
}

export function getSupabaseDiagnostics(): SupabaseDiagnostics {
  const url = getStaticSupabaseUrl();
  const key = getStaticSupabaseKey();
  const hasKey = !isPlaceholder(key);

  let hasUrl = false;
  let urlHost: string | null = null;
  if (!isPlaceholder(url)) {
    try {
      const parsed = new URL(url);
      if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
        hasUrl = true;
        urlHost = parsed.host;
      }
    } catch {
      hasUrl = false;
    }
  }

  return {
    configured: hasUrl && hasKey,
    hasUrl,
    hasKey,
    urlHost,
  };
}

export function isSupabaseConfigured(): boolean {
  return getSupabaseDiagnostics().configured;
}

let cachedClient: SupabaseClient | null = null;

function getSupabaseClient(): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null;
  if (!cachedClient) {
    cachedClient = createClient(getStaticSupabaseUrl(), getStaticSupabaseKey(), {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
  }
  return cachedClient;
}

function formatIsoTime(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  const hh = String(parsed.getHours()).padStart(2, '0');
  const mm = String(parsed.getMinutes()).padStart(2, '0');
  const ss = String(parsed.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

/** Validates and maps a database row into a safe EscrowOffer model */
export function mapOfferRowToModel(row: EscrowOfferRow): EscrowOffer {
  const parsedGift = parseTelegramGiftLink(row.gift_url);
  const safeGift =
    parsedGift.valid && parsedGift.gift
      ? {
          ...parsedGift.gift,
          name: row.gift_name || parsedGift.gift.name,
          serial: row.gift_serial || parsedGift.gift.serial,
          collection: row.gift_collection || parsedGift.gift.collection,
        }
      : parseTelegramGiftLink(`https://t.me/nft/TelegramGift-${row.offer_id}`).gift!;

  const buyerCurrency: BuyerCurrency = VALID_CURRENCIES.has(row.buyer_currency)
    ? (row.buyer_currency as BuyerCurrency)
    : 'TON';
  const paymentMethod: PaymentMethod = VALID_METHODS.has(row.payment_method)
    ? (row.payment_method as PaymentMethod)
    : 'crypto';
  const cryptoTransferStatus: CryptoTransferStatus = VALID_CRYPTO_STATUSES.has(
    row.crypto_transfer_status,
  )
    ? (row.crypto_transfer_status as CryptoTransferStatus)
    : 'pending';
  const giftTransferStatus: GiftTransferStatus = VALID_GIFT_STATUSES.has(
    row.gift_transfer_status,
  )
    ? (row.gift_transfer_status as GiftTransferStatus)
    : 'pending';
  const payoutStatus: PayoutStatus = VALID_PAYOUT_STATUSES.has(row.payout_status)
    ? (row.payout_status as PayoutStatus)
    : 'pending';

  const normalizedReceiver = normalizeReceiverUsername(row.receiver_username);
  const price = Number(row.price_ton);

  return {
    offerId: String(row.offer_id),
    gift: safeGift,
    priceTon: Number.isFinite(price) && price > 0 ? price : 1000,
    buyerCurrency,
    escrowWalletAddress: row.escrow_wallet_address || DEFAULT_ESCROW_WALLETS[buyerCurrency],
    receiverUsername: normalizedReceiver.valid
      ? normalizedReceiver.username
      : DEFAULT_RECEIVER_USERNAME,
    paymentMethod,
    cryptoTransferStatus,
    giftTransferStatus,
    payoutStatus,
    sellerPayoutDetails: row.seller_payout_details ?? '',
    escrowKey: row.escrow_key ?? null,
    createdAt: formatIsoTime(row.created_at),
    updatedAt: formatIsoTime(row.updated_at),
    keyCopied: Boolean(row.key_copied),
  };
}

export function mapNotificationRowToModel(row: AdminNotificationRow): AdminNotification {
  return {
    id: String(row.id),
    offerId: String(row.offer_id),
    actor: row.actor === 'buyer' ? 'buyer' : 'seller',
    title: row.title,
    detail: row.detail,
    payoutDetails: row.payout_details ?? undefined,
    escrowKey: row.escrow_key ?? null,
    timestamp: formatIsoTime(row.created_at),
    read: Boolean(row.is_read),
  };
}

function formatSupabaseError(err: { message?: string; code?: string } | null): string {
  if (!err) return 'Неизвестная ошибка Supabase';
  const code = err.code ? `[${err.code}] ` : '';
  return `${code}${err.message ?? 'Ошибка запроса к базе данных'}`;
}

export async function fetchEscrowSnapshot(): Promise<SupabaseSnapshotResult> {
  const client = getSupabaseClient();
  if (!client) {
    return {
      ok: false,
      offers: [],
      notifications: [],
      error: 'Переменные VITE_SUPABASE_URL / VITE_SUPABASE_PUBLISHABLE_KEY не заданы в сборке.',
    };
  }

  try {
    const [offersRes, notifsRes] = await Promise.all([
      client
        .from('escrow_offers')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(100),
      client
        .from('admin_notifications')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(30),
    ]);

    if (offersRes.error) {
      return {
        ok: false,
        offers: [],
        notifications: [],
        error: `escrow_offers: ${formatSupabaseError(offersRes.error)}`,
      };
    }

    const offers = ((offersRes.data ?? []) as EscrowOfferRow[]).map(mapOfferRowToModel);
    const notifications = notifsRes.error
      ? []
      : ((notifsRes.data ?? []) as AdminNotificationRow[]).map(mapNotificationRowToModel);

    return {
      ok: true,
      offers,
      notifications,
      error: notifsRes.error
        ? `admin_notifications: ${formatSupabaseError(notifsRes.error)}`
        : undefined,
    };
  } catch (err) {
    return {
      ok: false,
      offers: [],
      notifications: [],
      error: err instanceof Error ? err.message : 'Сетевая ошибка при подключении к Supabase',
    };
  }
}

export async function upsertEscrowOffer(offer: EscrowOffer): Promise<SupabaseMutationResult> {
  const client = getSupabaseClient();
  if (!client) return { ok: false };

  try {
    const { error } = await client.from('escrow_offers').upsert(
      {
        offer_id: offer.offerId,
        gift_url: offer.gift.url,
        gift_display_link: offer.gift.displayLink,
        gift_name: offer.gift.name,
        gift_serial: offer.gift.serial,
        gift_collection: offer.gift.collection,
        price_ton: offer.priceTon,
        buyer_currency: offer.buyerCurrency,
        escrow_wallet_address: offer.escrowWalletAddress,
        receiver_username: offer.receiverUsername,
        payment_method: offer.paymentMethod,
        crypto_transfer_status: offer.cryptoTransferStatus,
        gift_transfer_status: offer.giftTransferStatus,
        payout_status: offer.payoutStatus,
        seller_payout_details: offer.sellerPayoutDetails,
        escrow_key: offer.escrowKey,
        key_copied: offer.keyCopied,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'offer_id' },
    );

    if (error) {
      return { ok: false, error: formatSupabaseError(error) };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Ошибка сохранения сделки в Supabase',
    };
  }
}

export async function deleteEscrowOfferRemote(
  offerId: string,
): Promise<SupabaseMutationResult> {
  const client = getSupabaseClient();
  if (!client) return { ok: false };

  try {
    const { error } = await client.from('escrow_offers').delete().eq('offer_id', offerId);
    if (error) {
      return { ok: false, error: formatSupabaseError(error) };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Ошибка удаления сделки из Supabase',
    };
  }
}

/**
 * Omits `id` on insert so PostgreSQL auto-generates it — compatible with BOTH
 * `BIGSERIAL PRIMARY KEY` and `TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text`.
 */
export async function insertAdminNotificationRemote(
  notification: AdminNotification,
): Promise<SupabaseMutationResult> {
  const client = getSupabaseClient();
  if (!client) return { ok: false };

  try {
    const { error } = await client.from('admin_notifications').insert({
      offer_id: notification.offerId,
      actor: notification.actor,
      title: notification.title,
      detail: notification.detail,
      payout_details: notification.payoutDetails ?? null,
      escrow_key: notification.escrowKey ?? null,
      is_read: notification.read,
    });

    if (error) {
      return { ok: false, error: formatSupabaseError(error) };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Ошибка записи уведомления в Supabase',
    };
  }
}

export async function markAllNotificationsReadRemote(): Promise<SupabaseMutationResult> {
  const client = getSupabaseClient();
  if (!client) return { ok: false };

  try {
    const { error } = await client
      .from('admin_notifications')
      .update({ is_read: true })
      .eq('is_read', false);

    if (error) {
      return { ok: false, error: formatSupabaseError(error) };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Ошибка обновления уведомлений в Supabase',
    };
  }
}

export function subscribeEscrowRealtime(onRefresh: () => void): () => void {
  const client = getSupabaseClient();
  if (!client) return () => {};

  const channel = client
    .channel('aurum_escrow_live')
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'escrow_offers' },
      () => onRefresh(),
    )
    .on(
      'postgres_changes',
      { event: '*', schema: 'public', table: 'admin_notifications' },
      () => onRefresh(),
    )
    .subscribe();

  return () => {
    void client.removeChannel(channel);
  };
}
