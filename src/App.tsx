import {
  AlertTriangle,
  Ban,
  Briefcase,
  Home,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AdminOverlay } from './components/AdminOverlay';
import { BuyerOfferView } from './components/BuyerOfferView';
import { DealsListView } from './components/DealsListView';
import { HomeView } from './components/HomeView';
import { SellerOfferView } from './components/SellerOfferView';
import {
  adminDeleteOffer,
  adminResetOffer,
  adminSetCryptoStatus,
  adminSetGiftStatus,
  adminSetPayoutStatus,
  beginAdminConfirmCrypto,
  beginAdminConfirmGift,
  beginAdminSendFunds,
  buyerMarkCryptoPaid,
  createAdminOffer,
  createInitialState,
  finishAdminConfirmCrypto,
  finishAdminConfirmGift,
  finishAdminSendFunds,
  getActiveOffer,
  markAllNotificationsRead,
  markOfferKeyCopied,
  openOfferWithRole,
  sellerConfirmOffer,
  sellerMarkGiftSent,
  type AppState,
  type BuyerCurrency,
  type CryptoTransferStatus,
  type EscrowOffer,
  type GiftTransferStatus,
  type OfferRole,
  type ParsedTelegramGift,
  type PaymentMethod,
  type PayoutStatus,
  type ScreenId,
} from './lib/escrowEngine';
import {
  getUrlOfferParams,
  loadPersistedBundle,
  savePersistedBundle,
  setUrlOfferParams,
  STORAGE_KEY,
} from './lib/offerStorage';
import {
  deleteEscrowOfferRemote,
  fetchEscrowSnapshot,
  getSupabaseDiagnostics,
  insertAdminNotificationRemote,
  isSupabaseConfigured,
  markAllNotificationsReadRemote,
  subscribeEscrowRealtime,
  upsertEscrowOffer,
  type SupabaseDiagnostics,
} from './lib/supabaseStore';
import {
  copyTextToClipboard,
  initTelegramWebApp,
  triggerHaptic,
  type TelegramUserInfo,
} from './lib/telegramSdk';

export interface RemoteDbStatus {
  diagnostics: SupabaseDiagnostics;
  loading: boolean;
  connected: boolean;
  error: string | null;
}

