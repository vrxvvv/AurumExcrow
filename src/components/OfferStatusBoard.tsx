import { CheckCircle2, Clock, Gift, Loader2, Wallet } from 'lucide-react';
import {
  getCryptoStatusLabel,
  getGiftStatusLabel,
  getPayoutStatusLabel,
  type EscrowOffer,
} from '../lib/escrowEngine';

interface OfferStatusBoardProps {
  offer: EscrowOffer;
}

export function OfferStatusBoard({ offer }: OfferStatusBoardProps) {
  const cryptoDone = offer.cryptoTransferStatus === 'confirmed';
  const cryptoBusy =
    offer.cryptoTransferStatus === 'buyer_marked_paid' ||
    offer.cryptoTransferStatus === 'verifying';

  const giftDone = offer.giftTransferStatus === 'confirmed';
  const giftBusy =
    offer.giftTransferStatus === 'seller_marked_sent' ||
    offer.giftTransferStatus === 'verifying';

  const payoutDone = offer.payoutStatus === 'completed';
  const payoutBusy = offer.payoutStatus === 'sending';

  return (
    <div
      className="space-y-3"
      aria-label="Статусы проведения сделки"
      data-testid="offer-status-board"
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {/* Stage 1: Buyer Crypto Transfer */}
        <div
          data-testid="status-crypto-card"
          className={`rounded-2xl p-4 border transition-colors ${
            cryptoDone
              ? 'bg-[#a3e635]/[0.07] border-[#a3e635]/35'
              : cryptoBusy
                ? 'bg-[#d4af37]/[0.08] border-[#d4af37]/40'
                : 'bg-[#09090b]/75 border-white/[0.08]'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400">
              <Wallet className="w-3.5 h-3.5 text-[#d4af37] shrink-0" aria-hidden="true" />
              <span>Перевод средств ({offer.buyerCurrency})</span>
            </span>
            {cryptoDone ? (
              <CheckCircle2 className="w-4 h-4 text-[#a3e635] shrink-0" aria-hidden="true" />
            ) : cryptoBusy ? (
              <Loader2 className="w-4 h-4 text-[#d4af37] animate-spin shrink-0" aria-hidden="true" />
            ) : (
              <Clock className="w-4 h-4 text-zinc-500 shrink-0" aria-hidden="true" />
            )}
          </div>
          <p
            data-testid="status-crypto-text"
            className={`mt-2 text-xs sm:text-sm font-semibold leading-snug ${
              cryptoDone
                ? 'text-[#d9f99d]'
                : cryptoBusy
                  ? 'text-[#f8e6a0]'
                  : 'text-zinc-200'
            }`}
          >
            {getCryptoStatusLabel(offer.cryptoTransferStatus)}
          </p>
        </div>

        {/* Stage 2: Seller NFT Gift Transfer */}
        <div
          data-testid="status-gift-card"
          className={`rounded-2xl p-4 border transition-colors ${
            giftDone
              ? 'bg-[#a3e635]/[0.07] border-[#a3e635]/35'
              : giftBusy
                ? 'bg-[#d4af37]/[0.08] border-[#d4af37]/40'
                : 'bg-[#09090b]/75 border-white/[0.08]'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400">
              <Gift className="w-3.5 h-3.5 text-[#d4af37] shrink-0" aria-hidden="true" />
              <span>Отправка подарка</span>
            </span>
            {giftDone ? (
              <CheckCircle2 className="w-4 h-4 text-[#a3e635] shrink-0" aria-hidden="true" />
            ) : giftBusy ? (
              <Loader2 className="w-4 h-4 text-[#d4af37] animate-spin shrink-0" aria-hidden="true" />
            ) : (
              <Clock className="w-4 h-4 text-zinc-500 shrink-0" aria-hidden="true" />
            )}
          </div>
          <p
            data-testid="status-gift-text"
            className={`mt-2 text-xs sm:text-sm font-semibold leading-snug ${
              giftDone
                ? 'text-[#d9f99d]'
                : giftBusy
                  ? 'text-[#f8e6a0]'
                  : 'text-zinc-200'
            }`}
          >
            {getGiftStatusLabel(offer.giftTransferStatus, offer.receiverUsername)}
          </p>
        </div>
      </div>

      {/* Stage 3: Final Payout Banner (shown when payout is in progress or complete) */}
      {(payoutBusy || payoutDone) && (
        <div
          data-testid="status-payout-banner"
          className={`rounded-xl px-4 py-3 border flex items-center justify-between gap-3 text-xs sm:text-sm font-medium ${
            payoutDone
              ? 'bg-[#a3e635]/12 border-[#a3e635]/35 text-[#d9f99d]'
              : 'bg-[#d4af37]/12 border-[#d4af37]/35 text-[#f8e6a0]'
          }`}
        >
          <span className="inline-flex items-center gap-2">
            {payoutDone ? (
              <CheckCircle2 className="w-4 h-4 text-[#a3e635] shrink-0" aria-hidden="true" />
            ) : (
              <Loader2 className="w-4 h-4 text-[#d4af37] animate-spin shrink-0" aria-hidden="true" />
            )}
            <span>{getPayoutStatusLabel(offer.payoutStatus)}</span>
          </span>
        </div>
      )}
    </div>
  );
}
