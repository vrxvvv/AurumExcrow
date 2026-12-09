import {
  DEFAULT_RECEIVER_USERNAME,
  type AdminNotification,
  type EscrowOffer,
  type OfferRole,
} from './escrowEngine';

const STORAGE_KEY = 'aurum_escrow_offers_v3';

export interface PersistedEscrowBundle {
  offers: EscrowOffer[];
  notifications: AdminNotification[];
}

export function loadPersistedBundle(): PersistedEscrowBundle | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedEscrowBundle>;
    if (!Array.isArray(parsed.offers) || !Array.isArray(parsed.notifications)) {
      return null;
    }
    return {
      offers: parsed.offers.map((offer) => ({
        ...offer,
        receiverUsername: offer.receiverUsername || DEFAULT_RECEIVER_USERNAME,
      })),
      notifications: parsed.notifications,
    };
  } catch {
    return null;
  }
}

export function savePersistedBundle(bundle: PersistedEscrowBundle): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(bundle));
  } catch {
    // Ignore storage quota errors in sandboxed frames
  }
}

export function getUrlOfferParams(): { offerId: string | null; role: OfferRole } {
  if (typeof window === 'undefined') return { offerId: null, role: 'seller' };
  try {
    const params = new URLSearchParams(window.location.search);
    const id = params.get('offer_id')?.trim() || null;
    const rawRole = params.get('role')?.trim().toLowerCase();
    const role: OfferRole = rawRole === 'buyer' ? 'buyer' : 'seller';
    return { offerId: id, role };
  } catch {
    return { offerId: null, role: 'seller' };
  }
}

export function setUrlOfferParams(offerId: string | null, role?: OfferRole): void {
  if (typeof window === 'undefined') return;
  try {
    const url = new URL(window.location.href);
    if (offerId) {
      url.searchParams.set('offer_id', offerId);
      if (role) {
        url.searchParams.set('role', role);
      } else {
        url.searchParams.delete('role');
      }
    } else {
      url.searchParams.delete('offer_id');
      url.searchParams.delete('role');
    }
    window.history.replaceState({}, '', url.toString());
  } catch {
    // Safe fallback if history API is restricted
  }
}

export { STORAGE_KEY };
