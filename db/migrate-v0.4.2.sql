-- HaloDesk v0.4.2. Apply once AFTER migrate-v0.4.sql (v0.4.1 had no DB migration).
-- Additive: no existing conversations, appointments, services or accounts are changed.
CREATE TABLE IF NOT EXISTS service_import_notes (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
 name TEXT NOT NULL CHECK (length(name) BETWEEN 2 AND 90),
 description TEXT NOT NULL DEFAULT '',
 price_mode TEXT NOT NULL DEFAULT 'not_provided' CHECK(price_mode IN ('exact','starts_at','range','upon_assessment','variable','not_provided')),
 price_text TEXT NOT NULL DEFAULT '',
 duration_mode TEXT NOT NULL DEFAULT 'not_provided' CHECK(duration_mode IN ('exact','estimated','range','varies','not_provided')),
 duration_text TEXT NOT NULL DEFAULT '',
 source_job_id UUID REFERENCES import_jobs(id) ON DELETE SET NULL,
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE(business_id,name)
);
ALTER TABLE import_jobs ADD COLUMN IF NOT EXISTS owner_chat JSONB NOT NULL DEFAULT '[]'::jsonb;

-- Learning is opt-in. At activation a cutoff timestamp is recorded, so old chats are NEVER scanned.
CREATE TABLE IF NOT EXISTS learning_settings (
 business_id UUID PRIMARY KEY REFERENCES businesses(id) ON DELETE CASCADE,
 enabled BOOLEAN NOT NULL DEFAULT false,
 enabled_at TIMESTAMPTZ,
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS learning_candidates (
 id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
 business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
 topic_key TEXT NOT NULL CHECK(length(topic_key) BETWEEN 3 AND 100),
 question TEXT NOT NULL CHECK(length(question) BETWEEN 4 AND 250),
 answer TEXT NOT NULL CHECK(length(answer) BETWEEN 2 AND 1500),
 risk TEXT NOT NULL CHECK(risk IN ('low','high')),
 status TEXT NOT NULL DEFAULT 'learning' CHECK(status IN ('learning','review','approved','rejected','conflict')),
 confidence INTEGER NOT NULL DEFAULT 0 CHECK(confidence BETWEEN 0 AND 100),
 evidence_count INTEGER NOT NULL DEFAULT 0,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 UNIQUE (business_id,topic_key,answer)
);
CREATE INDEX IF NOT EXISTS learning_candidates_business ON learning_candidates(business_id,status,updated_at DESC);
CREATE TABLE IF NOT EXISTS learning_evidence (
 candidate_id UUID NOT NULL REFERENCES learning_candidates(id) ON DELETE CASCADE,
 business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
 session_id UUID NOT NULL,
 staff_message_id BIGINT NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
 PRIMARY KEY(candidate_id,session_id),
 UNIQUE(business_id,staff_message_id)
);
CREATE TABLE IF NOT EXISTS learning_audit (
 id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
 candidate_id UUID REFERENCES learning_candidates(id) ON DELETE SET NULL,
 action TEXT NOT NULL,
 actor TEXT NOT NULL,
 detail TEXT NOT NULL DEFAULT '',
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
