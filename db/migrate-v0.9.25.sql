BEGIN;

-- Agent access is separate from business ownership and appointment staff.
CREATE TABLE IF NOT EXISTS live_chat_agents (
  business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES owner_users(id) ON DELETE CASCADE,
  active boolean NOT NULL DEFAULT true,
  PRIMARY KEY (business_id, user_id)
);
CREATE INDEX IF NOT EXISTS live_chat_agents_by_user ON live_chat_agents (user_id, business_id) WHERE active;

CREATE OR REPLACE VIEW live_chat_operators AS
SELECT m.business_id, m.owner_user_id AS user_id, 'owner'::text AS role
FROM business_memberships m
JOIN owner_users u ON u.id = m.owner_user_id
WHERE m.role = 'owner' AND m.active AND u.active AND NOT u.force_password_change
UNION ALL
SELECT a.business_id, a.user_id, 'agent'::text
FROM live_chat_agents a
JOIN owner_users u ON u.id = a.user_id
WHERE a.active AND u.active AND NOT u.force_password_change
  AND NOT EXISTS (
    SELECT 1 FROM business_memberships m
    WHERE m.business_id = a.business_id AND m.owner_user_id = a.user_id AND m.role = 'owner' AND m.active
  );

CREATE TABLE IF NOT EXISTS live_chat_presence (
  business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES owner_users(id) ON DELETE CASCADE,
  available boolean NOT NULL DEFAULT false,
  seen_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (business_id, user_id)
);

CREATE TABLE IF NOT EXISTS live_chat_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  session_id uuid NOT NULL,
  status text NOT NULL CHECK (status IN ('waiting', 'offered', 'active', 'offline', 'timed_out', 'closed')),
  agent_id uuid REFERENCES owner_users(id) ON DELETE SET NULL,
  last_read_message_id bigint NOT NULL DEFAULT 0,
  attempted_agents uuid[] NOT NULL DEFAULT '{}',
  offer_ends_at timestamptz,
  wait_ends_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (business_id, session_id)
);
ALTER TABLE live_chat_requests ADD COLUMN IF NOT EXISTS closed_through_message_id bigint NOT NULL DEFAULT 0;
CREATE INDEX IF NOT EXISTS live_chat_requests_queue ON live_chat_requests (business_id, created_at)
  WHERE status IN ('waiting', 'offered', 'active');
CREATE UNIQUE INDEX IF NOT EXISTS live_chat_requests_one_per_agent ON live_chat_requests (business_id, agent_id)
  WHERE status IN ('offered', 'active') AND agent_id IS NOT NULL;

ALTER TABLE messages ADD COLUMN IF NOT EXISTS live_chat_reply_id uuid;
CREATE UNIQUE INDEX IF NOT EXISTS live_chat_reply_identity ON messages (business_id, session_id, live_chat_reply_id)
  WHERE live_chat_reply_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS live_chat_followups (
  business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
  id uuid NOT NULL,
  session_id uuid NOT NULL,
  kind text NOT NULL CHECK (kind IN ('quote', 'callback')),
  details text NOT NULL CHECK (length(details) BETWEEN 1 AND 600),
  contact text CHECK (length(contact) BETWEEN 3 AND 160),
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'contacted', 'booked', 'closed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (business_id, id)
);
CREATE INDEX IF NOT EXISTS live_chat_followups_by_business ON live_chat_followups (business_id, created_at DESC);

