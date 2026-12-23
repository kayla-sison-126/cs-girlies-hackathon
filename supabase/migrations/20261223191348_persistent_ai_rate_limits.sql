-- ============================================
-- PERSISTENT AI RATE LIMITING
-- ============================================

CREATE SCHEMA IF NOT EXISTS goat_private;

CREATE TABLE IF NOT EXISTS goat_private.ai_requests (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id uuid NOT NULL,
    endpoint text NOT NULL CHECK (
        endpoint IN (
            'generate-goals',
            'weekly-insights'
        )
    ),
    requested_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX ai_requests_user_endpoint_time_idx
ON goat_private.ai_requests (
    user_id,
    endpoint,
    requested_at DESC
);

CREATE INDEX ai_requests_time_idx
ON goat_private.ai_requests (requested_at);

ALTER TABLE goat_private.ai_requests
ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON goat_private.ai_requests
FROM PUBLIC, anon, authenticated;

GRANT USAGE ON SCHEMA goat_private TO service_role;

GRANT SELECT, INSERT, DELETE
ON goat_private.ai_requests
TO service_role;


-- ============================================
-- ATOMIC RATE LIMIT CHECK
-- ============================================

CREATE OR REPLACE FUNCTION public.consume_ai_request(
    user_id_input uuid,
    endpoint_input text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
    v_now timestamptz;
    v_hourly_limit integer;
    v_daily_limit integer := 20;
    v_global_daily_limit integer := 60;
    v_cooldown integer;

    v_hour_count integer;
    v_day_count integer;
    v_global_count integer;
    v_last_request timestamptz;
BEGIN
    IF user_id_input IS NULL THEN
        RAISE EXCEPTION 'User ID is required.';
    END IF;

    CASE endpoint_input
        WHEN 'generate-goals' THEN
            v_hourly_limit := 5;
            v_cooldown := 10;

        WHEN 'weekly-insights' THEN
            v_hourly_limit := 3;
            v_cooldown := 15;

        ELSE
            RAISE EXCEPTION 'Invalid AI endpoint.';
    END CASE;

    -- Serialize rate-limit checks to prevent
    -- concurrent requests exceeding the limits.
    PERFORM pg_advisory_xact_lock(7122026, 1);

    v_now := clock_timestamp();

    -- Remove expired usage records.
    DELETE FROM goat_private.ai_requests
    WHERE requested_at <= v_now - interval '24 hours';

    -- Check the most recent request to this endpoint.
    SELECT MAX(requested_at)
    INTO v_last_request
    FROM goat_private.ai_requests
    WHERE user_id = user_id_input
    AND endpoint = endpoint_input;

    IF v_last_request IS NOT NULL
       AND v_last_request >
           v_now - make_interval(secs => v_cooldown)
    THEN
        RETURN jsonb_build_object(
            'allowed', false,
            'error', format(
                'Please wait %s seconds between AI requests.',
                v_cooldown
            )
        );
    END IF;

    -- Per-user hourly endpoint limit.
    SELECT COUNT(*)
    INTO v_hour_count
    FROM goat_private.ai_requests
    WHERE user_id = user_id_input
    AND endpoint = endpoint_input
    AND requested_at > v_now - interval '1 hour';

    IF v_hour_count >= v_hourly_limit THEN
        RETURN jsonb_build_object(
            'allowed', false,
            'error',
            'Hourly AI usage limit reached. Try again later.'
        );
    END IF;

    -- Combined daily requests across both endpoints.
    SELECT COUNT(*)
    INTO v_day_count
    FROM goat_private.ai_requests
    WHERE user_id = user_id_input
    AND requested_at > v_now - interval '24 hours';

    IF v_day_count >= v_daily_limit THEN
        RETURN jsonb_build_object(
            'allowed', false,
            'error',
            'Your daily AI usage limit has been reached.'
        );
    END IF;

    -- Application-wide protection for API quota.
    SELECT COUNT(*)
    INTO v_global_count
    FROM goat_private.ai_requests
    WHERE requested_at > v_now - interval '24 hours';

    IF v_global_count >= v_global_daily_limit THEN
        RETURN jsonb_build_object(
            'allowed', false,
            'error',
            'The app has reached its daily AI limit. Try again later.'
        );
    END IF;

    -- Reserve one request before calling Gemini.
    INSERT INTO goat_private.ai_requests (
        user_id,
        endpoint,
        requested_at
    )
    VALUES (
        user_id_input,
        endpoint_input,
        v_now
    );

    RETURN jsonb_build_object(
        'allowed', true
    );
END;
$$;


-- Only trusted server-side code can consume quota.

REVOKE ALL ON FUNCTION
public.consume_ai_request(uuid, text)
FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION
public.consume_ai_request(uuid, text)
TO service_role;

NOTIFY pgrst, 'reload schema';