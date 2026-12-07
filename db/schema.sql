BEGIN;

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

DO $$ BEGIN
    CREATE TYPE return_status AS ENUM ('OPEN', 'IN_REVIEW', 'APPROVED', 'REJECTED', 'COMPLETED');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    CREATE TYPE return_reason AS ENUM ('DAMAGED', 'WRONG_ITEM', 'SIZE_ISSUE', 'NOT_AS_DESCRIBED', 'CHANGED_MIND');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    CREATE TYPE resolution_type AS ENUM ('REFUND', 'REPLACEMENT', 'STORE_CREDIT');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE SEQUENCE IF NOT EXISTS return_ref_seq START 1001;

CREATE TABLE IF NOT EXISTS return_requests (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    reference_code  VARCHAR(20) UNIQUE NOT NULL DEFAULT ('RET-' || nextval('return_ref_seq')::text),
    customer_name   VARCHAR(120) NOT NULL,
    customer_email  VARCHAR(255) NOT NULL,
    customer_phone  VARCHAR(40),
    order_id        VARCHAR(64) NOT NULL,
    item_sku        VARCHAR(64) NOT NULL,
    item_name       VARCHAR(200) NOT NULL,
    quantity        INTEGER NOT NULL CHECK (quantity > 0),
    reason          return_reason NOT NULL,
    status          return_status NOT NULL DEFAULT 'OPEN',
    resolution      resolution_type,
    refund_amount   NUMERIC(10, 2),
    deleted_at      TIMESTAMPTZ,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT chk_approval_resolution CHECK (
        (status IN ('APPROVED', 'COMPLETED') AND resolution IS NOT NULL)
        OR (status IN ('OPEN', 'IN_REVIEW', 'REJECTED') AND resolution IS NULL)
    ),

    CONSTRAINT chk_refund_amount CHECK (
        (resolution = 'REFUND' AND refund_amount IS NOT NULL AND refund_amount > 0)
        OR (resolution IS DISTINCT FROM 'REFUND' AND refund_amount IS NULL)
    )
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_one_live_request_per_order_item
    ON return_requests (LOWER(order_id), LOWER(item_sku))
    WHERE status NOT IN ('REJECTED', 'COMPLETED') AND deleted_at IS NULL;

CREATE INDEX IF NOT EXISTS idx_return_requests_active_created
    ON return_requests (created_at DESC) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_return_requests_status_reason
    ON return_requests (status, reason) WHERE deleted_at IS NULL;

CREATE TABLE IF NOT EXISTS request_notes (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    request_id  UUID NOT NULL REFERENCES return_requests(id) ON DELETE RESTRICT,
    author_name VARCHAR(100) NOT NULL DEFAULT 'Support Agent',
    body        TEXT NOT NULL CHECK (length(trim(body)) > 0),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_request_notes_request_id
    ON request_notes (request_id, created_at ASC);

COMMIT;
