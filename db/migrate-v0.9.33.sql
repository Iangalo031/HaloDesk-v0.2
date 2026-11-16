BEGIN;

ALTER TABLE business_sync_runs ADD COLUMN IF NOT EXISTS booking_drafts jsonb
  CHECK (booking_drafts IS NULL OR jsonb_typeof(booking_drafts)='object');

-- Drafts belong to the same captured website as the knowledge snapshot.
CREATE OR REPLACE FUNCTION halodesk_clear_sync_booking_drafts()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status IN ('discarded','failed') OR NEW.knowledge='[]'::jsonb THEN
    NEW.booking_drafts=NULL;
  END IF;
  RETURN NEW;
END $$;

DROP TRIGGER IF EXISTS halodesk_clear_sync_booking_drafts ON business_sync_runs;
CREATE TRIGGER halodesk_clear_sync_booking_drafts
  BEFORE UPDATE OF status,knowledge ON business_sync_runs
  FOR EACH ROW EXECUTE FUNCTION halodesk_clear_sync_booking_drafts();

COMMIT;