function buildBootState(): AppState {
  const { offerId, role } = getUrlOfferParams();

  // When Supabase is configured (e.g. on Vercel), never seed hardcoded test offers (#123/#742).
  if (isSupabaseConfigured()) {
    return {
      screen: offerId ? 'offer' : 'home',
      activeRole: role,
      offers: [],
      activeOfferId: offerId,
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

  const base = createInitialState(offerId, role);
  const persisted = loadPersistedBundle();
  if (!persisted) return base;

  const mergedOffers = persisted.offers.length > 0 ? persisted.offers : base.offers;
  const hydrated: AppState = {
    ...base,
    offers: mergedOffers,
    notifications: persisted.notifications,
  };

  if (offerId) {
    return openOfferWithRole(hydrated, offerId, role);
  }
  return hydrated;
}

export default function App() {
  const supabaseEnabled = isSupabaseConfigured();
  const [state, setState] = useState<AppState>(() => buildBootState());
  const [dbStatus, setDbStatus] = useState<RemoteDbStatus>(() => ({
    diagnostics: getSupabaseDiagnostics(),
    loading: supabaseEnabled,
    connected: false,
    error: null,
  }));
  const [tgUser, setTgUser] = useState<TelegramUserInfo>(() => ({
    id: 8492014,
    firstName: 'Alexey',
    username: '@ton_user',
    isTelegramEnvironment: false,
  }));
  const [retryingNet, setRetryingNet] = useState(false);

  const toastTimerRef = useRef<number | null>(null);
  const actionTimerRef = useRef<number | null>(null);

  const showToast = useCallback(
    (message: string, tone: 'gold' | 'lime' | 'danger' = 'gold') => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
      const id = Date.now();
      setState((prev) => ({ ...prev, toast: { id, message, tone } }));
      toastTimerRef.current = window.setTimeout(() => {
        setState((prev) => (prev.toast?.id === id ? { ...prev, toast: null } : prev));
      }, 3200);
    },
    [],
  );

  // Initialize Telegram WebApp SDK
  useEffect(() => {
    setTgUser(initTelegramWebApp());
  }, []);

  // Local persistence ONLY when running in local preview mode without Supabase
  useEffect(() => {
    if (supabaseEnabled) return;
    savePersistedBundle({
      offers: state.offers,
      notifications: state.notifications,
    });
  }, [supabaseEnabled, state.offers, state.notifications]);

  // Cross-tab localStorage sync in local preview mode
  useEffect(() => {
    if (supabaseEnabled) return;
    const onStorage = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY) return;
      const persisted = loadPersistedBundle();
      if (!persisted) return;
      setState((prev) => ({
        ...prev,
        offers: persisted.offers,
        notifications: persisted.notifications,
      }));
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [supabaseEnabled]);

  const refreshFromRemote = useCallback(async () => {
    if (!supabaseEnabled) return;
    const result = await fetchEscrowSnapshot();
    if (!result.ok) {
      setDbStatus((prev) => ({
        ...prev,
        loading: false,
        connected: false,
        error: result.error ?? 'Ошибка подключения к Supabase',
      }));
      return;
    }

    setDbStatus((prev) => ({
      ...prev,
      loading: false,
      connected: true,
      error: result.error ?? null,
    }));

    setState((prev) => {
      const nextOffers = result.offers;
      const hasActive =
        prev.activeOfferId &&
        nextOffers.some((o) => o.offerId === prev.activeOfferId);
      return {
        ...prev,
        offers: nextOffers,
        notifications: result.notifications,
        activeOfferId: hasActive
          ? prev.activeOfferId
          : prev.screen === 'offer'
            ? prev.activeOfferId
            : (nextOffers[0]?.offerId ?? null),
      };
    });
  }, [supabaseEnabled]);

  // Supabase initial hydration & cross-device Realtime sync
  useEffect(() => {
    if (!supabaseEnabled) return;
    void refreshFromRemote();
    const unsubscribe = subscribeEscrowRealtime(() => {
      void refreshFromRemote();
    });
    return () => {
      unsubscribe();
    };
  }, [supabaseEnabled, refreshFromRemote]);

  const syncOfferToRemote = useCallback(
    (offer: EscrowOffer) => {
      if (!supabaseEnabled) return;
      void upsertEscrowOffer(offer).then((res) => {
        if (!res.ok && res.error) {
          setDbStatus((prev) => ({ ...prev, error: res.error ?? null }));
          showToast(`Ошибка БД: ${res.error}`, 'danger');
        }
      });
    },
    [supabaseEnabled, showToast],
  );

  const syncNotificationToRemote = useCallback(
    (notification: AppState['notifications'][number] | undefined) => {
      if (!supabaseEnabled || !notification) return;
      void insertAdminNotificationRemote(notification).then((res) => {
        if (!res.ok && res.error) {
          setDbStatus((prev) => ({ ...prev, error: res.error ?? null }));
        }
      });
    },
    [supabaseEnabled],
  );

  // Global keyboard shortcut Ctrl+Alt+Shift+E (or Cmd+Alt+Shift+E) for Hidden Admin Panel
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const isCtrlOrMeta = event.ctrlKey || event.metaKey;
      if (isCtrlOrMeta && event.altKey && event.shiftKey && event.code === 'KeyE') {
        event.preventDefault();
        triggerHaptic('medium');
        setState((prev) => ({ ...prev, adminOpen: !prev.adminOpen }));
      } else if (event.key === 'Escape') {
        setState((prev) => (prev.adminOpen ? { ...prev, adminOpen: false } : prev));
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
      if (actionTimerRef.current) window.clearTimeout(actionTimerRef.current);
    };
  }, []);

  const handleNavigate = (screen: ScreenId) => {
    triggerHaptic('light');
    if (screen !== 'offer') {
      setUrlOfferParams(null);
    }
    setState((prev) => ({ ...prev, screen }));
  };

  const handleOpenOffer = (offerId: string, role: OfferRole) => {
    triggerHaptic('light');
    setUrlOfferParams(offerId, role);
    if (supabaseEnabled) {
      setState((prev) => ({
        ...prev,
        screen: 'offer',
        activeRole: role,
        activeOfferId: offerId,
        adminOpen: false,
      }));
      return;
    }
    setState((prev) => ({
      ...openOfferWithRole(prev, offerId, role),
      adminOpen: false,
    }));
  };

  const handleAdminCreateOffer = (input: {
    gift: ParsedTelegramGift;
    priceTon: number;
    buyerCurrency: BuyerCurrency;
    escrowWalletAddress: string;
    receiverUsername: string;
    paymentMethod: PaymentMethod;
  }): EscrowOffer => {
    const result = createAdminOffer(state, input);
    setState(result.state);
    syncOfferToRemote(result.offer);
    triggerHaptic('success');
    showToast(`Оффер #${result.offer.offerId} создан`, 'gold');
    return result.offer;
  };

  const handleBuyerMarkCryptoPaid = (offerId: string) => {
    triggerHaptic('success');
    const next = buyerMarkCryptoPaid(state, offerId);
    setState(next);
    const updated = next.offers.find((o) => o.offerId === offerId);
    if (updated) syncOfferToRemote(updated);
    if (next.notifications[0] && next.notifications[0] !== state.notifications[0]) {
      syncNotificationToRemote(next.notifications[0]);
    }
    showToast('Уведомление о переводе отправлено в систему Escrow.', 'gold');
  };

  const handleSellerConfirmOffer = (offerId: string, payoutDetails: string) => {
    triggerHaptic('success');
    const target = state.offers.find((o) => o.offerId === offerId);
    const confirmed = sellerConfirmOffer(state, offerId, payoutDetails);
    setState(confirmed.state);
    const updated = confirmed.state.offers.find((o) => o.offerId === offerId);
    if (updated) syncOfferToRemote(updated);
    if (
      confirmed.state.notifications[0] &&
      confirmed.state.notifications[0] !== state.notifications[0]
    ) {
      syncNotificationToRemote(confirmed.state.notifications[0]);
    }
    showToast(
      `Сделка подтверждена. Отправьте подарок на ${target?.receiverUsername ?? 'аккаунт Escrow'}.`,
      'gold',
    );
  };

  const handleSellerMarkGiftSent = (offerId: string) => {
    triggerHaptic('success');
    const next = sellerMarkGiftSent(state, offerId);
    setState(next);
    const updated = next.offers.find((o) => o.offerId === offerId);
    if (updated) syncOfferToRemote(updated);
    if (next.notifications[0] && next.notifications[0] !== state.notifications[0]) {
      syncNotificationToRemote(next.notifications[0]);
    }
    showToast('Уведомление об отправке подарка передано в систему Escrow.', 'lime');
  };

  const handleCopySellerKey = async (offer: EscrowOffer) => {
    if (!offer.escrowKey) return;
    const copied = await copyTextToClipboard(offer.escrowKey);
    triggerHaptic('success');
    setState((prev) => {
      const next = markOfferKeyCopied(prev, offer.offerId);
      const updated = next.offers.find((o) => o.offerId === offer.offerId);
      if (updated) syncOfferToRemote(updated);
      return next;
    });
    showToast(
      copied
        ? `Ключ ${offer.escrowKey} скопирован в буфер обмена`
        : `Ключ подтверждения: ${offer.escrowKey}`,
      'lime',
    );
  };

  const handleMarkNotificationsRead = () => {
    setState((prev) => markAllNotificationsRead(prev));
    if (supabaseEnabled) {
      void markAllNotificationsReadRemote().then((res) => {
        if (!res.ok && res.error) {
          setDbStatus((prev) => ({ ...prev, error: res.error ?? null }));
        }
      });
    }
  };

  const handleAdminConfirmCrypto = (offerId: string) => {
    triggerHaptic('medium');
    setState((prev) => ({
      ...beginAdminConfirmCrypto(prev, offerId),
      adminOpen: false,
    }));
    showToast('Автоматическая проверка поступления криптовалюты...', 'gold');
    if (actionTimerRef.current) window.clearTimeout(actionTimerRef.current);
    actionTimerRef.current = window.setTimeout(() => {
      triggerHaptic('success');
      setState((prev) => {
        const next = finishAdminConfirmCrypto(prev, offerId);
        const updated = next.offers.find((o) => o.offerId === offerId);
        if (updated) syncOfferToRemote(updated);
        return next;
      });
      showToast('Перевод криптовалюты подтверждён системой Escrow', 'lime');
    }, 750);
  };

  const handleAdminConfirmGift = (offerId: string) => {
    triggerHaptic('medium');
    const target = state.offers.find((o) => o.offerId === offerId);
    setState((prev) => ({
      ...beginAdminConfirmGift(prev, offerId),
      adminOpen: false,
    }));
    showToast(
      `Проверка передачи подарка на ${target?.receiverUsername ?? 'Escrow'}...`,
      'gold',
    );
    if (actionTimerRef.current) window.clearTimeout(actionTimerRef.current);
    actionTimerRef.current = window.setTimeout(() => {
      triggerHaptic('success');
      setState((prev) => {
        const next = finishAdminConfirmGift(prev, offerId);
        const updated = next.offers.find((o) => o.offerId === offerId);
        if (updated) syncOfferToRemote(updated);
        return next;
      });
      showToast('Подарок подтверждён системой Escrow', 'lime');
    }, 750);
  };

  const handleAdminSendFunds = (offerId: string) => {
    triggerHaptic('medium');
    setState((prev) => ({
      ...beginAdminSendFunds(prev, offerId),
      adminOpen: false,
    }));
    showToast('Выполняется перевод выплаты продавцу...', 'gold');
    if (actionTimerRef.current) window.clearTimeout(actionTimerRef.current);
    actionTimerRef.current = window.setTimeout(() => {
      triggerHaptic('success');
      setState((prev) => {
        const next = finishAdminSendFunds(prev, offerId);
        const updated = next.offers.find((o) => o.offerId === offerId);
        if (updated) syncOfferToRemote(updated);
        return next;
      });
      showToast('Выплата успешно отправлена', 'lime');
    }, 800);
  };

  const handleAdminSetCryptoStatus = (offerId: string, status: CryptoTransferStatus) => {
    triggerHaptic('light');
    const next = adminSetCryptoStatus(state, offerId, status);
    setState(next);
    const updated = next.offers.find((o) => o.offerId === offerId);
    if (updated) syncOfferToRemote(updated);
    showToast(`Статус крипты по сделке #${offerId} обновлён`, 'gold');
  };

  const handleAdminSetGiftStatus = (offerId: string, status: GiftTransferStatus) => {
    triggerHaptic('light');
    const next = adminSetGiftStatus(state, offerId, status);
    setState(next);
    const updated = next.offers.find((o) => o.offerId === offerId);
    if (updated) syncOfferToRemote(updated);
    showToast(`Статус подарка по сделке #${offerId} обновлён`, 'gold');
  };

  const handleAdminSetPayoutStatus = (offerId: string, status: PayoutStatus) => {
    triggerHaptic('light');
    const next = adminSetPayoutStatus(state, offerId, status);
    setState(next);
    const updated = next.offers.find((o) => o.offerId === offerId);
    if (updated) syncOfferToRemote(updated);
    showToast(`Статус выплаты по сделке #${offerId} обновлён`, 'gold');
  };

  const handleAdminResetOffer = (offerId: string) => {
    triggerHaptic('medium');
    const next = adminResetOffer(state, offerId);
    setState(next);
    const updated = next.offers.find((o) => o.offerId === offerId);
    if (updated) syncOfferToRemote(updated);
    showToast(`Статусы сделки #${offerId} сброшены`, 'gold');
  };

  const handleAdminDeleteOffer = (offerId: string) => {
    triggerHaptic('error');
    const next = adminDeleteOffer(state, offerId);
    if (state.activeOfferId === offerId && state.screen === 'offer') {
      setUrlOfferParams(null);
    }
    setState(next);
    if (supabaseEnabled) {
      void deleteEscrowOfferRemote(offerId).then((res) => {
        if (!res.ok && res.error) {
          setDbStatus((prev) => ({ ...prev, error: res.error ?? null }));
          showToast(`Ошибка удаления в БД: ${res.error}`, 'danger');
        }
      });
    }
    showToast(`Сделка #${offerId} удалена`, 'danger');
  };

  const handleToggleNetworkError = (enabled: boolean) => {
    triggerHaptic(enabled ? 'error' : 'success');
    setState((prev) => ({
      ...prev,
      adminFlags: { ...prev.adminFlags, networkError: enabled },
    }));
  };

  const handleToggleBanUser = (enabled: boolean) => {
    triggerHaptic(enabled ? 'error' : 'success');
    setState((prev) => ({
      ...prev,
      adminFlags: { ...prev.adminFlags, userBanned: enabled },
    }));
  };

  const handleRetryNetwork = () => {
    setRetryingNet(true);
    window.setTimeout(() => {
      setRetryingNet(false);
      showToast('Не удалось восстановить соединение. Повторите позже.', 'danger');
    }, 650);
  };

  const activeOffer = getActiveOffer(state);

  return (
    <div className="min-h-screen flex flex-col pb-[72px] md:pb-8">
      {/* Strict Minimal Top Bar (no Connect Wallet button, no technical telemetry) */}
      <header className="sticky top-0 z-30 h-[54px] md:h-16 border-b border-white/[0.07] bg-[#09090b]/85 backdrop-blur-md">
        <div className="max-w-5xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => handleNavigate('home')}
            className="text-lg font-bold tracking-tight text-zinc-50 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d4af37] rounded"
          >
            Aurum<span className="text-[#d4af37]">Escrow</span>
          </button>

          <nav
            className="hidden md:flex items-center gap-6 text-sm font-medium"
            aria-label="Основная навигация"
          >
            <button
              type="button"
              onClick={() => handleNavigate('home')}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 ${
                state.screen === 'home'
                  ? 'text-[#d4af37] border-b border-[#d4af37]'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              Главная
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('deals')}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 ${
                state.screen === 'deals' || state.screen === 'offer'
                  ? 'text-[#d4af37] border-b border-[#d4af37]'
                  : 'text-zinc-400 hover:text-zinc-100'
              }`}
            >
              Мои сделки
            </button>
          </nav>
        </div>
      </header>

      {/* Network Error Alert */}
      {state.adminFlags.networkError && (
        <div
          role="alert"
          data-testid="network-error-banner"
          className="bg-red-950/85 border-b border-red-500/40 backdrop-blur-md animate-fade-in-up"
        >
          <div className="max-w-5xl mx-auto px-4 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-xs sm:text-sm text-red-100">
              <AlertTriangle className="w-4 h-4 text-red-400 shrink-0" aria-hidden="true" />
              <span>Ошибка сети: временно потеряна связь с сервером Escrow.</span>
            </div>
            <button
              type="button"
              onClick={handleRetryNetwork}
              disabled={retryingNet}
              className="min-h-[36px] px-3 py-1.5 rounded-lg bg-red-500/20 hover:bg-red-500/30 border border-red-400/40 text-xs font-medium text-red-100 inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              {retryingNet ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>Повторить</span>
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-9">
        {state.screen === 'home' && (
          <HomeView offers={state.offers} onOpenOffer={handleOpenOffer} />
        )}

        {state.screen === 'offer' && !activeOffer && (
          <section className="max-w-lg mx-auto glass-card rounded-3xl p-8 text-center space-y-4 animate-fade-in-up">
            {dbStatus.loading ? (
              <>
                <Loader2 className="w-7 h-7 text-[#d4af37] animate-spin mx-auto" aria-hidden="true" />
                <p className="text-sm text-zinc-300">Загрузка данных сделки...</p>
              </>
            ) : (
              <>
                <h1 className="text-lg font-bold text-zinc-50">
                  Оффер {state.activeOfferId ? `#${state.activeOfferId} ` : ''}не найден
                </h1>
                <p className="text-xs text-zinc-400">
                  Проверьте корректность ссылки или вернитесь на главную страницу.
                </p>
                <button
                  type="button"
                  onClick={() => handleNavigate('home')}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#d4af37] hover:bg-[#e2be4a] text-[#09090b] font-semibold text-sm transition-colors"
                >
                  На главную
                </button>
              </>
            )}
          </section>
        )}

        {state.screen === 'offer' && activeOffer && state.activeRole === 'buyer' && (
          <BuyerOfferView
            key={`buyer-${activeOffer.offerId}`}
            offer={activeOffer}
            onBackHome={() => handleNavigate('home')}
            onMarkCryptoPaid={handleBuyerMarkCryptoPaid}
          />
        )}

        {state.screen === 'offer' && activeOffer && state.activeRole === 'seller' && (
          <SellerOfferView
            key={`seller-${activeOffer.offerId}`}
            offer={activeOffer}
            onBackHome={() => handleNavigate('home')}
            onConfirmOffer={handleSellerConfirmOffer}
            onMarkGiftSent={handleSellerMarkGiftSent}
            onCopyKey={handleCopySellerKey}
          />
        )}

        {state.screen === 'deals' && (
          <DealsListView offers={state.offers} onOpenOffer={handleOpenOffer} />
        )}
      </main>

      {/* Mobile Bottom Navigation */}
      <nav
        className="md:hidden fixed bottom-0 left-0 right-0 z-30 h-[58px] bg-[#09090b]/92 backdrop-blur-md border-t border-white/[0.08]"
        aria-label="Мобильная навигация"
      >
        <div className="grid grid-cols-2 h-full">
          <button
            type="button"
            onClick={() => handleNavigate('home')}
            className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${
              state.screen === 'home' ? 'text-[#d4af37]' : 'text-zinc-400'
            }`}
          >
            <Home className="w-5 h-5" aria-hidden="true" />
            <span>Главная</span>
          </button>
          <button
            type="button"
            onClick={() => handleNavigate('deals')}
            className={`flex flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors ${
              state.screen === 'deals' || state.screen === 'offer'
                ? 'text-[#d4af37]'
                : 'text-zinc-400'
            }`}
          >
            <Briefcase className="w-5 h-5" aria-hidden="true" />
            <span>Мои сделки</span>
          </button>
        </div>
      </nav>

      {/* Toast Notification */}
      {state.toast && (
        <div
          role="status"
          aria-live="polite"
          data-testid="toast-notice"
          className={`fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-40 px-4 py-3 rounded-xl glass-card shadow-2xl text-xs sm:text-sm font-medium whitespace-nowrap max-w-[92vw] truncate animate-fade-in-up ${
            state.toast.tone === 'lime'
              ? 'border-[#a3e635]/45 text-[#ecfccb]'
              : state.toast.tone === 'danger'
                ? 'border-red-500/45 text-red-200'
                : 'border-[#d4af37]/45 text-[#f8e6a0]'
          }`}
        >
          {state.toast.message}
        </div>
      )}

      {/* Banned User Lockout Overlay */}
      {state.adminFlags.userBanned && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="ban-overlay-title"
          data-testid="ban-overlay"
          className="fixed inset-0 z-40 glass-overlay flex items-center justify-center p-4"
        >
          <div className="w-full max-w-md glass-card rounded-3xl border-red-500/40 p-7 text-center space-y-4 animate-modal-in">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-red-500/15 border border-red-500/35 flex items-center justify-center">
              <Ban className="w-7 h-7 text-red-400" aria-hidden="true" />
            </div>
            <h2 id="ban-overlay-title" className="text-xl font-bold text-zinc-50 tracking-tight">
              Аккаунт заблокирован
            </h2>
            <p className="text-sm text-zinc-300 leading-relaxed">
              Доступ пользователя <span className="font-mono text-zinc-100">{tgUser.username}</span>{' '}
              приостановлен службой безопасности Escrow.
            </p>
          </div>
        </div>
      )}

      {/* Hidden Admin Overlay (Ctrl+Alt+Shift+E) */}
      {state.adminOpen && (
        <AdminOverlay
          state={state}
          dbStatus={dbStatus}
          onRefreshDb={() => void refreshFromRemote()}
          onClose={() => setState((prev) => ({ ...prev, adminOpen: false }))}
          onCreateOffer={handleAdminCreateOffer}
          onOpenOfferWithRole={handleOpenOffer}
          onMarkNotificationsRead={handleMarkNotificationsRead}
          onConfirmCrypto={handleAdminConfirmCrypto}
          onConfirmGift={handleAdminConfirmGift}
          onSendFunds={handleAdminSendFunds}
          onSetCryptoStatus={handleAdminSetCryptoStatus}
          onSetGiftStatus={handleAdminSetGiftStatus}
          onSetPayoutStatus={handleAdminSetPayoutStatus}
          onResetOffer={handleAdminResetOffer}
          onDeleteOffer={handleAdminDeleteOffer}
          onToggleNetworkError={handleToggleNetworkError}
          onToggleBanUser={handleToggleBanUser}
        />
      )}
    </div>
  );
}
