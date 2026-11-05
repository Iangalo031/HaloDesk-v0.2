-- HaloDesk v0.2 NON-DESTRUCTIVE upgrade. Run once against your existing v0.1 Neon DB.
-- Safe to re-run. Does not drop or modify any existing v0.1 data.
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE TABLE IF NOT EXISTS owner_users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  force_password_change BOOLEAN NOT NULL DEFAULT true,
  token_version INTEGER NOT NULL DEFAULT 1,
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT owner_users_normalized_email CHECK (email=lower(btrim(email))),
  CONSTRAINT owner_users_name_not_blank CHECK (length(btrim(display_name))>=2)
);
CREATE TABLE IF NOT EXISTS business_memberships (
  owner_user_id UUID NOT NULL REFERENCES owner_users(id) ON DELETE CASCADE,
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'owner' CHECK (role IN ('owner')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (owner_user_id,business_id)
);
CREATE INDEX IF NOT EXISTS business_memberships_business_idx ON business_memberships(business_id);
