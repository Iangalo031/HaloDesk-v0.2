-- STAGED ONLY: apply to a disposable development database after v0.4.2.
-- No production migration has been run. Does not reset existing business data.
BEGIN;
CREATE TABLE IF NOT EXISTS preview_sessions (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 token_hash TEXT NOT NULL UNIQUE,
 draft JSONB NOT NULL,
 sources JSONB NOT NULL DEFAULT '[]'::jsonb,
 excerpt TEXT NOT NULL DEFAULT '',
 reviewed BOOLEAN NOT NULL DEFAULT false,
 revision INTEGER NOT NULL DEFAULT 1,
 messages JSONB NOT NULL DEFAULT '[]'::jsonb,
 requests INTEGER NOT NULL DEFAULT 0,
 busy_until TIMESTAMPTZ,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 expires_at TIMESTAMPTZ NOT NULL DEFAULT now()+interval '1 hour'
);
CREATE INDEX IF NOT EXISTS preview_expiry ON preview_sessions(expires_at);
CREATE TABLE IF NOT EXISTS business_entitlements (
 business_id UUID PRIMARY KEY REFERENCES businesses(id) ON DELETE CASCADE,
 plan TEXT NOT NULL CHECK(plan IN ('free','growth','scale')),
 status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active','trial','suspended')),
 trial_ends_at TIMESTAMPTZ,
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 CHECK(status<>'trial' OR trial_ends_at IS NOT NULL)
);
-- No entitlement rows are inserted for existing businesses: retain legacy quotas.
CREATE TABLE IF NOT EXISTS conversation_allowances (
 business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
 period_start DATE NOT NULL,
 conversations INTEGER NOT NULL DEFAULT 0 CHECK(conversations>=0),
 PRIMARY KEY(business_id,period_start)
);
CREATE TABLE IF NOT EXISTS metered_sessions (
 business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
 session_id UUID NOT NULL,
 period_start DATE NOT NULL,
 PRIMARY KEY(business_id,period_start,session_id),
 FOREIGN KEY(business_id,period_start) REFERENCES conversation_allowances(business_id,period_start)
);
CREATE TABLE IF NOT EXISTS conversation_summaries (
 business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
 session_id UUID NOT NULL,
 through_message_id BIGINT NOT NULL,
 summary JSONB NOT NULL,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 PRIMARY KEY(business_id,session_id)
);
CREATE TABLE IF NOT EXISTS chat_leases (
 business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
 session_id UUID NOT NULL,
 lease_token UUID NOT NULL,
 expires_at TIMESTAMPTZ NOT NULL,
 PRIMARY KEY(business_id,session_id)
);

-- Serializes quota reservations across concurrent requests and server instances.
CREATE OR REPLACE FUNCTION halodesk_claim_conversation(p_business UUID,p_session UUID)
RETURNS BOOLEAN LANGUAGE plpgsql AS $$
DECLARE entitlement business_entitlements%ROWTYPE; period DATE; used INTEGER; quota INTEGER; zone TEXT;
BEGIN
 SELECT * INTO entitlement FROM business_entitlements WHERE business_id=p_business FOR UPDATE;
 IF NOT FOUND THEN RETURN true; END IF; -- Preserve existing legacy businesses.
 IF entitlement.status='suspended' OR (entitlement.status='trial' AND entitlement.trial_ends_at<=now()) THEN RETURN false; END IF;
 SELECT timezone INTO zone FROM businesses WHERE id=p_business;
 period:=CASE WHEN entitlement.status='trial' THEN DATE '1970-01-01' ELSE date_trunc('month',now() AT TIME ZONE zone)::date END;
 quota:=CASE WHEN entitlement.status='trial' OR entitlement.plan='free' THEN 30 WHEN entitlement.plan='growth' THEN 1200 ELSE 5000 END;
 INSERT INTO conversation_allowances(business_id,period_start) VALUES(p_business,period) ON CONFLICT DO NOTHING;
 SELECT conversations INTO used FROM conversation_allowances WHERE business_id=p_business AND period_start=period FOR UPDATE;
 IF EXISTS(SELECT 1 FROM metered_sessions WHERE business_id=p_business AND period_start=period AND session_id=p_session) THEN RETURN true; END IF;
 IF used>=quota THEN RETURN false; END IF;
 INSERT INTO metered_sessions(business_id,period_start,session_id) VALUES(p_business,period,p_session);
 UPDATE conversation_allowances SET conversations=conversations+1 WHERE business_id=p_business AND period_start=period;
 RETURN true;
END $$;

CREATE TABLE IF NOT EXISTS booking_confirmations (
 token_hash TEXT PRIMARY KEY,
 business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
 session_id UUID NOT NULL,
 result JSONB,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE import_jobs ADD COLUMN IF NOT EXISTS revision INTEGER NOT NULL DEFAULT 1;
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS hours_verified BOOLEAN NOT NULL DEFAULT true;
ALTER TABLE business_memberships ADD COLUMN IF NOT EXISTS active BOOLEAN NOT NULL DEFAULT true;
COMMIT;