-- Both browser sides can advance this queue. Serialize dispatch and acceptance
-- per business so two requests cannot reserve the same agent or reply in parallel.
CREATE OR REPLACE FUNCTION halodesk_route_live_chats(shop uuid)
RETURNS void LANGUAGE plpgsql AS $$
DECLARE pending record; selected_agent uuid;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('live-chat:' || shop::text, 0));

  WITH disconnected AS (
    UPDATE live_chat_requests r SET
      status = 'waiting', agent_id = NULL,
      attempted_agents = array_append(r.attempted_agents, r.agent_id),
      wait_ends_at = now() + interval '3 minutes', updated_at = now()
    WHERE r.business_id = shop AND r.status = 'active' AND NOT EXISTS (
      SELECT 1 FROM live_chat_presence p
      JOIN live_chat_operators o USING (business_id, user_id)
      WHERE p.business_id = shop AND p.user_id = r.agent_id AND p.seen_at > now() - interval '60 seconds'
    )
    RETURNING r.session_id
  )
  UPDATE chat_controls c SET mode = 'ai', updated_at = now()
  FROM disconnected d WHERE c.business_id = shop AND c.session_id = d.session_id;

  UPDATE live_chat_requests r SET
    status = 'waiting', agent_id = NULL, offer_ends_at = NULL,
    attempted_agents = array_append(r.attempted_agents, r.agent_id), updated_at = now()
  WHERE r.business_id = shop AND r.status = 'offered' AND (
    r.offer_ends_at <= now() OR NOT EXISTS (
      SELECT 1 FROM live_chat_presence p
      JOIN live_chat_operators o USING (business_id, user_id)
      WHERE p.business_id = shop AND p.user_id = r.agent_id
        AND p.available AND p.seen_at > now() - interval '60 seconds'
    )
  );

  UPDATE live_chat_requests SET status = 'timed_out', updated_at = now()
  WHERE business_id = shop AND status IN ('waiting', 'offered') AND wait_ends_at <= now();

  IF NOT EXISTS (
    SELECT 1 FROM live_chat_presence p
    JOIN live_chat_operators o USING (business_id, user_id)
    WHERE p.business_id = shop AND p.available AND p.seen_at > now() - interval '60 seconds'
  ) THEN
    UPDATE live_chat_requests SET status = 'offline', updated_at = now()
    WHERE business_id = shop AND status = 'waiting';
    RETURN;
  END IF;

  FOR pending IN
    SELECT id, attempted_agents, wait_ends_at FROM live_chat_requests
    WHERE business_id = shop AND status = 'waiting' ORDER BY created_at, id
  LOOP
    SELECT p.user_id INTO selected_agent FROM live_chat_presence p
    JOIN live_chat_operators o USING (business_id, user_id)
    WHERE p.business_id = shop AND p.available AND p.seen_at > now() - interval '60 seconds'
      AND NOT (p.user_id = ANY(array_remove(pending.attempted_agents, NULL)))
      AND NOT EXISTS (
        SELECT 1 FROM live_chat_requests r
        WHERE r.business_id = shop AND r.agent_id = p.user_id AND r.status IN ('offered', 'active')
      )
    ORDER BY p.seen_at DESC, p.user_id LIMIT 1;

    IF selected_agent IS NOT NULL THEN
      UPDATE live_chat_requests SET status = 'offered', agent_id = selected_agent, last_read_message_id = 0,
        offer_ends_at = LEAST(pending.wait_ends_at, now() + interval '45 seconds'), updated_at = now()
      WHERE id = pending.id;
    END IF;
  END LOOP;
END $$;

