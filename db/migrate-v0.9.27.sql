BEGIN;

ALTER TABLE businesses ADD COLUMN IF NOT EXISTS brain_revision integer NOT NULL DEFAULT 0;
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS brain_changed_at timestamptz NOT NULL DEFAULT '1970-01-01T00:00:00Z';
ALTER TABLE businesses ADD COLUMN IF NOT EXISTS workspace_replaced_at timestamptz NOT NULL DEFAULT '1970-01-01T00:00:00Z';

ALTER TABLE stock_alert_requests ALTER COLUMN email DROP NOT NULL;
ALTER TABLE stock_alert_requests ADD COLUMN IF NOT EXISTS delivery_channel text NOT NULL DEFAULT 'legacy_email'
  CHECK (delivery_channel IN ('legacy_email', 'web', 'messenger'));
ALTER TABLE stock_alert_requests ADD COLUMN IF NOT EXISTS channel_id uuid REFERENCES business_channels(id) ON DELETE SET NULL;
ALTER TABLE stock_alert_requests ADD COLUMN IF NOT EXISTS outgoing_id uuid REFERENCES channel_outgoing(id) ON DELETE SET NULL;
CREATE UNIQUE INDEX IF NOT EXISTS stock_alert_open_chat_request
  ON stock_alert_requests (business_id, session_id, product, variant, delivery_channel)
  WHERE delivery_channel IN ('web','messenger') AND status IN ('pending','sending','failed','delivery_unknown');
CREATE INDEX IF NOT EXISTS stock_alert_outgoing ON stock_alert_requests(outgoing_id) WHERE outgoing_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS stock_alert_channel ON stock_alert_requests(channel_id) WHERE channel_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS stock_messenger_offers (
  business_id uuid NOT NULL,
  session_id uuid NOT NULL,
  token text NOT NULL,
  expires_at timestamptz NOT NULL DEFAULT now() + interval '15 minutes',
  PRIMARY KEY (business_id, session_id),
  FOREIGN KEY (business_id, session_id)
    REFERENCES channel_conversations(business_id, session_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS stock_messenger_offer_expiry ON stock_messenger_offers(expires_at);

-- Serialize a pending import's publication with changes to the source collection.
CREATE OR REPLACE FUNCTION halodesk_require_brain_revision(shop uuid, expected integer)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM 1 FROM businesses WHERE id=shop AND brain_revision=expected FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Business knowledge changed' USING ERRCODE = '40001'; END IF;
END $$;

CREATE OR REPLACE FUNCTION halodesk_remove_brain_sources(shop uuid, owner_id uuid, expected integer, replacement jsonb)
RETURNS boolean LANGUAGE plpgsql AS $$
BEGIN
  PERFORM 1 FROM businesses b
    JOIN business_memberships m ON m.business_id=b.id
    JOIN owner_users u ON u.id=m.owner_user_id
    WHERE b.id=shop AND b.active AND b.brain_revision=expected
      AND u.id=owner_id AND u.active AND NOT u.force_password_change
      AND m.role='owner' AND m.active FOR UPDATE OF b;
  IF NOT FOUND THEN RETURN false; END IF;

  UPDATE businesses SET brain_revision=brain_revision+1, brain_changed_at=clock_timestamp(),
    workspace_replaced_at=CASE WHEN replacement IS NULL THEN workspace_replaced_at ELSE clock_timestamp() END,
    name=COALESCE(replacement->>'name', name),
    category=COALESCE(replacement->>'category', category),
    description=CASE WHEN replacement IS NULL THEN description ELSE COALESCE(replacement->>'description','') END,
    instructions=CASE WHEN replacement IS NULL THEN instructions ELSE '' END,
    hours_verified=CASE WHEN replacement IS NULL THEN hours_verified ELSE false END,
    stock_alerts_enabled=CASE WHEN replacement IS NULL THEN stock_alerts_enabled ELSE false END
  WHERE id=shop;

  DELETE FROM business_sync_settings WHERE business_id=shop;
  UPDATE business_sync_runs SET status='discarded', worker_token=NULL, catalog_live=false,
    knowledge='[]', facts='[]', media=NULL, product_count=0
  WHERE business_id=shop;
  DELETE FROM business_sync_pages WHERE business_id=shop;
  DELETE FROM business_sync_products WHERE business_id=shop;
  DELETE FROM import_jobs WHERE business_id=shop;
  DELETE FROM stock_messenger_offers WHERE business_id=shop;
  UPDATE stock_alert_requests SET status='cancelled', updated_at=now()
    WHERE business_id=shop AND delivery_channel IN ('web','messenger') AND status IN ('pending','failed');

  IF replacement IS NOT NULL THEN
    DELETE FROM business_faqs WHERE business_id=shop;
    DELETE FROM service_import_notes WHERE business_id=shop;
    DELETE FROM learning_candidates WHERE business_id=shop;
    DELETE FROM learning_settings WHERE business_id=shop;
    UPDATE services SET active=false WHERE business_id=shop AND active;
    UPDATE staff_members SET active=false WHERE business_id=shop AND active;
    UPDATE stock_alert_requests SET status='cancelled', updated_at=now()
      WHERE business_id=shop AND status='sending' AND delivery_channel='messenger';
    DELETE FROM facebook_oauth_transactions WHERE business_id=shop AND intent='channels';
    DELETE FROM channel_signup_transactions WHERE business_id=shop;
    DELETE FROM business_channels WHERE business_id=shop;
    DELETE FROM live_chat_requests WHERE business_id=shop;
    UPDATE live_chat_followups SET status='closed' WHERE business_id=shop AND status IN ('new','contacted');
    DELETE FROM live_chat_presence WHERE business_id=shop;
    DELETE FROM live_chat_agents WHERE business_id=shop;
    DELETE FROM chat_controls WHERE business_id=shop;
  END IF;
  RETURN true;
END $$;

COMMIT;
