-- HaloDesk v0.3 upgrade FROM v0.2.x. Back up Neon before running.
-- Preserves businesses, owner accounts, services, messages, and appointments.
-- Run after db/migrate-v0.2.sql. Safe to re-run (idempotent).
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TABLE IF NOT EXISTS staff_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK(length(btrim(name)) BETWEEN 2 AND 90),
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(business_id,name),
  UNIQUE(business_id,id)
);
CREATE INDEX IF NOT EXISTS staff_members_by_business ON staff_members(business_id);

CREATE TABLE IF NOT EXISTS staff_hours (
  business_id UUID NOT NULL,
  staff_id UUID NOT NULL,
  weekday SMALLINT NOT NULL CHECK(weekday BETWEEN 1 AND 7),
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  PRIMARY KEY(staff_id,weekday),
  FOREIGN KEY (business_id,staff_id) REFERENCES staff_members(business_id,id) ON DELETE CASCADE,
  CHECK(end_time > start_time)
);

CREATE TABLE IF NOT EXISTS staff_blocks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL,
  staff_id UUID NOT NULL,
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  FOREIGN KEY(business_id,staff_id) REFERENCES staff_members(business_id,id) ON DELETE CASCADE,
  CHECK(ends_at > starts_at)
);
CREATE INDEX IF NOT EXISTS staff_blocks_by_staff ON staff_blocks(staff_id,starts_at);

-- Each existing business starts with one default staff member matching the old
-- business-wide single-booking behavior. Existing appointments are assigned to them.
INSERT INTO staff_members(business_id,name)
SELECT b.id,'General' FROM businesses b
WHERE NOT EXISTS (SELECT 1 FROM staff_members s WHERE s.business_id=b.id)
ON CONFLICT (business_id,name) DO NOTHING;

INSERT INTO staff_hours(business_id,staff_id,weekday,start_time,end_time)
SELECT b.id,s.id,d.day,b.open_time,b.close_time
FROM businesses b JOIN staff_members s ON s.business_id=b.id AND s.name='General'
CROSS JOIN LATERAL unnest(b.open_days) AS d(day)
ON CONFLICT (staff_id,weekday) DO NOTHING;

ALTER TABLE appointments ADD COLUMN IF NOT EXISTS staff_id UUID;
UPDATE appointments a SET staff_id=s.id
FROM staff_members s WHERE s.business_id=a.business_id AND s.name='General' AND a.staff_id IS NULL;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='appointment_staff_in_business') THEN
    ALTER TABLE appointments ADD CONSTRAINT appointment_staff_in_business
    FOREIGN KEY (business_id,staff_id) REFERENCES staff_members(business_id,id);
  END IF;
END $$;
ALTER TABLE appointments ALTER COLUMN staff_id SET NOT NULL;

-- Swap old one-appointment-per-business constraint for one-per-staff constraint.
-- Postgres exclusions enforce concurrency safety for simultaneous bookings.
ALTER TABLE appointments DROP CONSTRAINT IF EXISTS no_overlap_per_business;
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='no_overlap_per_staff') THEN
  ALTER TABLE appointments ADD CONSTRAINT no_overlap_per_staff EXCLUDE USING gist
  (business_id WITH =, staff_id WITH =, tstzrange(starts_at,ends_at,'[)') WITH &&)
  WHERE (status='confirmed');
 END IF;
END $$;
CREATE INDEX IF NOT EXISTS appointments_by_staff ON appointments(business_id,staff_id,starts_at);

CREATE TABLE IF NOT EXISTS chat_controls (
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  session_id UUID NOT NULL,
  mode TEXT NOT NULL DEFAULT 'ai' CHECK(mode IN ('ai','human')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY(business_id,session_id)
);
-- Enable staff replies without breaking existing user/assistant messages.
ALTER TABLE messages DROP CONSTRAINT IF EXISTS messages_role_check;
ALTER TABLE messages ADD CONSTRAINT messages_role_check CHECK(role IN ('user','assistant','staff'));

ALTER TABLE businesses ADD COLUMN IF NOT EXISTS ai_tier TEXT NOT NULL DEFAULT 'default';
DO $$ BEGIN
 IF NOT EXISTS(SELECT 1 FROM pg_constraint WHERE conname='businesses_ai_tier_check') THEN
  ALTER TABLE businesses ADD CONSTRAINT businesses_ai_tier_check CHECK(ai_tier IN ('default','economy','smart','premium'));
 END IF;
END $$;

CREATE TABLE IF NOT EXISTS email_events (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  appointment_id UUID REFERENCES appointments(id) ON DELETE SET NULL,
  event_type TEXT NOT NULL,
  recipient TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('sent','failed','disabled')),
  error TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS email_events_by_business ON email_events(business_id,created_at DESC);

-- Exactly-once-ish reminder dispatch claims: a failed delivery can be retried
-- after ten minutes; provider idempotency protects duplicate sends.
CREATE TABLE IF NOT EXISTS reminder_claims (
  appointment_id UUID PRIMARY KEY REFERENCES appointments(id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK(status IN ('processing','sent','failed')),
  claimed_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
