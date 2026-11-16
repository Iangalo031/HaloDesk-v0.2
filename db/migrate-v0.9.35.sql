-- Apply after v0.9.34. Keep existing conversations, calendars and usage records.
BEGIN;

CREATE TABLE IF NOT EXISTS messenger_booking_progress (
  business_id uuid NOT NULL,
  session_id uuid NOT NULL,
  brain_revision integer NOT NULL,
  details jsonb NOT NULL CHECK(jsonb_typeof(details)='object'),
  expires_at timestamptz NOT NULL DEFAULT now()+interval '20 minutes',
  PRIMARY KEY(business_id,session_id),
  FOREIGN KEY(business_id,session_id) REFERENCES channel_conversations(business_id,session_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS messenger_booking_progress_expiry ON messenger_booking_progress(expires_at);

-- The roster, permission check, staff message and channel outbox use the same transaction.
CREATE OR REPLACE FUNCTION halodesk_live_chat_send(shop uuid, ticket uuid, operator uuid, body text, reply_id uuid, channel_ready boolean)
RETURNS text LANGUAGE plpgsql AS $$
DECLARE chat uuid; connection record;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtextextended('live-chat:' || shop::text, 0));
  SELECT r.session_id INTO chat FROM live_chat_requests r
  JOIN live_chat_operators o ON o.business_id=r.business_id AND o.user_id=operator
  WHERE r.business_id=shop AND r.id=ticket AND r.status='active' AND r.agent_id=operator;
  IF NOT FOUND THEN RETURN 'denied'; END IF;

  IF EXISTS (SELECT 1 FROM messages m WHERE m.business_id=shop AND m.session_id=chat AND m.live_chat_reply_id=reply_id) THEN
    IF EXISTS (SELECT 1 FROM messages m JOIN channel_outgoing outbox ON outbox.message_id=m.id
      WHERE m.business_id=shop AND m.session_id=chat AND m.live_chat_reply_id=reply_id) THEN RETURN 'queued'; END IF;
    RETURN 'web';
  END IF;

  SELECT c.provider, c.subscribed AND c.expires_at>now() AND u.active AND m.active AND b.active
      AND v.last_customer_message_at>now()-interval '24 hours' AS eligible
    INTO connection
  FROM channel_conversations v JOIN business_channels c ON c.business_id=v.business_id AND c.id=v.channel_id
  JOIN businesses b ON b.id=c.business_id JOIN owner_users u ON u.id=c.connected_owner_id
  JOIN business_memberships m ON m.business_id=c.business_id AND m.owner_user_id=c.connected_owner_id AND m.role='owner'
  WHERE v.business_id=shop AND v.session_id=chat FOR SHARE OF v, c;
  IF connection.provider IS NOT NULL THEN
    IF NOT channel_ready OR NOT connection.eligible THEN RETURN 'channel_unavailable'; END IF;
    IF connection.provider='instagram' AND length(body)>1000 THEN RETURN 'too_long'; END IF;
  ELSIF EXISTS (SELECT 1 FROM messages m WHERE m.business_id=shop AND m.session_id=chat AND m.channel_event_id IS NOT NULL) THEN
    RETURN 'channel_unavailable';
  END IF;

  IF NOT halodesk_live_chat_action(shop,ticket,operator,'reply',body,reply_id) THEN RETURN 'denied'; END IF;
  IF connection.provider IS NULL THEN RETURN 'web'; END IF;
  INSERT INTO channel_outgoing(business_id,session_id,message_id,content)
    SELECT m.business_id,m.session_id,m.id,m.content FROM messages m
    WHERE m.business_id=shop AND m.session_id=chat AND m.live_chat_reply_id=reply_id
    ON CONFLICT(message_id) DO NOTHING;
  RETURN 'queued';
END $$;

CREATE OR REPLACE FUNCTION halodesk_enable_website_bookings(shop uuid, owner_id uuid, expected_revision integer,
  services jsonb, days smallint[], opens time, closes time, zone text)
RETURNS jsonb LANGUAGE plpgsql AS $$
DECLARE item record; outcome text; service_name text;
BEGIN
  FOR item IN SELECT * FROM jsonb_to_recordset(services) AS input(name text,description text,duration integer,price numeric,currency text,price_note text,duration_note text)
  LOOP
    service_name := item.name;
    outcome := halodesk_enable_website_booking(shop,owner_id,expected_revision,item.name,item.description,item.duration,
      item.price,item.currency,item.price_note,item.duration_note,days,opens,closes,zone);
    IF outcome <> 'enabled' THEN RAISE EXCEPTION USING ERRCODE='P0001', MESSAGE='Booking setup check failed'; END IF;
    days := NULL; -- The first service sets up the calendar once for the batch.
  END LOOP;
  RETURN jsonb_build_object('outcome','enabled');
EXCEPTION WHEN raise_exception OR unique_violation THEN
  RETURN jsonb_build_object('outcome',CASE WHEN SQLSTATE='23505' THEN 'service_exists' ELSE outcome END,'service_name',service_name);
END $$;

COMMIT;
