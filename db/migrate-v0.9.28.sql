BEGIN;

-- Each slot owns a worker invocation. The queue keeps one event at a time per conversation.
ALTER TABLE channel_worker_lease DROP CONSTRAINT IF EXISTS channel_worker_lease_id_check;
ALTER TABLE channel_worker_lease ADD CONSTRAINT channel_worker_lease_id_check CHECK (id BETWEEN 1 AND 3);

ALTER TABLE channel_outgoing ADD COLUMN IF NOT EXISTS media_status text
  CHECK (media_status IN ('sending','sent','failed','delivery_unknown'));
ALTER TABLE channel_outgoing ADD COLUMN IF NOT EXISTS send_started_at timestamptz;
CREATE INDEX IF NOT EXISTS channel_incoming_conversation_order
  ON channel_incoming(business_id,session_id,queue_order) WHERE status IN ('queued','processing');
CREATE INDEX IF NOT EXISTS channel_outgoing_conversation_order
  ON channel_outgoing(business_id,session_id,created_at,id) WHERE status IN ('queued','sending') OR media_status='sending';

-- A review belongs to the same connected customer conversation. Its ID also
-- becomes the appointment ID if the customer confirms and the time still fits.
CREATE TABLE IF NOT EXISTS messenger_booking_reviews (
  business_id uuid NOT NULL,
  session_id uuid NOT NULL,
  id uuid NOT NULL UNIQUE,
  offer_event_id uuid NOT NULL REFERENCES channel_incoming(id) ON DELETE CASCADE,
  brain_revision integer NOT NULL,
  language text NOT NULL CHECK (language IN ('en','fil')),
  details jsonb,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','confirmed','cancelled')),
  expires_at timestamptz NOT NULL DEFAULT now()+interval '10 minutes',
  PRIMARY KEY(business_id,session_id),
  FOREIGN KEY(business_id,session_id) REFERENCES channel_conversations(business_id,session_id) ON DELETE CASCADE,
  CHECK ((status='pending')=(details IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS messenger_booking_review_expiry ON messenger_booking_reviews(expires_at);

COMMIT;
