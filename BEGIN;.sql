BEGIN;

-- ==========================================
-- ENUMERACIONES
-- ==========================================

CREATE TYPE transaction_type AS ENUM (
    'INCOME',
    'EXPENSE',
    'TRANSFER'
);

CREATE TYPE category_type AS ENUM (
    'INCOME',
    'EXPENSE'
);

-- ==========================================
-- USERS
-- ==========================================

CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    email VARCHAR(255) NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    name VARCHAR(100),
    base_currency VARCHAR(3) NOT NULL DEFAULT 'EUR',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ==========================================
-- SESSIONS
-- ==========================================

CREATE TABLE sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id)
        ON DELETE CASCADE,
    token_hash TEXT NOT NULL UNIQUE,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ==========================================
-- ACCOUNTS
-- ==========================================

CREATE TABLE accounts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id),
    name VARCHAR(100) NOT NULL,
    type VARCHAR(30) NOT NULL,
    currency VARCHAR(3) NOT NULL DEFAULT 'EUR',
    icon VARCHAR(100),
    initial_balance NUMERIC(24,8) NOT NULL DEFAULT 0,
    initial_balance_date DATE NOT NULL DEFAULT CURRENT_DATE,
    is_archived BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    UNIQUE (user_id, id)
);

-- ==========================================
-- CATEGORIES
-- ==========================================

CREATE TABLE categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id),
    name VARCHAR(100) NOT NULL,
    type category_type NOT NULL,
    icon VARCHAR(100),
    color VARCHAR(7),

    UNIQUE (user_id, id),
    UNIQUE (user_id, name, type)
);

-- ==========================================
-- TRANSACTIONS
-- ==========================================

CREATE TABLE transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id),
    type transaction_type NOT NULL,
    amount NUMERIC(24,8) NOT NULL CHECK (
        amount > 0 AND amount <> 'NaN'::numeric
    ),
    source_account_id UUID,
    target_account_id UUID,
    category_id UUID,
    description TEXT,
    date DATE NOT NULL DEFAULT CURRENT_DATE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    FOREIGN KEY (user_id, source_account_id)
        REFERENCES accounts(user_id, id),

    FOREIGN KEY (user_id, target_account_id)
        REFERENCES accounts(user_id, id),

    FOREIGN KEY (user_id, category_id)
        REFERENCES categories(user_id, id),

    CONSTRAINT valid_transaction CHECK (
        (
            type = 'INCOME'
            AND source_account_id IS NULL
            AND target_account_id IS NOT NULL
        )
        OR
        (
            type = 'EXPENSE'
            AND source_account_id IS NOT NULL
            AND target_account_id IS NULL
        )
        OR
        (
            type = 'TRANSFER'
            AND source_account_id IS NOT NULL
            AND target_account_id IS NOT NULL
            AND source_account_id <> target_account_id
            AND category_id IS NULL
        )
    )
);

-- ==========================================
-- BUDGETS
-- ==========================================

CREATE TABLE budgets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id),
    category_id UUID NOT NULL,
    month DATE NOT NULL,
    limit_amount NUMERIC(24,8) NOT NULL,

    FOREIGN KEY (user_id, category_id)
        REFERENCES categories(user_id, id),

    CHECK (
        limit_amount >= 0
        AND limit_amount <> 'NaN'::numeric
    ),

    CHECK (EXTRACT(DAY FROM month) = 1),

    UNIQUE (user_id, category_id, month)
);

-- ==========================================
-- SAVINGS GOALS
-- ==========================================

CREATE TABLE savings_goals (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id),
    name VARCHAR(100) NOT NULL,
    target_amount NUMERIC(24,8) NOT NULL,
    target_date DATE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CHECK (
        target_amount > 0
        AND target_amount <> 'NaN'::numeric
    )
);

-- ==========================================
-- INDEXES
-- ==========================================

CREATE INDEX idx_sessions_user
    ON sessions(user_id);

CREATE INDEX idx_sessions_expires
    ON sessions(expires_at);

CREATE INDEX idx_transactions_user_date
    ON transactions(user_id, date DESC);

CREATE INDEX idx_transactions_source
    ON transactions(user_id, source_account_id);

CREATE INDEX idx_transactions_target
    ON transactions(user_id, target_account_id);

CREATE INDEX idx_transactions_category
    ON transactions(user_id, category_id);

CREATE INDEX idx_budgets_user_month
    ON budgets(user_id, month);

CREATE INDEX idx_savings_goals_user
    ON savings_goals(user_id);

COMMIT;
