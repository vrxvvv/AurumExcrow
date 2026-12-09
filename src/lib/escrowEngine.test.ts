import test from 'node:test';
import assert from 'node:assert/strict';
import {
  adminDeleteOffer,
  adminResetOffer,
  adminSetCryptoStatus,
  adminSetGiftStatus,
  adminSetPayoutStatus,
  beginAdminConfirmCrypto,
  beginAdminConfirmGift,
  beginAdminSendFunds,
  buildBuyerPaymentLink,
  buildOfferShareUrl,
  buyerMarkCryptoPaid,
  calculateCardNetRub,
  createAdminOffer,
  createInitialState,
  DEFAULT_ESCROW_WALLETS,
  DEFAULT_RECEIVER_USERNAME,
  filterOffers,
  finishAdminConfirmCrypto,
  finishAdminConfirmGift,
  finishAdminSendFunds,
  getActiveOffer,
  normalizeReceiverUsername,
  openOfferWithRole,
  parseOfferLinkInput,
  parseTelegramGiftLink,
  sellerConfirmOffer,
  sellerMarkGiftSent,
  validateAdminOfferInput,
  validateSellerPayoutDetails,
} from './escrowEngine';

function makeSeededRand(seed = 42): () => number {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

test('parseTelegramGiftLink parses valid t.me gift URLs and rejects invalid URLs', () => {
  const ok = parseTelegramGiftLink('https://t.me/nft/PlushPepe-1234');
  assert.equal(ok.valid, true);
  assert.equal(ok.gift?.name, 'Plush Pepe');
  assert.equal(ok.gift?.serial, '#1234');
  assert.equal(ok.gift?.displayLink, 't.me/nft/PlushPepe-1234');

  const noProto = parseTelegramGiftLink('t.me/nft/DurovCap-77');
  assert.equal(noProto.valid, true);
  assert.equal(noProto.gift?.name, 'Durov Cap');
  assert.equal(noProto.gift?.serial, '#77');

  const nonTg = parseTelegramGiftLink('https://example.com/nft/test');
  assert.equal(nonTg.valid, false);

  const empty = parseTelegramGiftLink('   ');
  assert.equal(empty.valid, false);
});

test('parseOfferLinkInput extracts offer_id and role for buyer/seller links', () => {
  assert.deepEqual(
    parseOfferLinkInput('https://app.test/?offer_id=48291&role=buyer'),
    { offerId: '48291', role: 'buyer' },
  );
  assert.deepEqual(
    parseOfferLinkInput('?offer_id=48291&role=seller'),
    { offerId: '48291', role: 'seller' },
  );
  assert.deepEqual(parseOfferLinkInput('123'), { offerId: '123' });
  assert.equal(parseOfferLinkInput(''), null);
});

test('newly created offer starts with unconfirmed crypto and gift statuses', () => {
  const rand = makeSeededRand(7);
  const state0 = createInitialState();
  const validated = validateAdminOfferInput({
    giftLinkRaw: 'https://t.me/nft/PlushPepe-404',
    priceTonRaw: '1000',
    escrowWalletRaw: DEFAULT_ESCROW_WALLETS.TON,
    receiverUsernameRaw: 'aurum_drop_bot',
  });
  assert.equal(validated.valid, true);
  assert.equal(validated.receiverUsername, '@aurum_drop_bot');
  assert.equal(normalizeReceiverUsername('https://t.me/my_vault').username, '@my_vault');
  assert.equal(normalizeReceiverUsername('bad user!').valid, false);

  const { state, offer } = createAdminOffer(
    state0,
    {
      gift: validated.gift!,
      priceTon: validated.priceTon,
      buyerCurrency: 'TON',
      escrowWalletAddress: validated.escrowWallet,
      receiverUsername: validated.receiverUsername,
      paymentMethod: 'card',
    },
    '00:50:00',
    rand,
  );

  // Neither crypto transfer nor gift transfer is confirmed upon creation
  assert.equal(offer.cryptoTransferStatus, 'pending');
  assert.equal(offer.giftTransferStatus, 'pending');
  assert.equal(offer.payoutStatus, 'pending');
  assert.equal(offer.receiverUsername, '@aurum_drop_bot');
  assert.match(buildBuyerPaymentLink(offer), /^ton:\/\/transfer\//);
  assert.equal(
    buildOfferShareUrl(offer.offerId, 'buyer', 'https://escrow.app'),
    `https://escrow.app/?offer_id=${offer.offerId}&role=buyer`,
  );
  assert.equal(getActiveOffer(state)?.offerId, offer.offerId);
});

test('full dual-party lifecycle: buyer pays -> admin confirms crypto -> seller sends gift -> admin confirms gift -> payout', () => {
  const rand = makeSeededRand(99);
  let state = createInitialState();
  const gift = parseTelegramGiftLink('https://t.me/nft/PlushPepe-404').gift!;

  const created = createAdminOffer(
    state,
    {
      gift,
      priceTon: 1000,
      buyerCurrency: 'GRAM',
      escrowWalletAddress: DEFAULT_ESCROW_WALLETS.GRAM,
      receiverUsername: DEFAULT_RECEIVER_USERNAME,
      paymentMethod: 'card',
    },
    '01:00:00',
    rand,
  );
  state = created.state;
  const offerId = created.offer.offerId;

  // Buyer opens buyer link and marks payment sent
  state = openOfferWithRole(state, offerId, 'buyer', '01:01:00');
  assert.equal(state.activeRole, 'buyer');
  state = buyerMarkCryptoPaid(state, offerId, '01:01:30', rand);
  assert.equal(getActiveOffer(state)?.cryptoTransferStatus, 'buyer_marked_paid');
  assert.equal(state.notifications[0].actor, 'buyer');

  // Admin confirms crypto transfer
  state = beginAdminConfirmCrypto(state, offerId);
  assert.equal(getActiveOffer(state)?.cryptoTransferStatus, 'verifying');
  state = finishAdminConfirmCrypto(state, offerId, '01:02:00');
  assert.equal(getActiveOffer(state)?.cryptoTransferStatus, 'confirmed');

  // Seller opens seller link, enters bank card, confirms & marks sent
  state = openOfferWithRole(state, offerId, 'seller', '01:03:00');
  assert.equal(state.activeRole, 'seller');
  assert.equal(validateSellerPayoutDetails('2200 7004 8812 3490', 'card').valid, true);
  assert.equal(calculateCardNetRub(1000).netRub, 85500);

  const confirmed = sellerConfirmOffer(state, offerId, '2200 7004 8812 3490', '01:03:20', rand);
  state = confirmed.state;
  assert.match(confirmed.key ?? '', /^TX-[A-Z2-9]{4}$/);
  assert.equal(getActiveOffer(state)?.giftTransferStatus, 'awaiting_gift');

  state = sellerMarkGiftSent(state, offerId, '01:04:00', rand);
  assert.equal(getActiveOffer(state)?.giftTransferStatus, 'seller_marked_sent');

  // Admin confirms gift transfer & sends payout
  state = beginAdminConfirmGift(state, offerId);
  assert.equal(getActiveOffer(state)?.giftTransferStatus, 'verifying');
  state = finishAdminConfirmGift(state, offerId, '01:04:30');
  assert.equal(getActiveOffer(state)?.giftTransferStatus, 'confirmed');

  state = beginAdminSendFunds(state, offerId);
  assert.equal(getActiveOffer(state)?.payoutStatus, 'sending');
  state = finishAdminSendFunds(state, offerId, '01:05:00');
  assert.equal(getActiveOffer(state)?.payoutStatus, 'completed');

  assert.equal(filterOffers(state.offers, 'completed').length, 1);
});

test('per-deal admin management isolates status changes, resets, and deletion to the selected deal', () => {
  let state = createInitialState();
  // Seeded offers are '123' and '742'
  state = adminSetCryptoStatus(state, '742', 'confirmed', '02:00:00');
  state = adminSetGiftStatus(state, '742', 'confirmed', '02:00:05');
  state = adminSetPayoutStatus(state, '742', 'completed', '02:00:10');

  const offer123 = state.offers.find((o) => o.offerId === '123')!;
  const offer742 = state.offers.find((o) => o.offerId === '742')!;

  assert.equal(offer742.cryptoTransferStatus, 'confirmed');
  assert.equal(offer742.giftTransferStatus, 'confirmed');
  assert.equal(offer742.payoutStatus, 'completed');
  // Unselected deal '123' remains untouched
  assert.equal(offer123.cryptoTransferStatus, 'pending');
  assert.equal(offer123.giftTransferStatus, 'pending');

  // Resetting '742' restores pending statuses and clears payout details
  state = adminResetOffer(state, '742', '02:01:00');
  const reset742 = state.offers.find((o) => o.offerId === '742')!;
  assert.equal(reset742.cryptoTransferStatus, 'pending');
  assert.equal(reset742.giftTransferStatus, 'pending');
  assert.equal(reset742.payoutStatus, 'pending');

  // Deleting '742' removes only '742'
  state = adminDeleteOffer(state, '742');
  assert.equal(state.offers.some((o) => o.offerId === '742'), false);
  assert.equal(state.offers.some((o) => o.offerId === '123'), true);
});

test('mapOfferRowToModel sanitizes untrusted gift URLs and unknown enums from database rows', async () => {
  const { mapOfferRowToModel, isSupabaseConfigured } = await import('./supabaseStore');
  assert.equal(isSupabaseConfigured(), false);

  const mapped = mapOfferRowToModel({
    offer_id: '999',
    gift_url: 'javascript:alert(1)',
    gift_display_link: 'evil',
    gift_name: 'Injected',
    gift_serial: '#1',
    gift_collection: 'Test',
    price_ton: '500',
    buyer_currency: 'INVALID',
    escrow_wallet_address: '',
    receiver_username: 'bad user!',
    payment_method: 'unknown',
    crypto_transfer_status: 'hacked',
    gift_transfer_status: 'hacked',
    payout_status: 'hacked',
    seller_payout_details: '',
    escrow_key: null,
    key_copied: false,
    created_at: '2026-12-08T10:00:00Z',
    updated_at: '2026-12-08T10:00:00Z',
  });

  assert.match(mapped.gift.url, /^https:\/\/t\.me\//);
  assert.equal(mapped.buyerCurrency, 'TON');
  assert.equal(mapped.paymentMethod, 'crypto');
  assert.equal(mapped.cryptoTransferStatus, 'pending');
  assert.equal(mapped.giftTransferStatus, 'pending');
  assert.equal(mapped.payoutStatus, 'pending');
  assert.equal(mapped.receiverUsername, DEFAULT_RECEIVER_USERNAME);
});
