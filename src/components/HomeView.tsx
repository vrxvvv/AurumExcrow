import {
  ArrowRight,
  CheckCircle2,
  Clock,
  CreditCard,
  Link2,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import {
  calculateRubAmount,
  formatRubAmount,
  formatTonAmount,
  getPaymentMethodLabel,
  parseOfferLinkInput,
  type EscrowOffer,
  type OfferRole,
} from '../lib/escrowEngine';
import { GiftArtwork } from './GiftArtwork';

interface HomeViewProps {
  offers: EscrowOffer[];
  onOpenOffer: (offerId: string, role: OfferRole) => void;
}

export function HomeView({ offers, onOpenOffer }: HomeViewProps) {
  const [linkInput, setLinkInput] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const parsed = parseOfferLinkInput(linkInput);
    if (!parsed) {
      setErrorMsg('Вставьте ссылку вида ?offer_id=123&role=seller или введите номер оффера.');
      return;
    }
    setErrorMsg(null);
    onOpenOffer(parsed.offerId, parsed.role ?? 'seller');
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start animate-fade-in-up">
      {/* Left Column: Manual Offer Link Entry + Active Offers */}
      <div className="lg:col-span-7 space-y-6 min-w-0">
        <section className="glass-card-gold rounded-3xl p-6 sm:p-7 space-y-5">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-xs font-medium text-[#d4af37]">
              <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Защищённый P2P Escrow для NFT-подарков Telegram</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-50 text-balance">
              Перейдите к сделке по ссылке или номеру оффера
            </h1>
            <p className="text-sm text-zinc-400 leading-relaxed">
              Вставьте персональную ссылку покупателя или продавца, чтобы отслеживать статус перевода криптовалюты и передачи NFT-подарка в реальном времени.
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3" noValidate>
            <div>
              <label htmlFor="offer-link-input" className="block text-xs font-medium text-zinc-300 mb-2">
                Ссылка на предложение или ID оффера
              </label>
              <div className="flex flex-col sm:flex-row gap-2.5">
                <div className="relative flex-1">
                  <Link2
                    className="pointer-events-none w-4 h-4 text-zinc-500 absolute left-3.5 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    id="offer-link-input"
                    type="text"
                    value={linkInput}
                    onChange={(e) => {
                      setLinkInput(e.target.value);
                      setErrorMsg(null);
                    }}
                    placeholder="?offer_id=123&role=buyer или 123"
                    className="w-full min-h-[48px] rounded-xl bg-[#09090b]/85 border border-white/15 focus:border-[#d4af37] focus:outline-none pl-10 pr-4 text-sm font-mono text-zinc-100 placeholder:text-zinc-500 transition-colors"
                  />
                </div>
                <button
                  type="submit"
                  className="min-h-[48px] px-5 py-3 rounded-xl bg-[#d4af37] hover:bg-[#e2be4a] active:scale-[0.99] text-[#09090b] font-semibold text-sm inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f3dc8a]"
                >
                  <span>Открыть оффер</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
              {errorMsg && (
                <p role="alert" className="mt-2 text-xs text-red-300">
                  {errorMsg}
                </p>
              )}
            </div>
          </form>
        </section>

        {/* Active Offers List */}
        <section aria-labelledby="active-offers-heading" className="space-y-3.5">
          <div className="flex items-baseline justify-between gap-2">
            <h2
              id="active-offers-heading"
              className="text-base font-semibold text-zinc-100 tracking-tight"
            >
              Доступные предложения
            </h2>
          </div>

          {offers.length === 0 ? (
            <div className="glass-card rounded-2xl p-6 text-center space-y-1.5">
              <p className="text-sm font-medium text-zinc-200">Активных предложений пока нет</p>
              <p className="text-xs text-zinc-400">
                Вставьте персональную ссылку на оффер выше, чтобы открыть сделку.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {offers.slice(0, 4).map((offer) => {
              const isCard = offer.paymentMethod === 'card';
              const cryptoDone = offer.cryptoTransferStatus === 'confirmed';
              const giftDone = offer.giftTransferStatus === 'confirmed';

              return (
                <div
                  key={offer.offerId}
                  className="glass-card rounded-2xl p-4 hover:border-[#d4af37]/40 transition-all space-y-3.5"
                >
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5 min-w-0">
                      <GiftArtwork gift={offer.gift} size="sm" className="shrink-0" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-xs text-zinc-400">
                          <span className="font-mono text-[#d4af37]">#{offer.offerId}</span>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 truncate">
                            {isCard ? (
                              <CreditCard className="w-3.5 h-3.5 text-zinc-400 shrink-0" aria-hidden="true" />
                            ) : (
                              <Wallet className="w-3.5 h-3.5 text-zinc-400 shrink-0" aria-hidden="true" />
                            )}
                            <span>{getPaymentMethodLabel(offer.paymentMethod)}</span>
                          </span>
                        </div>
                        <p className="mt-0.5 text-sm sm:text-base font-semibold text-zinc-100 truncate">
                          {offer.gift.name} {offer.gift.serial}
                        </p>
                        <p className="text-[11px] font-mono text-zinc-400 truncate">
                          {offer.gift.displayLink}
                        </p>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <p className="text-sm sm:text-base font-bold font-mono text-[#d4af37] tabular-nums whitespace-nowrap">
                        {isCard
                          ? formatRubAmount(calculateRubAmount(offer.priceTon))
                          : formatTonAmount(offer.priceTon)}
                      </p>
                      <p className="text-xs font-mono text-zinc-400 tabular-nums whitespace-nowrap">
                        {isCard
                          ? formatTonAmount(offer.priceTon)
                          : formatRubAmount(calculateRubAmount(offer.priceTon))}
                      </p>
                    </div>
                  </div>

                  {/* Dual Status Strip + Buyer/Seller Open Actions */}
                  <div className="pt-3 border-t border-white/[0.07] flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                      <span
                        className={`inline-flex items-center gap-1 ${
                          cryptoDone ? 'text-[#a3e635]' : 'text-zinc-400'
                        }`}
                      >
                        {cryptoDone ? (
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        ) : (
                          <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        )}
                        <span>{offer.buyerCurrency}: {cryptoDone ? 'подтверждён' : 'ожидание'}</span>
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 ${
                          giftDone ? 'text-[#a3e635]' : 'text-zinc-400'
                        }`}
                      >
                        {giftDone ? (
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        ) : (
                          <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        )}
                        <span>Подарок: {giftDone ? 'получен' : 'ожидание'}</span>
                      </span>
                    </div>

                    <div className="flex items-center">
                      <button
                        type="button"
                        onClick={() => onOpenOffer(offer.offerId, 'seller')}
                        className="min-h-[36px] px-3.5 py-1.5 rounded-lg bg-[#d4af37]/16 hover:bg-[#d4af37]/26 border border-[#d4af37]/40 text-xs font-semibold text-[#f8e6a0] inline-flex items-center gap-1.5 whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d4af37]"
                      >
                        <span>Перейти к сделке</span>
                        <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
            </div>
          )}
        </section>
      </div>

      {/* Right Column: Clean Automated Escrow Protocol Guide */}
      <aside className="lg:col-span-5 glass-card rounded-3xl p-6 space-y-5">
        <div className="pb-4 border-b border-white/[0.07]">
          <h2 className="text-base font-semibold text-zinc-100 tracking-tight">
            Порядок проведения сделки
          </h2>
          <p className="mt-1 text-xs text-zinc-400">
            Автоматизированное двухстороннее подтверждение перевода криптовалюты и передачи NFT-подарка через систему Escrow
          </p>
        </div>

        <ol className="space-y-4">
          <li className="space-y-1">
            <p className="text-xs font-mono text-[#d4af37]">01. Перевод покупателя (TON / GRAM)</p>
            <p className="text-sm font-medium text-zinc-100">Ручной перевод на кошелёк Escrow</p>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Покупатель получает ссылку на перевод и адрес кошелька. После проверки поступления система Escrow фиксирует резервирование средств.
            </p>
          </li>

          <li className="pt-4 border-t border-white/[0.06] space-y-1">
            <p className="text-xs font-mono text-[#d4af37]">02. Ввод реквизитов и ключ TX</p>
            <p className="text-sm font-medium text-zinc-100">Передача подарка в систему Escrow</p>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Продавец указывает кошелёк TON или номер карты, получает индивидуальный ключ и передаёт подарок. Обе стороны видят актуальные статусы.
            </p>
          </li>

          <li className="pt-4 border-t border-white/[0.06] space-y-1">
            <p className="text-xs font-mono text-[#d4af37]">03. Зачисление выплаты</p>
            <p className="text-sm font-medium text-zinc-100">Моментально в TON или 5–10 минут на карту</p>
            <p className="text-xs text-zinc-400 leading-relaxed">
              После подтверждения перевода криптовалюты и получения подарка система Escrow отправляет выплату по указанным реквизитам.
            </p>
          </li>
        </ol>
      </aside>
    </div>
  );
}
