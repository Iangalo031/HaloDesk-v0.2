-- HaloDesk v0.4: Apply AFTER db/migrate-v0.3.sql on the SAME Neon database.
-- All migrations are additive; existing owner accounts, appointments and chats are preserved.
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS business_faqs (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
 question TEXT NOT NULL CHECK(length(question) BETWEEN 4 AND 250),
 answer TEXT NOT NULL CHECK(length(answer) BETWEEN 2 AND 1500),
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE (business_id, question)
);
CREATE INDEX IF NOT EXISTS business_faqs_by_business ON business_faqs(business_id);
CREATE INDEX IF NOT EXISTS business_faqs_search ON business_faqs USING GIN (to_tsvector('simple',question || ' ' || answer));

CREATE TABLE IF NOT EXISTS owner_notification_preferences (
 owner_user_id UUID NOT NULL,
 business_id UUID NOT NULL,
 booking_created BOOLEAN NOT NULL DEFAULT false,
 booking_cancelled BOOLEAN NOT NULL DEFAULT false,
 booking_rescheduled BOOLEAN NOT NULL DEFAULT false,
 new_conversation BOOLEAN NOT NULL DEFAULT false,
 human_takeover BOOLEAN NOT NULL DEFAULT false,
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 PRIMARY KEY(owner_user_id,business_id),
 FOREIGN KEY (owner_user_id,business_id) REFERENCES business_memberships(owner_user_id,business_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS chat_notification_claims (
 business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
 session_id UUID NOT NULL,
 notified_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 PRIMARY KEY(business_id,session_id)
);

CREATE TABLE IF NOT EXISTS owner_conversation_reads (
 owner_user_id UUID NOT NULL,
 business_id UUID NOT NULL,
 session_id UUID NOT NULL,
 last_seen_id BIGINT NOT NULL DEFAULT 0,
 seen_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 PRIMARY KEY(owner_user_id,business_id,session_id),
 FOREIGN KEY(owner_user_id,business_id) REFERENCES business_memberships(owner_user_id,business_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS import_jobs (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
 owner_user_id UUID NOT NULL REFERENCES owner_users(id),
 filename TEXT NOT NULL CHECK(length(filename) <= 150),
 status TEXT NOT NULL DEFAULT 'review' CHECK(status IN ('review','applying','applied','failed')),
 draft JSONB NOT NULL DEFAULT '{}'::jsonb,
 questions JSONB NOT NULL DEFAULT '[]'::jsonb,
 answers JSONB NOT NULL DEFAULT '{}'::jsonb,
 report JSONB NOT NULL DEFAULT '{}'::jsonb,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 applied_at TIMESTAMPTZ,
 FOREIGN KEY(owner_user_id,business_id) REFERENCES business_memberships(owner_user_id,business_id)
);
CREATE INDEX IF NOT EXISTS import_jobs_by_business ON import_jobs(business_id,created_at DESC);