CREATE OR REPLACE FUNCTION halodesk_live_chat_customer(shop uuid, chat uuid, operation text)
RETURNS text LANGUAGE plpgsql AS $$
DECLARE current_status text;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('live-chat:' || shop::text, 0));
  PERFORM halodesk_route_live_chats(shop);
  SELECT status INTO current_status FROM live_chat_requests WHERE business_id = shop AND session_id = chat;

  IF operation = 'request' AND COALESCE(current_status, '') NOT IN ('waiting', 'offered', 'active') THEN
    IF EXISTS (SELECT 1 FROM chat_controls WHERE business_id = shop AND session_id = chat AND mode = 'human') THEN
      RETURN 'active';
    END IF;
    IF (SELECT count(*) FROM live_chat_requests WHERE business_id = shop AND status IN ('waiting', 'offered')) >= 60 THEN
      RETURN 'busy';
    END IF;
    INSERT INTO live_chat_requests (business_id, session_id, status, wait_ends_at)
    VALUES (shop, chat, 'waiting', now() + interval '3 minutes')
    ON CONFLICT (business_id, session_id) DO UPDATE SET id = excluded.id, status = 'waiting',
      agent_id = NULL, attempted_agents = '{}', offer_ends_at = NULL, last_read_message_id = 0, closed_through_message_id = 0,
      wait_ends_at = excluded.wait_ends_at, created_at = now(), updated_at = now();
    PERFORM halodesk_route_live_chats(shop);
  ELSIF operation = 'cancel' THEN
    UPDATE live_chat_requests SET status = 'closed', agent_id = NULL, updated_at = now()
    WHERE business_id = shop AND session_id = chat AND status IN ('waiting', 'offered');
    PERFORM halodesk_route_live_chats(shop);
  END IF;

  SELECT status INTO current_status FROM live_chat_requests WHERE business_id = shop AND session_id = chat;
  IF COALESCE(current_status, '') NOT IN ('waiting', 'offered', 'active') AND
    EXISTS (SELECT 1 FROM chat_controls WHERE business_id = shop AND session_id = chat AND mode = 'human') THEN
    RETURN 'active';
  END IF;
  RETURN COALESCE(current_status, 'idle');
END $$;

CREATE OR REPLACE FUNCTION halodesk_live_chat_action(shop uuid, ticket uuid, operator uuid, operation text, body text, reply_id uuid)
RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE requested live_chat_requests%ROWTYPE; operator_role text;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('live-chat:' || shop::text, 0));
  PERFORM halodesk_route_live_chats(shop);
  SELECT role INTO operator_role FROM live_chat_operators WHERE business_id = shop AND user_id = operator;
  SELECT * INTO requested FROM live_chat_requests WHERE id = ticket AND business_id = shop;
  IF operator_role IS NULL OR requested.id IS NULL THEN RETURN false; END IF;

  IF operation IN ('accept', 'decline') AND requested.status = 'offered' AND requested.agent_id = operator THEN
    IF operation = 'accept' THEN
      UPDATE live_chat_requests SET status = 'active', offer_ends_at = NULL, updated_at = now() WHERE id = ticket;
      INSERT INTO chat_controls (business_id, session_id, mode)
      VALUES (shop, requested.session_id, 'human')
      ON CONFLICT (business_id, session_id) DO UPDATE SET mode = 'human', updated_at = now();
    ELSE
      UPDATE live_chat_requests SET status = 'waiting', agent_id = NULL, offer_ends_at = NULL,
        attempted_agents = array_append(attempted_agents, operator), updated_at = now() WHERE id = ticket;
      PERFORM halodesk_route_live_chats(shop);
    END IF;
    RETURN true;
  ELSIF operation = 'reply' AND requested.status = 'active' AND requested.agent_id = operator THEN
    IF reply_id IS NULL OR length(btrim(COALESCE(body, ''))) NOT BETWEEN 1 AND 1600 THEN RETURN false; END IF;
    INSERT INTO messages (business_id, session_id, role, content, live_chat_reply_id)
    VALUES (shop, requested.session_id, 'staff', btrim(body), reply_id)
    ON CONFLICT (business_id, session_id, live_chat_reply_id) WHERE live_chat_reply_id IS NOT NULL DO NOTHING;
    UPDATE live_chat_requests SET updated_at = now() WHERE id = ticket;
    RETURN true;
  ELSIF operation = 'close' AND requested.status IN ('waiting', 'offered', 'active')
    AND (requested.agent_id = operator OR operator_role = 'owner') THEN
    UPDATE live_chat_requests SET status = 'closed', updated_at = now(), closed_through_message_id = COALESCE((
      SELECT MAX(id) FROM messages WHERE business_id = shop AND session_id = requested.session_id
    ), 0) WHERE id = ticket;
    IF requested.status = 'active' THEN
      UPDATE chat_controls SET mode = 'ai', updated_at = now() WHERE business_id = shop AND session_id = requested.session_id;
    END IF;
    PERFORM halodesk_route_live_chats(shop);
    RETURN true;
  END IF;

  RETURN false;
END $$;

COMMIT;
