-- Apply after v0.6. Existing owner identities and memberships are preserved.
BEGIN;
ALTER TABLE owner_oauth_identities
  DROP CONSTRAINT IF EXISTS owner_oauth_identities_provider_check,
  DROP CONSTRAINT IF EXISTS owner_oauth_identities_provider_subject_check;
ALTER TABLE owner_oauth_identities
  ADD CONSTRAINT owner_oauth_identities_provider_check CHECK (provider IN ('facebook', 'google')),
  ADD CONSTRAINT owner_oauth_identities_provider_subject_check CHECK (
    (provider = 'facebook' AND provider_subject ~ '^[0-9]{1,40}$')
    OR (provider = 'google' AND provider_subject ~ '^[!-~]{1,255}$')
  );

CREATE TABLE IF NOT EXISTS google_oauth_transactions (
  state_hash TEXT PRIMARY KEY,
  browser_hash TEXT NOT NULL,
  verifier TEXT NOT NULL,
  nonce TEXT NOT NULL,
  owner_user_id UUID REFERENCES owner_users(id) ON DELETE CASCADE,
  owner_token_version INTEGER,
  expires_at TIMESTAMPTZ NOT NULL DEFAULT now() + interval '10 minutes'
);
CREATE INDEX IF NOT EXISTS google_oauth_expiry ON google_oauth_transactions(expires_at);
COMMIT;
