-- STAGED ONLY. Apply after v0.5 to a DEVELOPMENT database first.
-- Existing rows/passwords/memberships are preserved. No production SQL was run.
BEGIN;
-- Facebook identities can have no email, and never receive an invented local password.
ALTER TABLE owner_users ALTER COLUMN email DROP NOT NULL;
ALTER TABLE owner_users ALTER COLUMN password_hash DROP NOT NULL;
CREATE TABLE IF NOT EXISTS owner_oauth_identities (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 owner_user_id UUID NOT NULL REFERENCES owner_users(id) ON DELETE CASCADE,
 provider TEXT NOT NULL CHECK(provider='facebook'),
 provider_subject TEXT NOT NULL CHECK(provider_subject ~ '^[0-9]{1,40}$'),
 revoked_at TIMESTAMPTZ,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 last_login_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(provider,provider_subject), UNIQUE(owner_user_id,provider)
);
CREATE TABLE IF NOT EXISTS facebook_oauth_transactions (
 state_hash TEXT PRIMARY KEY,
 browser_hash TEXT NOT NULL,
 intent TEXT NOT NULL CHECK(intent IN ('login','pages','link')),
 owner_user_id UUID REFERENCES owner_users(id) ON DELETE CASCADE,
 owner_token_version INTEGER,
 source_hint TEXT NOT NULL DEFAULT '',
 expires_at TIMESTAMPTZ NOT NULL DEFAULT now()+interval '10 minutes'
);
CREATE INDEX IF NOT EXISTS facebook_oauth_expiry ON facebook_oauth_transactions(expires_at);
CREATE TABLE IF NOT EXISTS facebook_deauth_receipts (
 event_hash TEXT PRIMARY KEY,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS owner_facebook_connections (
 owner_user_id UUID PRIMARY KEY REFERENCES owner_users(id) ON DELETE CASCADE,
 identity_id UUID NOT NULL REFERENCES owner_oauth_identities(id) ON DELETE CASCADE,
 user_token_encrypted TEXT NOT NULL,
 expires_at TIMESTAMPTZ NOT NULL,
 connected_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS owner_facebook_pages (
 owner_user_id UUID NOT NULL REFERENCES owner_facebook_connections(owner_user_id) ON DELETE CASCADE,
 page_id TEXT NOT NULL CHECK(page_id ~ '^[0-9]{1,40}$'),
 name TEXT NOT NULL,
 category TEXT NOT NULL DEFAULT '',
 page_token_encrypted TEXT NOT NULL,
 expires_at TIMESTAMPTZ NOT NULL,
 PRIMARY KEY(owner_user_id,page_id)
);
ALTER TABLE preview_sessions ADD COLUMN IF NOT EXISTS owner_user_id UUID REFERENCES owner_users(id) ON DELETE CASCADE;
ALTER TABLE preview_sessions ADD COLUMN IF NOT EXISTS facebook_page_id TEXT;
ALTER TABLE preview_sessions ADD COLUMN IF NOT EXISTS workspace_business_id UUID REFERENCES businesses(id) ON DELETE SET NULL;
COMMIT;
