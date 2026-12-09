-- AurumEscrow — Supabase (PostgreSQL) empty database schema
-- Run this script once in Supabase Dashboard -> SQL Editor

CREATE TABLE IF NOT EXISTS public.escrow_offers (
    offer_id                VARCHAR(32)     PRIMARY KEY,

    -- Telegram NFT gift metadata
    gift_url                TEXT            NOT NULL,
    gift_display_link       TEXT            NOT NULL,
    gift_name               VARCHAR(255)    NOT NULL,
    gift_serial             VARCHAR(64)     NOT NULL,
    gift_collection         VARCHAR(128)    NOT NULL DEFAULT 'Telegram NFT Collectible',

    -- Deal terms & Escrow receiving details
    price_ton               NUMERIC(18, 4)  NOT NULL CHECK (price_ton >= 10),
    buyer_currency          VARCHAR(10)     NOT NULL CHECK (buyer_currency IN ('TON', 'GRAM')),
    escrow_wallet_address   VARCHAR(128)    NOT NULL,
    receiver_username       VARCHAR(64)     NOT NULL,
    payment_method          VARCHAR(16)     NOT NULL CHECK (payment_method IN ('crypto', 'card')),

    -- Dual-party live statuses
    crypto_transfer_status  VARCHAR(32)     NOT NULL DEFAULT 'pending'
                            CHECK (crypto_transfer_status IN ('pending', 'buyer_marked_paid', 'verifying', 'confirmed')),
    gift_transfer_status    VARCHAR(32)     NOT NULL DEFAULT 'pending'
                            CHECK (gift_transfer_status IN ('pending', 'awaiting_gift', 'seller_marked_sent', 'verifying', 'confirmed')),
    payout_status           VARCHAR(16)     NOT NULL DEFAULT 'pending'
                            CHECK (payout_status IN ('pending', 'sending', 'completed')),

    -- Seller payout details & transfer key
    seller_payout_details   VARCHAR(255)    NOT NULL DEFAULT '',
    escrow_key              VARCHAR(16)     UNIQUE,
    key_copied              BOOLEAN         NOT NULL DEFAULT FALSE,

    created_at              TIMESTAMPTZ     NOT NULL DEFAULT NOW(),
    updated_at              TIMESTAMPTZ     NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.admin_notifications (
    id                      TEXT            PRIMARY KEY DEFAULT gen_random_uuid()::text,
    offer_id                VARCHAR(32)     NOT NULL REFERENCES public.escrow_offers(offer_id) ON DELETE CASCADE,
    actor                   VARCHAR(16)     NOT NULL CHECK (actor IN ('buyer', 'seller')),
    title                   VARCHAR(255)    NOT NULL,
    detail                  TEXT            NOT NULL,
    payout_details          VARCHAR(255),
    escrow_key              VARCHAR(16),
    is_read                 BOOLEAN         NOT NULL DEFAULT FALSE,
    created_at              TIMESTAMPTZ     NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.banned_users (
    telegram_user_id        BIGINT          PRIMARY KEY,
    username                VARCHAR(64),
    reason                  TEXT,
    banned_at               TIMESTAMPTZ     NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.system_settings (
    setting_key             VARCHAR(64)     PRIMARY KEY,
    setting_value           TEXT            NOT NULL,
    updated_at              TIMESTAMPTZ     NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_escrow_offers_statuses
    ON public.escrow_offers (payout_status, crypto_transfer_status, gift_transfer_status);

CREATE INDEX IF NOT EXISTS idx_escrow_offers_created_at
    ON public.escrow_offers (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_admin_notifications_offer_id
    ON public.admin_notifications (offer_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_admin_notifications_unread
    ON public.admin_notifications (is_read) WHERE is_read = FALSE;

-- Grant API access for Supabase publishable key (anon/authenticated roles)
-- Tighten these policies once you add server-side Telegram auth verification.
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT ALL ON TABLE public.escrow_offers, public.admin_notifications, public.banned_users, public.system_settings TO anon, authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO anon, authenticated;

ALTER TABLE public.escrow_offers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.admin_notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "escrow_offers_public_access" ON public.escrow_offers;
CREATE POLICY "escrow_offers_public_access"
    ON public.escrow_offers
    FOR ALL
    TO anon, authenticated
    USING (true)
    WITH CHECK (true);

DROP POLICY IF EXISTS "admin_notifications_public_access" ON public.admin_notifications;
CREATE POLICY "admin_notifications_public_access"
    ON public.admin_notifications
    FOR ALL
    TO anon, authenticated
    USING (true)
    WITH CHECK (true);

-- Enable Realtime updates so Buyer, Seller, and Admin screens stay synchronized across devices
DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'escrow_offers'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.escrow_offers;
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_publication_tables
        WHERE pubname = 'supabase_realtime' AND schemaname = 'public' AND tablename = 'admin_notifications'
    ) THEN
        ALTER PUBLICATION supabase_realtime ADD TABLE public.admin_notifications;
    END IF;
END $$;
