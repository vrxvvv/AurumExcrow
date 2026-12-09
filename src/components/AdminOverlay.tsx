import {
  AlertTriangle,
  AtSign,
  Ban,
  Bell,
  Check,
  CheckCircle2,
  Clock,
  Coins,
  Copy,
  CreditCard,
  Database,
  ExternalLink,
  Gift,
  Link2,
  Loader2,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldAlert,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import {
  buildOfferShareUrl,
  calculateRubAmount,
  DEFAULT_ESCROW_WALLETS,
  DEFAULT_RECEIVER_USERNAME,
  formatBuyerCryptoAmount,
  formatRubAmount,
  formatTonAmount,
  getActiveOffer,
  getCryptoStatusLabel,
  getGiftStatusLabel,
  getPaymentMethodLabel,
  getPayoutStatusLabel,
  parseTelegramGiftLink,
  validateAdminOfferInput,
  type AppState,
  type BuyerCurrency,
  type CryptoTransferStatus,
  type EscrowOffer,
  type GiftTransferStatus,
  type OfferRole,
  type ParsedTelegramGift,
  type PaymentMethod,
  type PayoutStatus,
} from '../lib/escrowEngine';
import { copyTextToClipboard, triggerHaptic } from '../lib/telegramSdk';
import type { RemoteDbStatus } from '../App';
import { GiftArtwork } from './GiftArtwork';

interface AdminOverlayProps {
  state: AppState;
  dbStatus: RemoteDbStatus;
  onRefreshDb: () => void;
  onClose: () => void;
  onCreateOffer: (input: {
    gift: ParsedTelegramGift;
    priceTon: number;
    buyerCurrency: BuyerCurrency;
    escrowWalletAddress: string;
    receiverUsername: string;
    paymentMethod: PaymentMethod;
  }) => EscrowOffer;
  onOpenOfferWithRole: (offerId: string, role: OfferRole) => void;
  onMarkNotificationsRead: () => void;
  onConfirmCrypto: (offerId: string) => void;
  onConfirmGift: (offerId: string) => void;
  onSendFunds: (offerId: string) => void;
  onSetCryptoStatus: (offerId: string, status: CryptoTransferStatus) => void;
  onSetGiftStatus: (offerId: string, status: GiftTransferStatus) => void;
  onSetPayoutStatus: (offerId: string, status: PayoutStatus) => void;
  onResetOffer: (offerId: string) => void;
  onDeleteOffer: (offerId: string) => void;
  onToggleNetworkError: (enabled: boolean) => void;
  onToggleBanUser: (enabled: boolean) => void;
}

export function AdminOverlay({
  state,
  dbStatus,
  onRefreshDb,
  onClose,
  onCreateOffer,
  onOpenOfferWithRole,
  onMarkNotificationsRead,
  onConfirmCrypto,
  onConfirmGift,
  onSendFunds,
  onSetCryptoStatus,
  onSetGiftStatus,
  onSetPayoutStatus,
  onResetOffer,
  onDeleteOffer,
  onToggleNetworkError,
  onToggleBanUser,
}: AdminOverlayProps) {
  const unreadCount = state.notifications.filter((n) => !n.read).length;
  const [activeTab, setActiveTab] = useState<'create' | 'manage'>(
    unreadCount > 0 ? 'manage' : 'create',
  );

  const [giftLinkRaw, setGiftLinkRaw] = useState<string>('https://t.me/nft/PlushPepe-1234');
  const [priceTonRaw, setPriceTonRaw] = useState<string>('1000');
  const [buyerCurrency, setBuyerCurrency] = useState<BuyerCurrency>('TON');
  const [escrowWalletRaw, setEscrowWalletRaw] = useState<string>(DEFAULT_ESCROW_WALLETS.TON);
  const [receiverUsernameRaw, setReceiverUsernameRaw] = useState<string>(DEFAULT_RECEIVER_USERNAME);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('crypto');
  const [formError, setFormError] = useState<string | null>(null);
  const [generatedOffer, setGeneratedOffer] = useState<EscrowOffer | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const activeOffer = getActiveOffer(state);
  const [selectedManageId, setSelectedManageId] = useState<string>(
    activeOffer?.offerId ?? state.offers[0]?.offerId ?? '',
  );

  const managedOffer =
    state.offers.find((o) => o.offerId === selectedManageId) ?? activeOffer ?? state.offers[0] ?? null;

  const liveGiftPreview = parseTelegramGiftLink(giftLinkRaw);
  const parsedPrice = Number(priceTonRaw.replace(',', '.').replace(/\s+/g, ''));
  const previewTon = Number.isFinite(parsedPrice) && parsedPrice > 0 ? parsedPrice : 0;

  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const buyerShareLink = generatedOffer
    ? buildOfferShareUrl(generatedOffer.offerId, 'buyer', origin)
    : '';
  const sellerShareLink = generatedOffer
    ? buildOfferShareUrl(generatedOffer.offerId, 'seller', origin)
    : '';

  const managedBuyerLink = managedOffer
    ? buildOfferShareUrl(managedOffer.offerId, 'buyer', origin)
    : '';
  const managedSellerLink = managedOffer
    ? buildOfferShareUrl(managedOffer.offerId, 'seller', origin)
    : '';

  const handleCurrencyChange = (currency: BuyerCurrency) => {
    setBuyerCurrency(currency);
    if (
      escrowWalletRaw.trim() === '' ||
      escrowWalletRaw === DEFAULT_ESCROW_WALLETS.TON ||
      escrowWalletRaw === DEFAULT_ESCROW_WALLETS.GRAM
    ) {
      setEscrowWalletRaw(DEFAULT_ESCROW_WALLETS[currency]);
    }
  };

  const handleCreateSubmit = (e: FormEvent) => {
    e.preventDefault();
    const validation = validateAdminOfferInput({
      giftLinkRaw,
      priceTonRaw,
      escrowWalletRaw,
      receiverUsernameRaw,
    });
    if (!validation.valid || !validation.gift) {
      setFormError(validation.error ?? 'Проверьте параметры оффера.');
      return;
    }
    setFormError(null);
    const created = onCreateOffer({
      gift: validation.gift,
      priceTon: validation.priceTon,
      buyerCurrency,
      escrowWalletAddress: validation.escrowWallet,
      receiverUsername: validation.receiverUsername,
      paymentMethod,
    });
    setGeneratedOffer(created);
    setSelectedManageId(created.offerId);
    setCopiedKey(null);
  };

  const handleCopyText = async (tag: string, text: string) => {
    if (!text) return;
    const ok = await copyTextToClipboard(text);
    if (ok) {
      triggerHaptic('success');
      setCopiedKey(tag);
      window.setTimeout(() => setCopiedKey(null), 1800);
    }
  };

  const handleSwitchToManage = () => {
    setActiveTab('manage');
    setConfirmDeleteId(null);
    if (unreadCount > 0) {
      onMarkNotificationsRead();
    }
  };

  const handleSelectDeal = (offerId: string) => {
    setSelectedManageId(offerId);
    setConfirmDeleteId(null);
  };

  const handleDeleteClick = (offerId: string) => {
    if (confirmDeleteId !== offerId) {
      setConfirmDeleteId(offerId);
      return;
    }
    onDeleteOffer(offerId);
    setConfirmDeleteId(null);
    if (generatedOffer?.offerId === offerId) {
      setGeneratedOffer(null);
    }
  };

  const cryptoConfirmed = managedOffer?.cryptoTransferStatus === 'confirmed';
  const giftConfirmed = managedOffer?.giftTransferStatus === 'confirmed';
  const payoutCompleted = managedOffer?.payoutStatus === 'completed';

  return (
    <div
      className="fixed inset-0 z-50 glass-overlay flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="admin-panel-title"
      data-testid="admin-overlay"
    >
      <div className="w-full max-w-xl glass-card rounded-3xl border-[#d4af37]/35 p-5 sm:p-6 space-y-5 animate-modal-in shadow-2xl my-auto max-h-[90vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-white/[0.08]">
          <div>
            <div className="flex items-center gap-2 text-[#d4af37]">
              <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="text-xs font-mono font-medium">Управление Escrow</span>
            </div>
            <h2
              id="admin-panel-title"
              className="mt-1 text-lg font-bold text-zinc-50 tracking-tight"
            >
              Скрытая Админ-панель
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть админ-панель"
            className="min-h-[44px] min-w-[44px] -mr-2 -mt-2 rounded-xl flex items-center justify-center text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d4af37]"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {/* Admin-Only Database Connection Diagnostics */}
        <div
          data-testid="admin-db-status"
          className={`rounded-xl px-3.5 py-2.5 border text-xs flex flex-wrap items-center justify-between gap-2 ${
            dbStatus.error
              ? 'bg-red-950/50 border-red-500/40 text-red-200'
              : dbStatus.connected
                ? 'bg-[#a3e635]/[0.07] border-[#a3e635]/30 text-[#d9f99d]'
                : 'bg-white/[0.03] border-white/[0.08] text-zinc-300'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            <Database className="w-3.5 h-3.5 shrink-0 text-[#d4af37]" aria-hidden="true" />
            <span className="truncate">
              {dbStatus.error
                ? `Ошибка Supabase: ${dbStatus.error}`
                : dbStatus.connected
                  ? `Supabase подключён (${dbStatus.diagnostics.urlHost})`
                  : dbStatus.diagnostics.configured
                    ? 'Подключение к Supabase...'
                    : 'Локальный режим (VITE_SUPABASE_URL / KEY не заданы)'}
            </span>
          </div>
          {dbStatus.diagnostics.configured && (
            <button
              type="button"
              onClick={onRefreshDb}
              className="px-2.5 py-1 rounded-lg bg-white/[0.07] hover:bg-white/[0.14] text-[11px] font-medium text-zinc-100 inline-flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <RefreshCw className="w-3 h-3" aria-hidden="true" />
              <span>Обновить</span>
            </button>
          )}
        </div>

        {/* Admin Tabs */}
        <div
          className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-white/[0.04] border border-white/[0.08]"
          role="tablist"
          aria-label="Разделы админ-панели"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'create'}
            onClick={() => setActiveTab('create')}
            className={`min-h-[40px] px-3 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
              activeTab === 'create'
                ? 'bg-[#d4af37] text-[#09090b]'
                : 'text-zinc-300 hover:text-zinc-100'
            }`}
          >
            Создать оффер
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'manage'}
            onClick={handleSwitchToManage}
            data-testid="admin-tab-manage"
            className={`min-h-[40px] px-3 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap inline-flex items-center justify-center gap-1.5 ${
              activeTab === 'manage'
                ? 'bg-[#d4af37] text-[#09090b]'
                : 'text-zinc-300 hover:text-zinc-100'
            }`}
          >
            <Bell className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              Сделки ({state.offers.length})
              {unreadCount > 0 ? ` · +${unreadCount}` : ''}
            </span>
          </button>
        </div>

        {/* TAB 1: Create Offer Form with TG Gift Link + Buyer Wallet Currency */}
        {activeTab === 'create' && (
          <form onSubmit={handleCreateSubmit} className="space-y-4" noValidate>
            {/* Telegram Gift Link Input */}
            <div>
              <label htmlFor="admin-gift-link" className="block text-xs font-semibold text-zinc-200 mb-1.5">
                Ссылка на подарок в Telegram
              </label>
              <div className="relative">
                <Link2
                  className="pointer-events-none w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  id="admin-gift-link"
                  type="text"
                  value={giftLinkRaw}
                  onChange={(e) => {
                    setGiftLinkRaw(e.target.value);
                    setFormError(null);
                  }}
                  placeholder="https://t.me/nft/PlushPepe-1234"
                  className="w-full min-h-[46px] rounded-xl bg-[#09090b]/85 border border-white/15 focus:border-[#d4af37] focus:outline-none pl-10 pr-4 text-sm font-mono text-zinc-100 placeholder:text-zinc-500"
                />
              </div>

              {/* Live Parsed Gift Preview */}
              {liveGiftPreview.valid && liveGiftPreview.gift && (
                <div
                  data-testid="admin-gift-preview"
                  className="mt-2.5 rounded-xl bg-[#09090b]/75 border border-[#d4af37]/30 p-3 flex items-center gap-3"
                >
                  <GiftArtwork gift={liveGiftPreview.gift} size="sm" className="w-11 h-11 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-zinc-100 truncate">
                      {liveGiftPreview.gift.name}{' '}
                      <span className="font-mono text-[#d4af37]">{liveGiftPreview.gift.serial}</span>
                    </p>
                    <p className="text-[11px] font-mono text-zinc-400 truncate">
                      {liveGiftPreview.gift.displayLink}
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* Price in TON */}
            <div>
              <div className="flex items-baseline justify-between gap-2 mb-1.5">
                <label htmlFor="admin-price-ton" className="text-xs font-semibold text-zinc-200">
                  Цена покупки (в TON)
                </label>
                <span className="text-xs font-mono text-zinc-400 tabular-nums">
                  {buyerCurrency === 'GRAM'
                    ? `${formatBuyerCryptoAmount(previewTon, 'GRAM')} · ≈ ${formatRubAmount(calculateRubAmount(previewTon))}`
                    : `≈ ${formatRubAmount(calculateRubAmount(previewTon))}`}
                </span>
              </div>
              <div className="relative">
                <input
                  id="admin-price-ton"
                  type="text"
                  inputMode="decimal"
                  value={priceTonRaw}
                  onChange={(e) => {
                    setPriceTonRaw(e.target.value);
                    setFormError(null);
                  }}
                  placeholder="1000"
                  className="w-full min-h-[46px] rounded-xl bg-[#09090b]/85 border border-white/15 focus:border-[#d4af37] focus:outline-none px-4 pr-14 text-base font-bold font-mono text-zinc-50 tabular-nums"
                />
                <span className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-xs font-mono font-semibold text-[#d4af37]">
                  TON
                </span>
              </div>
            </div>

            {/* Buyer Payment Network (TON or GRAM) & Escrow Wallet */}
            <div className="space-y-2.5">
              <p className="text-xs font-semibold text-zinc-200">
                Кошелёк Escrow для перевода от покупателя
              </p>
              <div
                className="grid grid-cols-2 gap-2.5"
                role="radiogroup"
                aria-label="Валюта перевода покупателя"
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={buyerCurrency === 'TON'}
                  onClick={() => handleCurrencyChange('TON')}
                  className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-medium flex items-center justify-center gap-2 transition-colors ${
                    buyerCurrency === 'TON'
                      ? 'bg-[#d4af37]/16 border border-[#d4af37] text-[#f8e6a0]'
                      : 'bg-white/[0.03] border border-white/[0.08] text-zinc-300 hover:bg-white/[0.07]'
                  }`}
                >
                  <Coins className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Кошелёк TON</span>
                </button>
                <button
                  type="button"
                  role="radio"
                  aria-checked={buyerCurrency === 'GRAM'}
                  onClick={() => handleCurrencyChange('GRAM')}
                  className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-medium flex items-center justify-center gap-2 transition-colors ${
                    buyerCurrency === 'GRAM'
                      ? 'bg-[#d4af37]/16 border border-[#d4af37] text-[#f8e6a0]'
                      : 'bg-white/[0.03] border border-white/[0.08] text-zinc-300 hover:bg-white/[0.07]'
                  }`}
                >
                  <Coins className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Кошелёк GRAM</span>
                </button>
              </div>

              <div>
                <label htmlFor="admin-escrow-wallet" className="sr-only">
                  Адрес кошелька Escrow ({buyerCurrency})
                </label>
                <input
                  id="admin-escrow-wallet"
                  type="text"
                  value={escrowWalletRaw}
                  onChange={(e) => {
                    setEscrowWalletRaw(e.target.value);
                    setFormError(null);
                  }}
                  placeholder={`Адрес ${buyerCurrency}-кошелька Escrow`}
                  className="w-full min-h-[44px] rounded-xl bg-[#09090b]/85 border border-white/15 focus:border-[#d4af37] focus:outline-none px-3.5 text-xs font-mono text-zinc-200 placeholder:text-zinc-500"
                />
              </div>
            </div>

            {/* Receiver Account Username for Gift Transfer */}
            <div>
              <label
                htmlFor="admin-receiver-username"
                className="block text-xs font-semibold text-zinc-200 mb-1.5"
              >
                Аккаунт приёма подарка (Telegram username)
              </label>
              <div className="relative">
                <AtSign
                  className="pointer-events-none w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2"
                  aria-hidden="true"
                />
                <input
                  id="admin-receiver-username"
                  type="text"
                  value={receiverUsernameRaw}
                  onChange={(e) => {
                    setReceiverUsernameRaw(e.target.value);
                    setFormError(null);
                  }}
                  placeholder="@escrow_vault"
                  className="w-full min-h-[44px] rounded-xl bg-[#09090b]/85 border border-white/15 focus:border-[#d4af37] focus:outline-none pl-10 pr-4 text-sm font-mono text-zinc-100 placeholder:text-zinc-500"
                />
              </div>
            </div>

            {/* Seller Payout Method */}
            <div>
              <p className="text-xs font-semibold text-zinc-200 mb-2">
                Способ оплаты продавцу
              </p>
              <div
                className="grid grid-cols-2 gap-2.5"
                role="radiogroup"
                aria-label="Способ оплаты продавцу"
              >
                <button
                  type="button"
                  role="radio"
                  aria-checked={paymentMethod === 'crypto'}
                  onClick={() => setPaymentMethod('crypto')}
                  className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-medium flex items-center justify-center gap-2 transition-colors ${
                    paymentMethod === 'crypto'
                      ? 'bg-[#d4af37]/16 border border-[#d4af37] text-[#f8e6a0]'
                      : 'bg-white/[0.03] border border-white/[0.08] text-zinc-300 hover:bg-white/[0.07]'
                  }`}
                >
                  <Wallet className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Крипто-кошелек</span>
                </button>

                <button
                  type="button"
                  role="radio"
                  aria-checked={paymentMethod === 'card'}
                  onClick={() => setPaymentMethod('card')}
                  className={`min-h-[44px] px-3.5 py-2 rounded-xl text-xs font-medium flex items-center justify-center gap-2 transition-colors ${
                    paymentMethod === 'card'
                      ? 'bg-[#d4af37]/16 border border-[#d4af37] text-[#f8e6a0]'
                      : 'bg-white/[0.03] border border-white/[0.08] text-zinc-300 hover:bg-white/[0.07]'
                  }`}
                >
                  <CreditCard className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Банковская карта</span>
                </button>
              </div>
            </div>

            {formError && (
              <p role="alert" className="text-xs text-red-300">
                {formError}
              </p>
            )}

            <button
              type="submit"
              data-testid="admin-create-offer-submit"
              className="w-full min-h-[48px] px-4 py-3 rounded-xl bg-[#d4af37] hover:bg-[#e2be4a] text-[#09090b] font-semibold text-sm flex items-center justify-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f3dc8a]"
            >
              <Link2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Сгенерировать ссылки сделки</span>
            </button>

            {/* Generated Dual Links Result (Buyer & Seller) */}
            {generatedOffer && (
              <div
                className="rounded-2xl bg-[#09090b]/85 border border-[#d4af37]/40 p-4 space-y-3.5 animate-fade-in-up"
                data-testid="generated-offer-box"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#d4af37] font-medium">
                    Оффер #{generatedOffer.offerId} создан · Ожидает подтверждений
                  </span>
                  <span className="font-mono text-zinc-400">
                    {formatTonAmount(generatedOffer.priceTon)}
                  </span>
                </div>

                {/* Buyer Link */}
                <div className="space-y-1.5">
                  <p className="text-[11px] font-medium text-zinc-400">
                    Ссылка для покупателя (перевод {generatedOffer.buyerCurrency})
                  </p>
                  <p
                    className="text-xs font-mono text-zinc-100 bg-white/[0.04] border border-white/[0.08] rounded-lg px-3 py-2 break-all select-all"
                    data-testid="generated-buyer-url"
                  >
                    {buyerShareLink}
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopyText('gen-buyer', buyerShareLink)}
                      className="min-h-[38px] px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs font-medium text-zinc-100 inline-flex items-center justify-center gap-1.5"
                    >
                      {copiedKey === 'gen-buyer' ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#a3e635]" aria-hidden="true" />
                          <span>Скопировано</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5 text-[#d4af37]" aria-hidden="true" />
                          <span>Копировать</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenOfferWithRole(generatedOffer.offerId, 'buyer')}
                      data-testid="open-generated-buyer"
                      className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#d4af37]/16 hover:bg-[#d4af37]/26 border border-[#d4af37]/40 text-xs font-semibold text-[#f8e6a0] inline-flex items-center justify-center gap-1.5"
                    >
                      <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Экран покупателя</span>
                    </button>
                  </div>
                </div>

                {/* Seller Link */}
                <div className="space-y-1.5 pt-2.5 border-t border-white/[0.07]">
                  <p className="text-[11px] font-medium text-zinc-400">
                    Ссылка для продавца (отправка подарка)
                  </p>
                  <p
                    className="text-xs font-mono text-zinc-100 bg-white/[0.04] border border-white/[0.08] rounded-lg px-3 py-2 break-all select-all"
                    data-testid="generated-seller-url"
                  >
                    {sellerShareLink}
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopyText('gen-seller', sellerShareLink)}
                      className="min-h-[38px] px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-xs font-medium text-zinc-100 inline-flex items-center justify-center gap-1.5"
                    >
                      {copiedKey === 'gen-seller' ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-[#a3e635]" aria-hidden="true" />
                          <span>Скопировано</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5 text-[#d4af37]" aria-hidden="true" />
                          <span>Копировать</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenOfferWithRole(generatedOffer.offerId, 'seller')}
                      data-testid="open-generated-seller"
                      className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#d4af37]/16 hover:bg-[#d4af37]/26 border border-[#d4af37]/40 text-xs font-semibold text-[#f8e6a0] inline-flex items-center justify-center gap-1.5"
                    >
                      <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Экран продавца</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </form>
        )}

        {/* TAB 2: Per-Deal Management Workspace + Notifications + Global Switches */}
        {activeTab === 'manage' && (
          <div className="space-y-4">
            {/* Deal Picker List */}
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-zinc-200">
                  Выберите сделку для управления
                </p>
                <span className="text-[11px] font-mono text-zinc-400">
                  Всего: {state.offers.length}
                </span>
              </div>

              {state.offers.length === 0 ? (
                <div className="rounded-xl bg-[#09090b]/70 border border-white/[0.07] p-4 text-center text-xs text-zinc-400">
                  Активных сделок нет. Создайте новый оффер во вкладке «Создать оффер».
                </div>
              ) : (
                <div
                  data-testid="admin-deal-list"
                  className="space-y-1.5 max-h-40 overflow-y-auto pr-1"
                  role="listbox"
                  aria-label="Список сделок"
                >
                  {state.offers.map((offer) => {
                    const isSelected = managedOffer?.offerId === offer.offerId;
                    const cDone = offer.cryptoTransferStatus === 'confirmed';
                    const gDone = offer.giftTransferStatus === 'confirmed';
                    const pDone = offer.payoutStatus === 'completed';

                    return (
                      <button
                        key={offer.offerId}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        data-testid={`admin-deal-item-${offer.offerId}`}
                        onClick={() => handleSelectDeal(offer.offerId)}
                        className={`w-full rounded-xl px-3 py-2.5 text-left flex items-center justify-between gap-3 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d4af37] ${
                          isSelected
                            ? 'bg-[#d4af37]/16 border border-[#d4af37]'
                            : 'bg-[#09090b]/70 border border-white/[0.07] hover:border-white/20'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <GiftArtwork gift={offer.gift} size="sm" className="w-9 h-9 rounded-lg shrink-0" />
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-zinc-100 truncate">
                              <span className="font-mono text-[#d4af37]">#{offer.offerId}</span> · {offer.gift.name}{' '}
                              <span className="font-mono text-zinc-400">{offer.gift.serial}</span>
                            </p>
                            <div className="mt-0.5 flex items-center gap-2.5 text-[11px]">
                              <span className={cDone ? 'text-[#a3e635]' : 'text-zinc-400'}>
                                {offer.buyerCurrency}: {cDone ? 'OK' : '…'}
                              </span>
                              <span className={gDone ? 'text-[#a3e635]' : 'text-zinc-400'}>
                                Подарок: {gDone ? 'OK' : '…'}
                              </span>
                              {pDone && <span className="text-[#a3e635]">Выплачено</span>}
                            </div>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <p className="text-xs font-bold font-mono text-[#f3dc8a] tabular-nums whitespace-nowrap">
                            {formatTonAmount(offer.priceTon)}
                          </p>
                          <p className="text-[11px] text-zinc-400 whitespace-nowrap">
                            {getPaymentMethodLabel(offer.paymentMethod)}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Selected Deal Control Panel */}
            {managedOffer && (
              <div
                data-testid="admin-selected-deal-panel"
                className="rounded-2xl bg-[#09090b]/85 border border-[#d4af37]/35 p-4 space-y-4"
              >
                {/* Selected Deal Header & Metadata */}
                <div className="flex items-start justify-between gap-3 pb-3 border-b border-white/[0.08]">
                  <div className="flex items-center gap-3 min-w-0">
                    <GiftArtwork gift={managedOffer.gift} size="sm" className="w-12 h-12 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-mono text-[#d4af37]" data-testid="admin-selected-deal-id">
                        Сделка #{managedOffer.offerId}
                      </p>
                      <p className="text-sm font-bold text-zinc-50 break-words">
                        {managedOffer.gift.name}{' '}
                        <span className="font-mono text-zinc-400">{managedOffer.gift.serial}</span>
                      </p>
                      <a
                        href={managedOffer.gift.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-mono text-[#d4af37] hover:underline break-all"
                      >
                        <span>{managedOffer.gift.displayLink}</span>
                        <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                      </a>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-sm font-bold font-mono text-[#d4af37] tabular-nums whitespace-nowrap">
                      {formatBuyerCryptoAmount(managedOffer.priceTon, managedOffer.buyerCurrency)}
                    </p>
                    <p className="text-[11px] font-mono text-zinc-400 tabular-nums whitespace-nowrap">
                      {formatRubAmount(calculateRubAmount(managedOffer.priceTon))}
                    </p>
                  </div>
                </div>

                {/* Deal Details (Escrow Wallet + Receiver Account + Seller Payout & Key) */}
                <div className="space-y-1.5 text-[11px] font-mono bg-white/[0.03] border border-white/[0.06] rounded-xl p-3">
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-zinc-400 shrink-0">Кошелёк ({managedOffer.buyerCurrency}):</span>
                    <span className="text-zinc-200 break-all text-right">
                      {managedOffer.escrowWalletAddress}
                    </span>
                  </div>
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-zinc-400 shrink-0">Аккаунт приёма:</span>
                    <span className="text-[#f3dc8a] break-all text-right">
                      {managedOffer.receiverUsername}
                    </span>
                  </div>
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-zinc-400 shrink-0">Реквизиты продавца:</span>
                    <span className="text-zinc-200 break-all text-right">
                      {managedOffer.sellerPayoutDetails || 'Ещё не указаны'}
                    </span>
                  </div>
                  {managedOffer.escrowKey && (
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-zinc-400">Ключ передачи:</span>
                      <span className="text-[#a3e635] font-semibold">{managedOffer.escrowKey}</span>
                    </div>
                  )}
                </div>

                {/* Per-Stage Controls for THIS Selected Deal */}
                <div className="space-y-2.5">
                  {/* Stage 1: Crypto Transfer */}
                  <div className="rounded-xl bg-white/[0.03] border border-white/[0.07] p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-1.5 text-zinc-300 font-medium">
                        {cryptoConfirmed ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#a3e635] shrink-0" aria-hidden="true" />
                        ) : (
                          <Clock className="w-3.5 h-3.5 text-[#d4af37] shrink-0" aria-hidden="true" />
                        )}
                        <span>1. Перевод крипты ({managedOffer.buyerCurrency})</span>
                      </span>
                      <span
                        data-testid="admin-selected-crypto-status"
                        className={`text-[11px] font-medium text-right ${
                          cryptoConfirmed ? 'text-[#a3e635]' : 'text-[#f3dc8a]'
                        }`}
                      >
                        {getCryptoStatusLabel(managedOffer.cryptoTransferStatus)}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onConfirmCrypto(managedOffer.offerId)}
                        disabled={cryptoConfirmed || state.pendingAdminAction !== null}
                        data-testid="admin-confirm-crypto-btn"
                        className="flex-1 min-h-[38px] px-3 py-1.5 rounded-lg bg-[#a3e635]/14 hover:bg-[#a3e635]/24 disabled:opacity-40 disabled:cursor-not-allowed border border-[#a3e635]/35 text-zinc-100 text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
                      >
                        {state.pendingAdminAction === 'confirm_crypto' ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#a3e635]" aria-hidden="true" />
                        ) : (
                          <Coins className="w-3.5 h-3.5 text-[#a3e635]" aria-hidden="true" />
                        )}
                        <span>Подтвердить перевод крипты</span>
                      </button>
                      {cryptoConfirmed && (
                        <button
                          type="button"
                          onClick={() => onSetCryptoStatus(managedOffer.offerId, 'pending')}
                          data-testid="admin-revert-crypto-btn"
                          className="min-h-[38px] px-3 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.11] border border-white/10 text-xs text-zinc-300 whitespace-nowrap transition-colors"
                        >
                          Сбросить
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Stage 2: Gift Transfer */}
                  <div className="rounded-xl bg-white/[0.03] border border-white/[0.07] p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-1.5 text-zinc-300 font-medium">
                        {giftConfirmed ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#a3e635] shrink-0" aria-hidden="true" />
                        ) : (
                          <Clock className="w-3.5 h-3.5 text-[#d4af37] shrink-0" aria-hidden="true" />
                        )}
                        <span>2. Отправка подарка ({managedOffer.receiverUsername})</span>
                      </span>
                      <span
                        data-testid="admin-selected-gift-status"
                        className={`text-[11px] font-medium text-right ${
                          giftConfirmed ? 'text-[#a3e635]' : 'text-[#f3dc8a]'
                        }`}
                      >
                        {getGiftStatusLabel(managedOffer.giftTransferStatus, managedOffer.receiverUsername)}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onConfirmGift(managedOffer.offerId)}
                        disabled={giftConfirmed || state.pendingAdminAction !== null}
                        data-testid="admin-confirm-gift-btn"
                        className="flex-1 min-h-[38px] px-3 py-1.5 rounded-lg bg-[#a3e635]/14 hover:bg-[#a3e635]/24 disabled:opacity-40 disabled:cursor-not-allowed border border-[#a3e635]/35 text-zinc-100 text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
                      >
                        {state.pendingAdminAction === 'confirm_gift' ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#a3e635]" aria-hidden="true" />
                        ) : (
                          <Gift className="w-3.5 h-3.5 text-[#a3e635]" aria-hidden="true" />
                        )}
                        <span>Подтвердить отправку подарка</span>
                      </button>
                      {giftConfirmed && (
                        <button
                          type="button"
                          onClick={() => onSetGiftStatus(managedOffer.offerId, 'pending')}
                          data-testid="admin-revert-gift-btn"
                          className="min-h-[38px] px-3 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.11] border border-white/10 text-xs text-zinc-300 whitespace-nowrap transition-colors"
                        >
                          Сбросить
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Stage 3: Final Payout */}
                  <div className="rounded-xl bg-white/[0.03] border border-white/[0.07] p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-1.5 text-zinc-300 font-medium">
                        {payoutCompleted ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-[#a3e635] shrink-0" aria-hidden="true" />
                        ) : (
                          <Clock className="w-3.5 h-3.5 text-[#d4af37] shrink-0" aria-hidden="true" />
                        )}
                        <span>3. Выплата продавцу</span>
                      </span>
                      <span
                        data-testid="admin-selected-payout-status"
                        className={`text-[11px] font-medium text-right ${
                          payoutCompleted ? 'text-[#a3e635]' : 'text-zinc-400'
                        }`}
                      >
                        {getPayoutStatusLabel(managedOffer.payoutStatus)}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onSendFunds(managedOffer.offerId)}
                        disabled={payoutCompleted || state.pendingAdminAction !== null}
                        data-testid="admin-send-funds-btn"
                        className="flex-1 min-h-[38px] px-3 py-1.5 rounded-lg bg-[#d4af37]/14 hover:bg-[#d4af37]/24 disabled:opacity-40 disabled:cursor-not-allowed border border-[#d4af37]/40 text-zinc-100 text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
                      >
                        {state.pendingAdminAction === 'send_funds' ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-[#d4af37]" aria-hidden="true" />
                        ) : (
                          <Send className="w-3.5 h-3.5 text-[#d4af37]" aria-hidden="true" />
                        )}
                        <span>Отправить выплату продавцу</span>
                      </button>
                      {payoutCompleted && (
                        <button
                          type="button"
                          onClick={() => onSetPayoutStatus(managedOffer.offerId, 'pending')}
                          data-testid="admin-revert-payout-btn"
                          className="min-h-[38px] px-3 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.11] border border-white/10 text-xs text-zinc-300 whitespace-nowrap transition-colors"
                        >
                          Сбросить
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Selected Deal Share Links & Quick Switch */}
                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-white/[0.07]">
                  <button
                    type="button"
                    onClick={() => handleCopyText('m-buyer', managedBuyerLink)}
                    className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-[11px] font-medium text-zinc-200 inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                  >
                    {copiedKey === 'm-buyer' ? (
                      <Check className="w-3.5 h-3.5 text-[#a3e635]" aria-hidden="true" />
                    ) : (
                      <Copy className="w-3.5 h-3.5 text-[#d4af37]" aria-hidden="true" />
                    )}
                    <span>Ссылка покупателя</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleCopyText('m-seller', managedSellerLink)}
                    className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-[11px] font-medium text-zinc-200 inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                  >
                    {copiedKey === 'm-seller' ? (
                      <Check className="w-3.5 h-3.5 text-[#a3e635]" aria-hidden="true" />
                    ) : (
                      <Copy className="w-3.5 h-3.5 text-[#d4af37]" aria-hidden="true" />
                    )}
                    <span>Ссылка продавца</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenOfferWithRole(managedOffer.offerId, 'buyer')}
                    className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-[#d4af37]/14 hover:bg-[#d4af37]/24 border border-[#d4af37]/35 text-[11px] font-semibold text-[#f8e6a0] inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                  >
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Вид покупателя</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenOfferWithRole(managedOffer.offerId, 'seller')}
                    className="min-h-[36px] px-2.5 py-1.5 rounded-lg bg-[#d4af37]/14 hover:bg-[#d4af37]/24 border border-[#d4af37]/35 text-[11px] font-semibold text-[#f8e6a0] inline-flex items-center justify-center gap-1.5 whitespace-nowrap"
                  >
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Вид продавца</span>
                  </button>
                </div>

                {/* Selected Deal Reset & Delete Controls */}
                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-white/[0.07]">
                  <button
                    type="button"
                    onClick={() => onResetOffer(managedOffer.offerId)}
                    data-testid="admin-reset-deal-btn"
                    className="min-h-[38px] px-3 py-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 text-xs font-medium text-zinc-300 inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5 text-zinc-400" aria-hidden="true" />
                    <span>Сбросить сделку</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDeleteClick(managedOffer.offerId)}
                    data-testid="admin-delete-deal-btn"
                    className={`min-h-[38px] px-3 py-1.5 rounded-lg border text-xs font-medium inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors ${
                      confirmDeleteId === managedOffer.offerId
                        ? 'bg-red-500/25 border-red-400 text-red-100'
                        : 'bg-red-500/10 hover:bg-red-500/18 border-red-500/30 text-red-300'
                    }`}
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>
                      {confirmDeleteId === managedOffer.offerId
                        ? 'Подтвердить удаление'
                        : 'Удалить сделку'}
                    </span>
                  </button>
                </div>
              </div>
            )}

            {/* Notifications Feed (clicking jumps to that deal) */}
            <div className="space-y-2" data-testid="admin-notifications-list">
              <p className="text-xs font-semibold text-zinc-200">
                События покупателя и продавца
              </p>

              {state.notifications.length === 0 ? (
                <div className="rounded-xl bg-[#09090b]/70 border border-white/[0.07] p-4 text-center text-xs text-zinc-400">
                  Когда покупатель отметит перевод или продавец введёт реквизиты и отправит подарок, уведомление появится здесь.
                </div>
              ) : (
                <ul className="space-y-2 max-h-40 overflow-y-auto pr-1">
                  {state.notifications.map((notif) => (
                    <li key={notif.id}>
                      <button
                        type="button"
                        onClick={() => handleSelectDeal(notif.offerId)}
                        className="w-full text-left rounded-xl bg-[#09090b]/80 hover:border-[#d4af37]/60 border border-[#d4af37]/30 p-3 space-y-1 transition-colors"
                      >
                        <div className="flex items-baseline justify-between gap-2">
                          <p className="text-xs font-semibold text-[#f3dc8a]">
                            {notif.title}
                          </p>
                          <span className="text-[11px] font-mono text-zinc-500 tabular-nums shrink-0">
                            {notif.timestamp}
                          </span>
                        </div>
                        <p className="text-xs text-zinc-300">{notif.detail}</p>
                        {(notif.payoutDetails || notif.escrowKey) && (
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-white/[0.06] text-[11px] font-mono">
                            {notif.payoutDetails && (
                              <span className="text-zinc-200 break-all">
                                Реквизиты: {notif.payoutDetails}
                              </span>
                            )}
                            {notif.escrowKey && (
                              <span className="text-[#a3e635] shrink-0">
                                Ключ: {notif.escrowKey}
                              </span>
                            )}
                          </div>
                        )}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {/* Global Toggle Switches */}
            <div className="pt-3 border-t border-white/[0.08] grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                role="switch"
                aria-checked={state.adminFlags.networkError}
                onClick={() => onToggleNetworkError(!state.adminFlags.networkError)}
                className="min-h-[44px] px-3.5 py-2.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] flex items-center justify-between gap-2 transition-colors"
              >
                <span className="flex items-center gap-2 text-xs font-medium text-zinc-100">
                  <AlertTriangle
                    className={`w-4 h-4 ${state.adminFlags.networkError ? 'text-amber-400' : 'text-zinc-400'}`}
                    aria-hidden="true"
                  />
                  <span>Ошибка сети</span>
                </span>
                <span
                  className={`w-9 h-5 rounded-full p-0.5 transition-colors flex items-center shrink-0 ${
                    state.adminFlags.networkError ? 'bg-amber-500 justify-end' : 'bg-zinc-700 justify-start'
                  }`}
                  aria-hidden="true"
                >
                  <span className="w-4 h-4 rounded-full bg-white shadow" />
                </span>
              </button>

              <button
                type="button"
                role="switch"
                aria-checked={state.adminFlags.userBanned}
                onClick={() => onToggleBanUser(!state.adminFlags.userBanned)}
                className="min-h-[44px] px-3.5 py-2.5 rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.08] flex items-center justify-between gap-2 transition-colors"
              >
                <span className="flex items-center gap-2 text-xs font-medium text-zinc-100">
                  <Ban
                    className={`w-4 h-4 ${state.adminFlags.userBanned ? 'text-red-400' : 'text-zinc-400'}`}
                    aria-hidden="true"
                  />
                  <span>Забанить</span>
                </span>
                <span
                  className={`w-9 h-5 rounded-full p-0.5 transition-colors flex items-center shrink-0 ${
                    state.adminFlags.userBanned ? 'bg-red-500 justify-end' : 'bg-zinc-700 justify-start'
                  }`}
                  aria-hidden="true"
                >
                  <span className="w-4 h-4 rounded-full bg-white shadow" />
                </span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
