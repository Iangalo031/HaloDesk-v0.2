-- Apply after v0.9.33. Existing services keep their prices and appointment history.
BEGIN;

ALTER TABLE services ALTER COLUMN price DROP NOT NULL;
ALTER TABLE services ALTER COLUMN currency DROP NOT NULL;
ALTER TABLE services ADD COLUMN IF NOT EXISTS price_note text NOT NULL DEFAULT '';
ALTER TABLE services ADD COLUMN IF NOT EXISTS duration_note text NOT NULL DEFAULT '';
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conrelid='services'::regclass AND conname='service_price_currency_pair') THEN
    ALTER TABLE services ADD CONSTRAINT service_price_currency_pair CHECK ((price IS NULL) = (currency IS NULL));
  END IF;
END $$;

CREATE OR REPLACE FUNCTION halodesk_enable_website_booking(
  shop uuid, owner_id uuid, expected_revision integer, service_name text, service_description text,
  slot_minutes integer, service_price numeric, service_currency text, source_price_note text, source_duration_note text,
  days smallint[], opens time, closes time, zone text
) RETURNS text LANGUAGE plpgsql AS $$
DECLARE
  business businesses%ROWTYPE;
  active_staff uuid[];
  calendar_id uuid;
  calendar_name text := 'Appointments';
  suffix integer := 1;
  use_solo_calendar boolean;
BEGIN
  SELECT b.* INTO business FROM businesses b
  WHERE b.id=shop AND b.active AND b.brain_revision=expected_revision
    AND EXISTS(SELECT 1 FROM business_memberships m WHERE m.business_id=b.id
      AND m.owner_user_id=owner_id AND m.role='owner' AND m.active)
  FOR UPDATE OF b;
  IF NOT FOUND THEN RETURN 'workspace_changed'; END IF;

  IF EXISTS(SELECT 1 FROM services s WHERE s.business_id=shop AND lower(btrim(s.name))=lower(btrim(service_name))) THEN
    RETURN 'service_exists';
  END IF;

  IF days IS NOT NULL THEN
    IF business.hours_verified THEN RETURN 'hours_changed'; END IF;
  ELSE
    IF NOT business.hours_verified THEN RETURN 'hours_required'; END IF;
    days := business.open_days;
    opens := business.open_time;
    closes := business.close_time;
    zone := business.timezone;
  END IF;

  -- Lock staff alongside the workspace so a concurrent schedule edit cannot be overwritten.
  PERFORM 1 FROM staff_members WHERE business_id=shop FOR UPDATE;
  SELECT ARRAY(SELECT s.id FROM staff_members s WHERE s.business_id=shop AND s.active) INTO active_staff;
  use_solo_calendar := cardinality(active_staff)=0 OR (cardinality(active_staff)=1 AND NOT EXISTS(
    SELECT 1 FROM staff_hours h WHERE h.business_id=shop AND h.staff_id=active_staff[1]));

  -- Booking starts are every 30 minutes. Check that at least one weekly slot can fit.
  IF cardinality(days)=0 OR ceil(extract(epoch FROM opens)/1800)*1800 + slot_minutes*60 > extract(epoch FROM closes) THEN
    RETURN 'slot_too_long';
  END IF;
  IF NOT use_solo_calendar AND NOT EXISTS (
    SELECT 1 FROM staff_hours h WHERE h.business_id=shop AND h.staff_id=ANY(active_staff) AND h.weekday=ANY(days)
      AND ceil(extract(epoch FROM greatest(h.start_time,opens))/1800)*1800 + slot_minutes*60 <= extract(epoch FROM least(h.end_time,closes))
  ) THEN RETURN 'team_hours_required'; END IF;

  IF NOT business.hours_verified THEN
    UPDATE businesses SET open_days=days,open_time=opens,close_time=closes,timezone=zone,hours_verified=true WHERE id=shop;
  END IF;
  IF use_solo_calendar THEN
    calendar_id := active_staff[1];
    IF calendar_id IS NULL THEN
      WHILE EXISTS(SELECT 1 FROM staff_members WHERE business_id=shop AND name=calendar_name) LOOP
        suffix := suffix + 1;
        calendar_name := 'Appointments ' || suffix;
      END LOOP;
      INSERT INTO staff_members(business_id,name) VALUES(shop,calendar_name) RETURNING id INTO calendar_id;
    END IF;
    INSERT INTO staff_hours(business_id,staff_id,weekday,start_time,end_time)
      SELECT shop,calendar_id,day,opens,closes FROM unnest(days) AS selected(day);
  END IF;
  INSERT INTO services(business_id,name,description,duration_minutes,price,currency,price_note,duration_note)
    VALUES(shop,service_name,service_description,slot_minutes,service_price,service_currency,source_price_note,source_duration_note);
  RETURN 'enabled';
END $$;

COMMIT;
