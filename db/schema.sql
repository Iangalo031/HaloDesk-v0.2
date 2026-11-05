-- Execute this once in the Neon SQL Editor (use a development database first).
-- Example tenant: demo-dental. Replace details before using with real customers.
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TABLE IF NOT EXISTS businesses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  slug TEXT NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT 'General services',
  description TEXT NOT NULL DEFAULT '',
  instructions TEXT NOT NULL DEFAULT '',
  timezone TEXT NOT NULL DEFAULT 'Asia/Manila',
  open_time TIME NOT NULL DEFAULT '09:00',
  close_time TIME NOT NULL DEFAULT '17:00',
  open_days SMALLINT[] NOT NULL DEFAULT ARRAY[1,2,3,4,5]::SMALLINT[],
  active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT valid_hours CHECK (close_time > open_time)
);

CREATE TABLE IF NOT EXISTS services (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  duration_minutes INTEGER NOT NULL DEFAULT 30 CHECK(duration_minutes BETWEEN 15 AND 240 AND duration_minutes % 15 = 0),
  price NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (price >= 0),
  currency CHAR(3) NOT NULL DEFAULT 'PHP',
  active BOOLEAN NOT NULL DEFAULT true,
  UNIQUE (business_id, name),
  UNIQUE (business_id, id)
);

CREATE TABLE IF NOT EXISTS appointments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  service_id UUID NOT NULL,
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ NOT NULL,
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  customer_email TEXT,
  status TEXT NOT NULL DEFAULT 'confirmed' CHECK (status IN ('confirmed','cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT valid_appointment CHECK (ends_at > starts_at),
  CONSTRAINT service_in_business FOREIGN KEY (business_id, service_id) REFERENCES services(business_id, id),
  CONSTRAINT no_overlap_per_business EXCLUDE USING gist (
    business_id WITH =,
    tstzrange(starts_at, ends_at, '[)') WITH &&
  ) WHERE (status = 'confirmed')
);
CREATE INDEX IF NOT EXISTS appointments_by_business ON appointments(business_id,starts_at);

CREATE TABLE IF NOT EXISTS messages (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  session_id UUID NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('user','assistant')),
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS messages_session_idx ON messages(business_id, session_id, id DESC);

CREATE TABLE IF NOT EXISTS rate_limits (
  key TEXT NOT NULL,
  bucket TIMESTAMPTZ NOT NULL,
  hits INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (key,bucket)
);
CREATE TABLE IF NOT EXISTS daily_usage (
  business_id UUID NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  day DATE NOT NULL,
  requests INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (business_id, day)
);

INSERT INTO businesses(slug,name,category,description,instructions, timezone,open_time,close_time,open_days)
VALUES ('demo-dental','Bright Smile Dental','Dental Clinic',
  'A friendly local dental clinic offering professional dental care.',
  'Be polite, concise, and helpful. Never diagnose medical conditions. For urgent medical issues, advise professional care.',
  'Asia/Manila','09:00','17:00',ARRAY[1,2,3,4,5,6]::SMALLINT[])
ON CONFLICT(slug) DO NOTHING;
INSERT INTO services(business_id,name,description,duration_minutes,price,currency)
SELECT b.id, 'Dental cleaning', 'Routine dental cleaning appointment', 30, 1200, 'PHP'
FROM businesses b WHERE b.slug='demo-dental'
ON CONFLICT(business_id,name) DO NOTHING;
INSERT INTO services(business_id,name,description,duration_minutes,price,currency)
SELECT b.id, 'Dental consultation', 'Initial dental checkup', 30, 500, 'PHP'
FROM businesses b WHERE b.slug='demo-dental'
ON CONFLICT(business_id,name) DO NOTHING;

-- HaloDesk v0.2: owner accounts and business membership mapping.
-- Existing v0.1 installations should instead run ONLY db/migrate-v0.2.sql.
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
