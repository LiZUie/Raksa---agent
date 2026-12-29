CREATE TABLE IF NOT EXISTS products (
    id TEXT PRIMARY KEY,
    sku TEXT UNIQUE NOT NULL,
    name TEXT NOT NULL,
    category TEXT NOT NULL,
    unit TEXT NOT NULL DEFAULT 'buah',
    units_per_kg INTEGER NOT NULL DEFAULT 6 CHECK (units_per_kg > 0),
    hpp_idr INTEGER NOT NULL CHECK (hpp_idr > 0),
    normal_price_idr INTEGER NOT NULL CHECK (normal_price_idr > 0),
    active_price_idr INTEGER NOT NULL CHECK (active_price_idr > 0),
    promo_label TEXT,
    is_bundle BOOLEAN NOT NULL DEFAULT FALSE,
    restock_blocked BOOLEAN NOT NULL DEFAULT FALSE,
    min_stock_kg NUMERIC(10, 2) NOT NULL DEFAULT 15.0,
    base_shelf_life_days INTEGER NOT NULL DEFAULT 4,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS inventory_batches (
    id TEXT PRIMARY KEY,
    product_id TEXT NOT NULL REFERENCES products(id) ON DELETE CASCADE,
    batch_code TEXT UNIQUE NOT NULL,
    stock_units INTEGER NOT NULL DEFAULT 0 CHECK (stock_units >= 0),
    stock_kg NUMERIC(10, 2) NOT NULL CHECK (stock_kg >= 0),
    received_at TIMESTAMPTZ NOT NULL,
    freshness_score INTEGER NOT NULL CHECK (freshness_score BETWEEN 0 AND 100),
    freshness_status TEXT NOT NULL CHECK (freshness_status IN ('SEGAR', 'MULAI_LAYU', 'KRITIS')),
    last_scan_image_url TEXT,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS suppliers (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    city TEXT NOT NULL,
    distance_km NUMERIC(6, 1) NOT NULL CHECK (distance_km >= 0),
    commodity_sku TEXT NOT NULL,
    unit_price_idr INTEGER NOT NULL CHECK (unit_price_idr > 0),
    daily_capacity_kg NUMERIC(10, 2) NOT NULL CHECK (daily_capacity_kg > 0),
    reliability_score NUMERIC(3, 2) NOT NULL CHECK (reliability_score BETWEEN 0 AND 1),
    telegram_handle TEXT
);

CREATE TABLE IF NOT EXISTS iot_telemetry (
    id BIGSERIAL PRIMARY KEY,
    zone_name TEXT NOT NULL DEFAULT 'Rak Penyimpanan Utama',
    temperature_c NUMERIC(4, 1) NOT NULL,
    humidity_pct NUMERIC(4, 1) NOT NULL,
    source TEXT NOT NULL DEFAULT 'simulator',
    recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS agent_runs (
    id TEXT PRIMARY KEY,
    batch_id TEXT NOT NULL REFERENCES inventory_batches(id) ON DELETE CASCADE,
    mode TEXT NOT NULL CHECK (mode IN ('NORMAL', 'MODE_GAS', 'MODE_REM')),
    state TEXT NOT NULL CHECK (state IN ('SCANNED', 'ANALYZED', 'NORMAL', 'PENDING_APPROVAL', 'SCHEDULED', 'EXECUTED', 'REJECTED')),
    idempotency_key TEXT UNIQUE,
    trace_steps JSONB NOT NULL DEFAULT '[]'::jsonb,
    proposed_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    discussion_history JSONB NOT NULL DEFAULT '[]'::jsonb,
    final_payload JSONB,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE agent_runs DROP CONSTRAINT IF EXISTS agent_runs_state_check;
ALTER TABLE agent_runs ADD CONSTRAINT agent_runs_state_check
    CHECK (state IN ('SCANNED', 'ANALYZED', 'NORMAL', 'PENDING_APPROVAL', 'SCHEDULED', 'EXECUTED', 'REJECTED'));

CREATE TABLE IF NOT EXISTS audit_logs (
    id BIGSERIAL PRIMARY KEY,
    run_id TEXT REFERENCES agent_runs(id) ON DELETE SET NULL,
    event_type TEXT NOT NULL,
    actor TEXT NOT NULL DEFAULT 'system',
    summary TEXT NOT NULL,
    artifact_pdf_url TEXT,
    telegram_status TEXT,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
