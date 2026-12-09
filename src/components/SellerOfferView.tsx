import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  ExternalLink,
  Loader2,
  Send,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import {
  calculateCardNetRub,
  calculateRubAmount,
  formatRubAmount,
  formatTonAmount,
  getCryptoStatusLabel,
  getPaymentMethodLabel,
  validateSellerPayoutDetails,
  type EscrowOffer,
} from '../lib/escrowEngine';
import { GiftArtwork } from './GiftArtwork';
import { OfferStatusBoard } from './OfferStatusBoard';

interface SellerOfferViewProps {
  offer: EscrowOffer;
  onBackHome: () => void;
  onConfirmOffer: (offerId: string, payoutDetails: string) => void;
  onMarkGiftSent: (offerId: string) => void;
  onCopyKey: (offer: EscrowOffer) => void;
}

export function SellerOfferView({
  offer,
  onBackHome,
  onConfirmOffer,
  onMarkGiftSent,
  onCopyKey,
}: SellerOfferViewProps) {
  const [payoutInput, setPayoutInput] = useState(offer.sellerPayoutDetails);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const isCard = offer.paymentMethod === 'card';
  const rubCalc = calculateCardNetRub(offer.priceTon);
  const grossRub = calculateRubAmount(offer.priceTon);

  const cryptoConfirmed = offer.cryptoTransferStatus === 'confirmed';
  const giftConfirmed = offer.giftTransferStatus === 'confirmed';
  const isCompleted = offer.payoutStatus === 'completed';

  const isSpinning =
    offer.cryptoTransferStatus === 'verifying' ||
    offer.giftTransferStatus === 'seller_marked_sent' ||
    offer.giftTransferStatus === 'verifying' ||
    offer.payoutStatus === 'sending';

  const hasEnteredPayout = offer.escrowKey !== null;
  const canMarkGiftSent = offer.giftTransferStatus === 'awaiting_gift';

  const topStatusText = isCompleted
    ? 'Сделка завершена · Выплата отправлена'
    : offer.payoutStatus === 'sending'
      ? 'Отправка выплаты на указанные реквизиты...'
      : giftConfirmed && cryptoConfirmed
        ? 'Подарок и перевод средств подтверждены в Escrow'
        : getCryptoStatusLabel(offer.cryptoTransferStatus);

  const handleConfirmSubmit = (e: FormEvent) => {
    e.preventDefault();
    const result = validateSellerPayoutDetails(payoutInput, offer.paymentMethod);
    if (!result.valid) {
      setErrorMsg(result.error ?? 'Проверьте реквизиты получения.');
      return;
    }
    setErrorMsg(null);
    onConfirmOffer(offer.offerId, result.cleaned);
  };

  return (
    <div className="max-w-3xl mx-auto space-y-5 animate-fade-in-up" data-testid="seller-offer-screen">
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
          Оффер #{offer.offerId} · Продавец
        </span>
      </div>

      {/* Main Seller Offer Card */}
      <section className="glass-card-gold rounded-3xl p-6 sm:p-8 space-y-6">
        {/* Heading + Live Escrow Status */}
        <div className="space-y-2.5">
          <div className="flex items-center gap-2 text-xs sm:text-sm font-medium text-[#d4af37]">
            {isSpinning ? (
              <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
            ) : isCompleted || cryptoConfirmed ? (
              <ShieldCheck className="w-4 h-4 text-[#a3e635] shrink-0" aria-hidden="true" />
            ) : (
              <Clock className="w-4 h-4 text-[#d4af37] shrink-0" aria-hidden="true" />
            )}
            <span
              className={isCompleted || cryptoConfirmed ? 'text-[#a3e635]' : 'text-zinc-200'}
              data-testid="seller-status"
            >
              {topStatusText}
            </span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-50 text-balance">
            Вам поступило предложение о покупке
          </h1>
        </div>

        {/* Gift Preview with Clickable Telegram Link & Payout Amount */}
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
                data-testid="seller-gift-tg-link"
                className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-mono text-[#d4af37] hover:text-[#f3dc8a] underline underline-offset-4 break-all transition-colors"
              >
                <span>{offer.gift.displayLink}</span>
                <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              </a>
            </div>
          </div>

          <div className="sm:text-right pt-4 sm:pt-0 border-t sm:border-t-0 border-white/[0.07] shrink-0">
            <p className="text-xs text-zinc-400">Сумма к получению</p>
            <p
              className="mt-1 text-2xl sm:text-3xl font-bold font-mono text-[#d4af37] tabular-nums whitespace-nowrap"
              data-testid="seller-amount"
            >
              {isCard ? formatRubAmount(grossRub) : formatTonAmount(offer.priceTon)}
            </p>
            <p className="mt-1 text-xs font-mono text-zinc-400 tabular-nums whitespace-nowrap">
              {isCard
                ? `${formatTonAmount(offer.priceTon)} · Итого: ${formatRubAmount(rubCalc.netRub)}`
                : `≈ ${formatRubAmount(grossRub)} · Без комиссии`}
            </p>
            <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs text-zinc-300 whitespace-nowrap">
              {isCard ? (
                <CreditCard className="w-3.5 h-3.5 text-[#d4af37]" aria-hidden="true" />
              ) : (
                <Wallet className="w-3.5 h-3.5 text-[#d4af37]" aria-hidden="true" />
              )}
              <span>{getPaymentMethodLabel(offer.paymentMethod)}</span>
            </p>
          </div>
        </div>

        {/* Synchronized Dual-Party Status Board */}
        <OfferStatusBoard offer={offer} />

        {/* Mandatory Large Warning for Bank Card Payout */}
        {isCard && (
          <div
            role="note"
            data-testid="card-fee-warning"
            className="rounded-2xl bg-[#d4af37]/12 border border-[#d4af37]/45 p-5 sm:p-6 flex items-start gap-3.5"
          >
            <AlertCircle
              className="w-6 h-6 text-[#d4af37] shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <p className="text-base sm:text-lg font-semibold leading-snug text-[#f8e6a0]">
              Внимание: вывод на карту облагается комиссией 10% за конвертацию валют. Зачисление средств занимает от 5 до 10 минут
            </p>
          </div>
        )}

        {/* Phase 1: Manual Payout Input & Confirmation Button */}
        {!hasEnteredPayout && (
          <form onSubmit={handleConfirmSubmit} className="space-y-4 pt-1" noValidate>
            <div>
              <label
                htmlFor="seller-payout-input"
                className="block text-sm font-semibold text-zinc-100 mb-2"
              >
                Укажите ваш кошелек TON или номер карты для получения средств
              </label>
              <input
                id="seller-payout-input"
                type="text"
                value={payoutInput}
                onChange={(e) => {
                  setPayoutInput(e.target.value);
                  setErrorMsg(null);
                }}
                placeholder={
                  isCard
                    ? 'Например: 2200 7004 1234 5678'
                    : 'Например: UQBx9f72Lm4vK8qR3tW1pZ6nC0yH5jD4kPz'
                }
                autoComplete="off"
                className="w-full min-h-[52px] rounded-xl bg-[#09090b]/85 border border-white/15 focus:border-[#d4af37] focus:outline-none px-4 text-base font-mono text-zinc-100 placeholder:text-zinc-500 transition-colors"
              />
              {errorMsg && (
                <p role="alert" className="mt-2 text-xs text-red-300">
                  {errorMsg}
                </p>
              )}
            </div>

            <button
              type="submit"
              className="w-full min-h-[54px] px-6 py-3.5 rounded-xl bg-[#d4af37] hover:bg-[#e2be4a] active:scale-[0.99] text-[#09090b] font-semibold text-sm sm:text-base flex items-center justify-center gap-2.5 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f3dc8a]"
            >
              <ShieldCheck className="w-5 h-5 shrink-0" aria-hidden="true" />
              <span>Подтвердить сделку и отправить подарок</span>
            </button>
          </form>
        )}

        {/* Phase 2: TX-XXXX Key + Transfer Instruction + "Я отправил" */}
        {hasEnteredPayout && offer.escrowKey && (
          <div className="space-y-5 pt-1 animate-fade-in-up">
            {/* Key Card */}
            <div className="rounded-2xl bg-[#09090b]/85 border border-[#d4af37]/35 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="text-xs text-zinc-400">Ключ подтверждения сделки</p>
                <p
                  className="mt-1 text-3xl font-bold font-mono tracking-wider text-[#f3dc8a] tabular-nums select-all"
                  data-testid="seller-escrow-key"
                >
                  {offer.escrowKey}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onCopyKey(offer)}
                aria-label={`Скопировать ключ ${offer.escrowKey}`}
                className="min-h-[44px] px-4 py-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/12 text-xs font-medium text-zinc-100 inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d4af37]"
              >
                {offer.keyCopied ? (
                  <>
                    <Check className="w-4 h-4 text-[#a3e635]" aria-hidden="true" />
                    <span>Ключ скопирован</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-4 h-4 text-[#d4af37]" aria-hidden="true" />
                    <span>Скопировать ключ</span>
                  </>
                )}
              </button>
            </div>

            {/* Transfer Instruction */}
            <div
              role="status"
              aria-live="polite"
              data-testid="seller-transfer-instruction"
              className="rounded-2xl bg-white/[0.04] border border-white/[0.09] p-5 space-y-2"
            >
              <p className="text-xs font-medium text-[#d4af37]">Инструкция Escrow</p>
              <p className="text-sm sm:text-base leading-relaxed text-zinc-100">
                {isCompleted ? (
                  <>
                    Выплата успешно отправлена на указанные реквизиты. Спасибо за использование Escrow.
                  </>
                ) : giftConfirmed ? (
                  <>
                    Подарок подтверждён системой Escrow (
                    <span className="font-mono text-[#d4af37]">{offer.receiverUsername}</span>).{' '}
                    {cryptoConfirmed
                      ? 'Средства зарезервированы — выполняется выплата на ваши реквизиты.'
                      : 'Ожидается подтверждение перевода криптовалюты покупателем.'}
                  </>
                ) : offer.giftTransferStatus === 'seller_marked_sent' ||
                  offer.giftTransferStatus === 'verifying' ? (
                  <>
                    Ожидаем автоматическое подтверждение получения подарка аккаунтом{' '}
                    <span className="font-mono text-[#d4af37]">{offer.receiverUsername}</span> по ключу{' '}
                    <span className="font-mono font-semibold text-[#f3dc8a]">{offer.escrowKey}</span>.
                  </>
                ) : (
                  <>
                    Отправьте подарок аккаунту{' '}
                    <span className="font-mono font-semibold text-[#d4af37]">{offer.receiverUsername}</span> с ключом{' '}
                    <span className="font-mono font-semibold text-[#f3dc8a]">{offer.escrowKey}</span>. После отправки нажмите «Я отправил»
                  </>
                )}
              </p>
            </div>

            {/* Entered Payout Details Summary */}
            <div className="rounded-xl bg-[#09090b]/60 border border-white/[0.07] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="text-zinc-400">Реквизиты для выплаты</span>
              <span className="font-mono text-zinc-100 break-all">
                {offer.sellerPayoutDetails}
              </span>
            </div>

            {/* "Я отправил" Action Button */}
            {canMarkGiftSent && (
              <button
                type="button"
                onClick={() => onMarkGiftSent(offer.offerId)}
                data-testid="seller-mark-sent-btn"
                className="w-full min-h-[54px] px-6 py-3.5 rounded-xl bg-[#d4af37] hover:bg-[#e2be4a] active:scale-[0.99] text-[#09090b] font-semibold text-sm sm:text-base flex items-center justify-center gap-2.5 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f3dc8a]"
              >
                <Send className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Я отправил</span>
              </button>
            )}

            {/* Waiting / Verification Banner */}
            {(offer.giftTransferStatus === 'seller_marked_sent' ||
              offer.giftTransferStatus === 'verifying' ||
              offer.payoutStatus === 'sending') && (
              <div className="rounded-xl bg-[#d4af37]/10 border border-[#d4af37]/30 px-4 py-3.5 flex items-center justify-center gap-2.5 text-sm text-[#f3dc8a]">
                <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                <span>
                  {offer.payoutStatus === 'sending'
                    ? 'Выполняем перевод средств...'
                    : `Проверяем передачу подарка аккаунту ${offer.receiverUsername}...`}
                </span>
              </div>
            )}

            {isCompleted && (
              <div className="rounded-xl bg-[#a3e635]/12 border border-[#a3e635]/35 px-4 py-3.5 flex items-center justify-center gap-2 text-sm font-medium text-[#d9f99d]">
                <CheckCircle2 className="w-4 h-4 text-[#a3e635] shrink-0" aria-hidden="true" />
                <span>Выплата успешно завершена</span>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
