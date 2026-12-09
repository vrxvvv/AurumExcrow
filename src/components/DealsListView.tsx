import { CheckCircle2, Clock, CreditCard, Wallet } from 'lucide-react';
import { useState } from 'react';
import {
  calculateRubAmount,
  filterOffers,
  formatRubAmount,
  formatTonAmount,
  getCryptoStatusLabel,
  getGiftStatusLabel,
  getPaymentMethodLabel,
  type EscrowOffer,
  type OfferFilter,
  type OfferRole,
} from '../lib/escrowEngine';
import { GiftArtwork } from './GiftArtwork';

interface DealsListViewProps {
  offers: EscrowOffer[];
  onOpenOffer: (offerId: string, role: OfferRole) => void;
}

const FILTER_TABS: { id: OfferFilter; label: string }[] = [
  { id: 'all', label: 'Все' },
  { id: 'active', label: 'Активные' },
  { id: 'completed', label: 'Завершённые' },
];

export function DealsListView({ offers, onOpenOffer }: DealsListViewProps) {
  const [filter, setFilter] = useState<OfferFilter>('all');
  const filtered = filterOffers(offers, filter);

  return (
    <div className="max-w-4xl mx-auto space-y-5 animate-fade-in-up">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-zinc-50 tracking-tight">Мои сделки</h1>
          <p className="text-xs text-zinc-400 mt-0.5">
            Все активные и завершённые предложения Escrow
          </p>
        </div>

        <div
          className="inline-flex items-center gap-1 p-1 rounded-xl bg-white/[0.04] border border-white/[0.08]"
          role="tablist"
          aria-label="Фильтр сделок"
        >
          {FILTER_TABS.map((tab) => {
            const active = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setFilter(tab.id)}
                className={`min-h-[36px] px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#d4af37] text-[#09090b] font-semibold'
                    : 'text-zinc-300 hover:text-zinc-100'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {filtered.length === 0 ? (
        <section className="glass-card rounded-2xl p-8 text-center">
          <p className="text-sm text-zinc-400">В выбранной категории пока нет сделок.</p>
        </section>
      ) : (
        <div className="space-y-3">
          {filtered.map((offer) => {
            const isCard = offer.paymentMethod === 'card';
            const cryptoDone = offer.cryptoTransferStatus === 'confirmed';
            const giftDone = offer.giftTransferStatus === 'confirmed';

            return (
              <article
                key={offer.offerId}
                className="glass-card rounded-2xl p-4 sm:p-5 hover:border-[#d4af37]/40 transition-all space-y-3.5"
              >
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-4 min-w-0">
                    <GiftArtwork gift={offer.gift} size="sm" className="shrink-0" />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
                        <span className="font-mono text-[#d4af37]">#{offer.offerId}</span>
                        <span className="text-zinc-600" aria-hidden="true">·</span>
                        <span className="font-mono text-zinc-400 truncate">
                          {offer.gift.displayLink}
                        </span>
                      </div>

                      <p className="mt-0.5 text-sm sm:text-base font-semibold text-zinc-100 truncate">
                        {offer.gift.name} {offer.gift.serial}
                      </p>
                      <p className="mt-0.5 text-xs text-zinc-400 inline-flex items-center gap-1.5">
                        {isCard ? (
                          <CreditCard className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        ) : (
                          <Wallet className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        )}
                        <span>{getPaymentMethodLabel(offer.paymentMethod)}</span>
                        {offer.escrowKey && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono text-[#f3dc8a]">{offer.escrowKey}</span>
                          </>
                        )}
                      </p>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <p className="text-sm sm:text-base font-bold font-mono text-[#d4af37] tabular-nums whitespace-nowrap">
                      {isCard
                        ? formatRubAmount(calculateRubAmount(offer.priceTon))
                        : formatTonAmount(offer.priceTon)}
                    </p>
                    <p className="text-xs font-mono text-zinc-500 tabular-nums">
                      {offer.updatedAt}
                    </p>
                  </div>
                </div>

                {/* Live Dual Status + Role Open Buttons */}
                <div className="pt-3 border-t border-white/[0.07] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1 text-xs">
                    <p className={`inline-flex items-center gap-1.5 ${cryptoDone ? 'text-[#a3e635]' : 'text-zinc-300'}`}>
                      {cryptoDone ? (
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      ) : (
                        <Clock className="w-3.5 h-3.5 text-[#d4af37] shrink-0" aria-hidden="true" />
                      )}
                      <span>{getCryptoStatusLabel(offer.cryptoTransferStatus)}</span>
                    </p>
                    <p className={`flex items-center gap-1.5 ${giftDone ? 'text-[#a3e635]' : 'text-zinc-400'}`}>
                      {giftDone ? (
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      ) : (
                        <Clock className="w-3.5 h-3.5 text-zinc-500 shrink-0" aria-hidden="true" />
                      )}
                      <span>{getGiftStatusLabel(offer.giftTransferStatus, offer.receiverUsername)}</span>
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onOpenOffer(offer.offerId, 'buyer')}
                      className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.11] border border-white/10 text-xs font-medium text-zinc-100 whitespace-nowrap transition-colors"
                    >
                      Экран покупателя
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenOffer(offer.offerId, 'seller')}
                      className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-[#d4af37]/16 hover:bg-[#d4af37]/26 border border-[#d4af37]/40 text-xs font-semibold text-[#f8e6a0] whitespace-nowrap transition-colors"
                    >
                      Экран продавца
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
