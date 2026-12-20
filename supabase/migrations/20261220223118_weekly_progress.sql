
CREATE OR REPLACE FUNCTION public.get_weekly_progress(
  p_friendship_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_start timestamptz;
  v_now timestamptz := now();

  v_created integer;
  v_completed integer;
  v_new_completed integer;
  v_active_days integer;
  v_completion_rate integer;
BEGIN

  IF auth.uid() IS NULL OR NOT EXISTS (
    SELECT 1
    FROM public.friendships f
    WHERE f.id = p_friendship_id
      AND (
        f.user_a_id = auth.uid()
        OR f.user_b_id = auth.uid()
      )
  ) THEN
    RAISE EXCEPTION 'Access denied'
      USING ERRCODE = '42501';
  END IF;

  v_start :=
    (date_trunc('day', v_now AT TIME ZONE 'UTC')
      AT TIME ZONE 'UTC') - interval '6 days';

  SELECT
    COUNT(*) FILTER (
      WHERE created_at BETWEEN v_start AND v_now
    ),

    COUNT(*) FILTER (
      WHERE completed_at BETWEEN v_start AND v_now
        AND completed_by IS NOT NULL
    ),

    COUNT(*) FILTER (
      WHERE created_at BETWEEN v_start AND v_now
        AND completed_at BETWEEN v_start AND v_now
        AND completed_by IS NOT NULL
    ),

    COUNT(DISTINCT (
      completed_at AT TIME ZONE 'UTC'
    )::date) FILTER (
      WHERE completed_at BETWEEN v_start AND v_now
        AND completed_by IS NOT NULL
    )

  INTO
    v_created,
    v_completed,
    v_new_completed,
    v_active_days

  FROM public.goals
  WHERE friendship_id = p_friendship_id;

  v_completion_rate :=
    CASE
      WHEN v_created = 0 THEN NULL
      ELSE ROUND(
        v_new_completed * 100.0 / v_created
      )::integer
    END;

  RETURN jsonb_build_object(
    'goals_created', v_created,
    'goals_completed', v_completed,
    'new_goals_completed', v_new_completed,
    'completion_rate', v_completion_rate,
    'active_days', v_active_days,
    'period_days', 7
  );

END;
$$;

REVOKE EXECUTE ON FUNCTION
  public.get_weekly_progress(uuid)
  FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION
  public.get_weekly_progress(uuid)
  TO authenticated;

NOTIFY pgrst, 'reload schema';
