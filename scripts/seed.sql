-- ============================================
-- Wallet Service - Database Seed Script
-- ============================================
-- This script initializes the database with:
--   1. Asset types (Gold Coins, Diamonds, Loyalty Points)
--   2. System accounts (Treasury, Revenue)
--   3. User accounts with initial balances
-- ============================================

-- Create extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================
-- 1. SCHEMA
-- ============================================

CREATE TABLE IF NOT EXISTS asset_types (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    name VARCHAR(100) NOT NULL UNIQUE,
    symbol VARCHAR(20) NOT NULL UNIQUE,
    description TEXT,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    username VARCHAR(100) NOT NULL UNIQUE,
    email VARCHAR(255) NOT NULL UNIQUE,
    is_system BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS wallets (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    user_id UUID NOT NULL REFERENCES users(id),
    asset_type_id UUID NOT NULL REFERENCES asset_types(id),
    balance NUMERIC(20, 4) NOT NULL DEFAULT 0 CHECK (balance >= 0),
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
    UNIQUE(user_id, asset_type_id)
);

CREATE TABLE IF NOT EXISTS transactions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    idempotency_key VARCHAR(255) NOT NULL UNIQUE,
    type VARCHAR(50) NOT NULL CHECK (type IN ('topup', 'bonus', 'spend')),
    status VARCHAR(20) NOT NULL DEFAULT 'completed' CHECK (status IN ('pending', 'completed', 'failed')),
    amount NUMERIC(20, 4) NOT NULL CHECK (amount > 0),
    description TEXT,
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ledger_entries (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    transaction_id UUID NOT NULL REFERENCES transactions(id),
    wallet_id UUID NOT NULL REFERENCES wallets(id),
    entry_type VARCHAR(10) NOT NULL CHECK (entry_type IN ('debit', 'credit')),
    amount NUMERIC(20, 4) NOT NULL CHECK (amount > 0),
    balance_after NUMERIC(20, 4) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX IF NOT EXISTS idx_wallets_user_id ON wallets(user_id);
CREATE INDEX IF NOT EXISTS idx_wallets_asset_type_id ON wallets(asset_type_id);
CREATE INDEX IF NOT EXISTS idx_ledger_transaction_id ON ledger_entries(transaction_id);
CREATE INDEX IF NOT EXISTS idx_ledger_wallet_id ON ledger_entries(wallet_id);
CREATE INDEX IF NOT EXISTS idx_transactions_idempotency ON transactions(idempotency_key);
CREATE INDEX IF NOT EXISTS idx_transactions_type ON transactions(type);

-- ============================================
-- 2. SEED DATA
-- ============================================

-- Asset Types
INSERT INTO asset_types (id, name, symbol, description) VALUES
    ('a0000000-0000-0000-0000-000000000001', 'Gold Coins', 'GC', 'Primary in-game currency for purchases'),
    ('a0000000-0000-0000-0000-000000000002', 'Diamonds', 'DM', 'Premium currency for special items'),
    ('a0000000-0000-0000-0000-000000000003', 'Loyalty Points', 'LP', 'Reward points earned through activities')
ON CONFLICT (id) DO NOTHING;

-- System Accounts
INSERT INTO users (id, username, email, is_system) VALUES
    ('00000000-0000-0000-0000-000000000001', 'treasury', 'treasury@system.internal', TRUE),
    ('00000000-0000-0000-0000-000000000002', 'revenue', 'revenue@system.internal', TRUE)
ON CONFLICT (id) DO NOTHING;

-- User Accounts
INSERT INTO users (id, username, email, is_system) VALUES
    ('u0000000-0000-0000-0000-000000000001', 'alice', 'alice@example.com', FALSE),
    ('u0000000-0000-0000-0000-000000000002', 'bob', 'bob@example.com', FALSE)
ON CONFLICT (id) DO NOTHING;

-- System Wallets (Treasury - large balance to distribute from)
INSERT INTO wallets (id, user_id, asset_type_id, balance) VALUES
    ('w0000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 1000000),
    ('w0000000-0000-0000-0000-000000000002', '00000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000002', 1000000),
    ('w0000000-0000-0000-0000-000000000003', '00000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000003', 1000000)
ON CONFLICT (user_id, asset_type_id) DO NOTHING;

-- System Wallets (Revenue - starts at 0, receives spends)
INSERT INTO wallets (id, user_id, asset_type_id, balance) VALUES
    ('w0000000-0000-0000-0000-000000000004', '00000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001', 0),
    ('w0000000-0000-0000-0000-000000000005', '00000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000002', 0),
    ('w0000000-0000-0000-0000-000000000006', '00000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000003', 0)
ON CONFLICT (user_id, asset_type_id) DO NOTHING;

-- Alice's Wallets (initial balances)
INSERT INTO wallets (id, user_id, asset_type_id, balance) VALUES
    ('w0000000-0000-0000-0000-000000000007', 'u0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000001', 1000),
    ('w0000000-0000-0000-0000-000000000008', 'u0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000002', 50),
    ('w0000000-0000-0000-0000-000000000009', 'u0000000-0000-0000-0000-000000000001', 'a0000000-0000-0000-0000-000000000003', 200)
ON CONFLICT (user_id, asset_type_id) DO NOTHING;

-- Bob's Wallets (initial balances)
INSERT INTO wallets (id, user_id, asset_type_id, balance) VALUES
    ('w0000000-0000-0000-0000-000000000010', 'u0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000001', 500),
    ('w0000000-0000-0000-0000-000000000011', 'u0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000002', 25),
    ('w0000000-0000-0000-0000-000000000012', 'u0000000-0000-0000-0000-000000000002', 'a0000000-0000-0000-0000-000000000003', 100)
ON CONFLICT (user_id, asset_type_id) DO NOTHING;

-- ============================================
-- Seed complete!
-- ============================================
-- Users:
--   Alice: 1000 GC, 50 DM, 200 LP
--   Bob:   500 GC, 25 DM, 100 LP
-- System:
--   Treasury: 1,000,000 of each asset
--   Revenue:  0 of each asset
-- ============================================
