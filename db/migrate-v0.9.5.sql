-- OAuth onboarding and private, tenant-scoped messaging channels. Apply after v0.9.4.
BEGIN;
CREATE TABLE IF NOT EXISTS owner_trial_workspaces (
  owner_user_id UUID PRIMARY KEY REFERENCES owner_users(id) ON DELETE CASCADE,
  business_id UUID UNIQUE REFERENCES businesses(id) ON DELETE SET NULL DEFERRABLE INITIALLY DEFERRED,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
ALTER TABLE facebook_oauth_transactions ADD COLUMN IF NOT EXISTS business_id UUID REFERENCES businesses(id) ON DELETE CASCADE;
ALTER TABLE facebook_oauth_transactions ADD COLUMN IF NOT EXISTS channel_provider TEXT CHECK(channel_provider IN ('messenger','instagram'));
ALTER TABLE facebook_oauth_transactions DROP CONSTRAINT IF EXISTS facebook_oauth_transactions_intent_check;
ALTER TABLE facebook_oauth_transactions ADD CONSTRAINT facebook_oauth_transactions_intent_check CHECK(intent IN ('login','pages','link','channels'));
ALTER TABLE owner_facebook_connections ADD COLUMN IF NOT EXISTS scopes TEXT[] NOT NULL DEFAULT '{}';

CREATE TABLE IF NOT EXISTS business_channels (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  provider TEXT NOT NULL CHECK(provider IN ('messenger','instagram','whatsapp')),
  external_id TEXT NOT NULL CHECK(external_id ~ '^[0-9]{1,40}$'),
  parent_id TEXT NOT NULL CHECK(parent_id ~ '^[0-9]{1,40}$'),
  display_name TEXT NOT NULL,
  token_encrypted TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  connected_owner_id UUID NOT NULL REFERENCES owner_users(id) ON DELETE CASCADE,
  meta_subject TEXT NOT NULL,
  subscribed BOOLEAN NOT NULL DEFAULT false,
  auto_reply BOOLEAN NOT NULL DEFAULT false,
  connected_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(provider,external_id),
  UNIQUE(business_id,id)
);
CREATE INDEX IF NOT EXISTS business_channels_owner ON business_channels(connected_owner_id);
CREATE TABLE IF NOT EXISTS channel_signup_transactions (
  state_hash TEXT PRIMARY KEY,
  browser_hash TEXT NOT NULL,
  owner_user_id UUID NOT NULL REFERENCES owner_users(id) ON DELETE CASCADE,
  owner_token_version INTEGER NOT NULL,
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  expires_at TIMESTAMPTZ NOT NULL DEFAULT now()+interval '10 minutes'
);
CREATE INDEX IF NOT EXISTS channel_signup_expiry ON channel_signup_transactions(expires_at);
CREATE TABLE IF NOT EXISTS channel_conversations (
  business_id UUID NOT NULL,
  channel_id UUID NOT NULL,
  session_id UUID NOT NULL DEFAULT gen_random_uuid(),
  sender_id TEXT NOT NULL CHECK(sender_id ~ '^[0-9]{1,80}$'),
  last_customer_message_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY(channel_id,sender_id),
  UNIQUE(business_id,session_id),
  FOREIGN KEY(business_id,channel_id) REFERENCES business_channels(business_id,id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS channel_incoming (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL,
  session_id UUID NOT NULL,
  channel_id UUID NOT NULL,
  queue_order BIGINT GENERATED ALWAYS AS IDENTITY,
  external_message_id TEXT NOT NULL CHECK(length(external_message_id) BETWEEN 1 AND 255),
  content TEXT NOT NULL CHECK(length(content) BETWEEN 1 AND 1600),
  text_only BOOLEAN NOT NULL DEFAULT true,
  status TEXT NOT NULL DEFAULT 'queued' CHECK(status IN ('queued','processing','processed','failed')),
  attempts INTEGER NOT NULL DEFAULT 0,
  available_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  started_at TIMESTAMPTZ,
  received_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  customer_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  error TEXT NOT NULL DEFAULT '',
  UNIQUE(channel_id,external_message_id),
  FOREIGN KEY(business_id,session_id) REFERENCES channel_conversations(business_id,session_id) ON DELETE CASCADE,
  FOREIGN KEY(business_id,channel_id) REFERENCES business_channels(business_id,id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS channel_incoming_queue ON channel_incoming(available_at,queue_order) WHERE status='queued';
ALTER TABLE messages ADD COLUMN IF NOT EXISTS channel_event_id UUID;
CREATE UNIQUE INDEX IF NOT EXISTS messages_channel_event ON messages(business_id,session_id,channel_event_id,role) WHERE channel_event_id IS NOT NULL;
CREATE TABLE IF NOT EXISTS channel_outgoing (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL,
  session_id UUID NOT NULL,
  message_id BIGINT NOT NULL UNIQUE REFERENCES messages(id) ON DELETE CASCADE,
  content TEXT NOT NULL CHECK(length(content) BETWEEN 1 AND 4000),
  status TEXT NOT NULL DEFAULT 'queued' CHECK(status IN ('queued','sending','sent','failed','delivery_unknown')),
  provider_message_id TEXT,
  error TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  sent_at TIMESTAMPTZ,
  FOREIGN KEY(business_id,session_id) REFERENCES channel_conversations(business_id,session_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS channel_outgoing_queue ON channel_outgoing(created_at) WHERE status='queued';
CREATE TABLE IF NOT EXISTS channel_worker_lease (
  id INTEGER PRIMARY KEY CHECK(id=1), token UUID NOT NULL, expires_at TIMESTAMPTZ NOT NULL
);
COMMIT;
