-- Apply once after existing migrations. No existing business is opted in automatically.
BEGIN;
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS stock_alerts_enabled BOOLEAN NOT NULL DEFAULT false;
CREATE TABLE IF NOT EXISTS stock_alert_requests (
 id UUID PRIMARY KEY,
 business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
 session_id UUID NOT NULL,
 product TEXT NOT NULL CHECK(char_length(product) BETWEEN 2 AND 120),
 variant TEXT NOT NULL DEFAULT '' CHECK(char_length(variant)<=120),
 email TEXT NOT NULL CHECK(char_length(email)<=254),
 language TEXT NOT NULL DEFAULT 'en' CHECK(language IN ('en','fil')),
 consent_version TEXT NOT NULL DEFAULT 'stock-alert-v1',
 consent_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 expires_at TIMESTAMPTZ NOT NULL DEFAULT now()+interval '30 days',
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','sending','submitted','cancelled','failed','delivery_unknown')),
 claimed_at TIMESTAMPTZ,
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 provider_id TEXT,
 error_code TEXT,
 confirmed_by UUID REFERENCES owner_users(id) ON DELETE SET NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS stock_alert_active_request ON stock_alert_requests(business_id,session_id,product,variant,email) WHERE status IN ('pending','sending','failed','delivery_unknown');
CREATE INDEX IF NOT EXISTS stock_alert_inbox ON stock_alert_requests(business_id,status,consent_at DESC);
COMMIT;
