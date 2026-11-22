-- Apply after v0.9.35. Reapplying preserves limits and all existing usage.
BEGIN;
CREATE TABLE IF NOT EXISTS business_ai_limits (
  business_id UUID PRIMARY KEY REFERENCES businesses(id) ON DELETE CASCADE,
  daily_limit INTEGER NOT NULL DEFAULT 150 CHECK (daily_limit BETWEEN 0 AND 150),
  monthly_limit INTEGER NOT NULL DEFAULT 4650 CHECK (monthly_limit BETWEEN 0 AND 4650),
  revision INTEGER NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- A single lock covers all features and concurrent server/worker instances.
-- UTC periods prevent changing the business time zone from resetting usage.
-- Reserve immediately before each provider call; never refund attempted calls.
CREATE OR REPLACE FUNCTION halodesk_reserve_ai_request(p_business UUID)
RETURNS TABLE(allowed BOOLEAN, reason TEXT) LANGUAGE plpgsql AS $$
DECLARE limits business_ai_limits%ROWTYPE; today DATE; month_start DATE; used_day BIGINT; used_month BIGINT;
BEGIN
  IF NOT EXISTS(SELECT 1 FROM businesses WHERE id=p_business AND active) THEN
    RETURN QUERY SELECT false,'unavailable'::text; RETURN;
  END IF;
  INSERT INTO business_ai_limits(business_id) VALUES(p_business) ON CONFLICT DO NOTHING;
  SELECT * INTO limits FROM business_ai_limits WHERE business_id=p_business FOR UPDATE;
  today:=(now() AT TIME ZONE 'UTC')::date;
  month_start:=date_trunc('month',now() AT TIME ZONE 'UTC')::date;
  SELECT coalesce(sum(requests) FILTER(WHERE day=today),0),coalesce(sum(requests),0)
    INTO used_day,used_month FROM daily_usage
    WHERE business_id=p_business AND day>=month_start AND day<(month_start+interval '1 month')::date;
  IF used_day>=least(limits.daily_limit,150) THEN
    RETURN QUERY SELECT false,'daily'::text; RETURN;
  END IF;
  IF used_month>=least(limits.monthly_limit,4650) THEN
    RETURN QUERY SELECT false,'monthly'::text; RETURN;
  END IF;
  INSERT INTO daily_usage(business_id,day,requests) VALUES(p_business,today,1)
    ON CONFLICT(business_id,day) DO UPDATE SET requests=daily_usage.requests+1;
  RETURN QUERY SELECT true,NULL::text;
END $$;
COMMIT;
