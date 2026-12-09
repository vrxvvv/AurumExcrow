import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Link2,
  Loader2,
  Send,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { useState } from 'react';
import {
  buildBuyerPaymentLink,
  calculateRubAmount,
  formatBuyerCryptoAmount,
  formatRubAmount,
  formatTonAmount,
  type EscrowOffer,
} from '../lib/escrowEngine';
import { copyTextToClipboard, triggerHaptic } from '../lib/telegramSdk';
import { GiftArtwork } from './GiftArtwork';
import { OfferStatusBoard } from './OfferStatusBoard';

interface BuyerOfferViewProps {
  offer: EscrowOffer;
  onBackHome: () => void;
  onMarkCryptoPaid: (offerId: string) => void;
}

export function BuyerOfferView({
  offer,
  onBackHome,
  onMarkCryptoPaid,
}: BuyerOfferViewProps) {
  const [walletCopied, setWalletCopied] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);

  const paymentLink = buildBuyerPaymentLink(offer);
  const grossRub = calculateRubAmount(offer.priceTon);
  const cryptoConfirmed = offer.cryptoTransferStatus === 'confirmed';
  const cryptoPending = offer.cryptoTransferStatus === 'pending';
  const cryptoWaiting =
    offer.cryptoTransferStatus === 'buyer_marked_paid' ||
    offer.cryptoTransferStatus === 'verifying';

  const handleCopyWallet = async () => {
    const ok = await copyTextToClipboard(offer.escrowWalletAddress);
    if (ok) {
      triggerHaptic('success');
      setWalletCopied(true);
      window.setTimeout(() => setWalletCopied(false), 1800);
    }
  };

  const handleCopyPaymentLink = async () => {
    const ok = await copyTextToClipboard(paymentLink);
    if (ok) {
      triggerHaptic('success');
      setLinkCopied(true);
      window.setTimeout(() => setLinkCopied(false), 1800);
    }
  };

  return (
    <div className="max-w-3xl mx-auto space-y-5 animate-fade-in-up" data-testid="buyer-offer-screen">
      {/* Subtle top back link + Offer ID & Role */}
      <div className="flex items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBackHome}
          className="min-h-[44px] inline-flex items-center gap-2 text-sm font-medium text-zinc-400 hover:text-zinc-100 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d4af37] rounded-lg px-2 -ml-2"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>На главную</span>
        </button>
        <span className="text-xs font-mono text-zinc-400 tabular-nums">
          Оффер #{offer.offerId} · Покупатель
        </span>
      </div>

      {/* Main Buyer Offer Card */}
      <section className="glass-card-gold rounded-3xl p-6 sm:p-8 space-y-6">
        {/* Heading */}
        <div className="space-y-2.5">
          <div className="flex items-center gap-2 text-xs sm:text-sm font-medium text-[#d4af37]">
            {cryptoWaiting ? (
              <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
            ) : cryptoConfirmed ? (
              <CheckCircle2 className="w-4 h-4 text-[#a3e635] shrink-0" aria-hidden="true" />
            ) : (
              <ShieldCheck className="w-4 h-4 text-[#d4af37] shrink-0" aria-hidden="true" />
            )}
            <span
              className={cryptoConfirmed ? 'text-[#a3e635]' : 'text-zinc-200'}
              data-testid="buyer-top-status"
            >
              {offer.payoutStatus === 'completed'
                ? 'Сделка успешно завершена'
                : cryptoConfirmed
                  ? 'Перевод криптовалюты подтверждён системой Escrow'
                  : cryptoWaiting
                    ? 'Ожидается подтверждение перевода системой Escrow'
                    : `Переведите ${offer.buyerCurrency} на реквизиты Escrow для резервирования сделки`}
            </span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-50 text-balance">
            Оплата оффера покупателем
          </h1>
        </div>

        {/* Gift Preview with Clickable Telegram Link & Amount */}
        <div className="rounded-2xl bg-[#09090b]/80 border border-white/[0.08] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
          <div className="flex items-center gap-4 min-w-0 flex-1">
            <GiftArtwork gift={offer.gift} size="lg" className="w-20 h-20 sm:w-24 sm:h-24 shrink-0" />
            <div className="min-w-0">
              <p className="text-xs text-zinc-400">{offer.gift.collection}</p>
              <p className="mt-1 text-lg sm:text-xl font-bold text-zinc-50 leading-snug break-words">
                {offer.gift.name}{' '}
                <span className="text-zinc-400 font-mono text-base whitespace-nowrap">{offer.gift.serial}</span>
              </p>
              <a
                href={offer.gift.url}
                target="_blank"
                rel="noopener noreferrer"
                data-testid="buyer-gift-tg-link"
                className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-mono text-[#d4af37] hover:text-[#f3dc8a] underline underline-offset-4 break-all transition-colors"
              >
                <span>{offer.gift.displayLink}</span>
                <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              </a>
            </div>
          </div>

          <div className="sm:text-right pt-4 sm:pt-0 border-t sm:border-t-0 border-white/[0.07] shrink-0">
            <p className="text-xs text-zinc-400">Сумма перевода</p>
            <p
              className="mt-1 text-2xl sm:text-3xl font-bold font-mono text-[#d4af37] tabular-nums whitespace-nowrap"
              data-testid="buyer-amount"
            >
              {formatBuyerCryptoAmount(offer.priceTon, offer.buyerCurrency)}
            </p>
            <p className="mt-1 text-xs font-mono text-zinc-400 tabular-nums whitespace-nowrap">
              {offer.buyerCurrency === 'GRAM'
                ? `${formatTonAmount(offer.priceTon)} · ≈ ${formatRubAmount(grossRub)}`
                : `≈ ${formatRubAmount(grossRub)}`}
            </p>
            <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs text-zinc-300 whitespace-nowrap">
              <Wallet className="w-3.5 h-3.5 text-[#d4af37]" aria-hidden="true" />
              <span>Сеть {offer.buyerCurrency} (Escrow)</span>
            </p>
          </div>
        </div>

        {/* Synchronized Dual-Party Status Board */}
        <OfferStatusBoard offer={offer} />

        {/* Manual Escrow Wallet & Transfer Link Section (No Connect Wallet button) */}
        <div className="rounded-2xl bg-[#09090b]/85 border border-[#d4af37]/35 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-semibold text-zinc-100">
              Реквизиты кошелька {offer.buyerCurrency} для перевода в Escrow
            </p>
            <span className="text-xs font-mono text-[#d4af37]">
              Комментарий: ESCROW-{offer.offerId}
            </span>
          </div>

          {/* Escrow Wallet Address */}
          <div className="space-y-1.5">
            <p className="text-xs text-zinc-400">Адрес кошелька ({offer.buyerCurrency})</p>
            <div className="flex flex-col sm:flex-row gap-2.5">
              <div
                data-testid="buyer-escrow-wallet"
                className="flex-1 min-h-[46px] rounded-xl bg-white/[0.04] border border-white/[0.1] px-3.5 py-2.5 text-xs sm:text-sm font-mono text-zinc-100 break-all flex items-center select-all"
              >
                {offer.escrowWalletAddress}
              </div>
              <button
                type="button"
                onClick={handleCopyWallet}
                className="min-h-[46px] px-4 py-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/12 text-xs font-medium text-zinc-100 inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d4af37]"
              >
                {walletCopied ? (
                  <>
                    <Check className="w-4 h-4 text-[#a3e635]" aria-hidden="true" />
                    <span>Адрес скопирован</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4 text-[#d4af37]" aria-hidden="true" />
                    <span>Копировать адрес</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Direct Wallet Payment Link */}
          <div className="space-y-1.5 pt-2 border-t border-white/[0.07]">
            <p className="text-xs text-zinc-400">Ссылка для перевода через кошелёк {offer.buyerCurrency}</p>
            <p
              data-testid="buyer-payment-link"
              className="rounded-xl bg-white/[0.04] border border-white/[0.08] px-3.5 py-2.5 text-xs font-mono text-zinc-300 break-all select-all"
            >
              {paymentLink}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={handleCopyPaymentLink}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/12 text-xs font-medium text-zinc-100 inline-flex items-center justify-center gap-2 whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d4af37]"
              >
                {linkCopied ? (
                  <>
                    <Check className="w-4 h-4 text-[#a3e635]" aria-hidden="true" />
                    <span>Ссылка скопирована</span>
                  </>
                ) : (
                  <>
                    <Link2 className="w-4 h-4 text-[#d4af37]" aria-hidden="true" />
                    <span>Скопировать ссылку перевода</span>
                  </>
                )}
              </button>

              <a
                href={paymentLink}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#d4af37]/15 hover:bg-[#d4af37]/25 border border-[#d4af37]/45 text-xs font-semibold text-[#f8e6a0] inline-flex items-center justify-center gap-2 whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d4af37]"
              >
                <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Открыть ссылку в кошельке</span>
              </a>
            </div>
          </div>
        </div>

        {/* Buyer Action / Confirmation Status */}
        {cryptoPending && (
          <div className="space-y-3">
            <p className="text-xs text-zinc-400 leading-relaxed">
              Перевод не подтверждается автоматически. После отправки{' '}
              <span className="font-mono text-zinc-200">
                {formatBuyerCryptoAmount(offer.priceTon, offer.buyerCurrency)}
              </span>{' '}
              нажмите кнопку ниже — система Escrow проверит поступление и обновит статус для обеих сторон.
            </p>
            <button
              type="button"
              onClick={() => onMarkCryptoPaid(offer.offerId)}
              data-testid="buyer-mark-paid-btn"
              className="w-full min-h-[54px] px-6 py-3.5 rounded-xl bg-[#d4af37] hover:bg-[#e2be4a] active:scale-[0.99] text-[#09090b] font-semibold text-sm sm:text-base flex items-center justify-center gap-2.5 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f3dc8a]"
            >
              <Send className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Я перевёл средства</span>
            </button>
          </div>
        )}

        {cryptoWaiting && (
          <div
            data-testid="buyer-waiting-crypto"
            className="rounded-xl bg-[#d4af37]/10 border border-[#d4af37]/30 px-4 py-3.5 flex items-center justify-center gap-2.5 text-sm text-[#f3dc8a]"
          >
            <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
            <span>Ожидаем подтверждения перевода криптовалюты системой Escrow...</span>
          </div>
        )}

        {cryptoConfirmed && (
          <div
            data-testid="buyer-crypto-confirmed"
            className="rounded-xl bg-[#a3e635]/12 border border-[#a3e635]/35 px-4 py-3.5 flex items-center justify-center gap-2 text-sm font-medium text-[#d9f99d]"
          >
            <CheckCircle2 className="w-4 h-4 text-[#a3e635] shrink-0" aria-hidden="true" />
            <span>
              {offer.giftTransferStatus === 'confirmed'
                ? 'Перевод и получение подарка подтверждены системой Escrow'
                : 'Перевод подтверждён Escrow · Ожидаем передачи подарка продавцом'}
            </span>
          </div>
        )}
      </section>
    </div>
  );
}
