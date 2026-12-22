-- ============================================
-- PRIVATE BACKEND FUNCTIONS
-- ============================================

CREATE SCHEMA IF NOT EXISTS goat_private;

REVOKE ALL ON SCHEMA goat_private
FROM PUBLIC, anon;

GRANT USAGE ON SCHEMA goat_private
TO authenticated;


-- ============================================
-- COMPLETE GOAL AND AWARD REWARDS
-- ============================================

CREATE OR REPLACE FUNCTION goat_private.finish_goal(
  p_goal_id uuid,
  p_user_id uuid
)
RETURNS json
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $$
DECLARE
  v_goal public.goals%ROWTYPE;
  v_today date :=
    (now() AT TIME ZONE 'UTC')::date;
BEGIN

  -- Complete the goal only once.
  UPDATE public.goals
  SET
    completed_by = p_user_id,
    completed_at = now()
  WHERE id = p_goal_id
    AND assigned_to = p_user_id
    AND completed_at IS NULL
    AND completed_by IS NULL
  RETURNING * INTO v_goal;

  IF NOT FOUND THEN
    RAISE EXCEPTION
      'Goal is already completed or unavailable.';
  END IF;

  -- Award points and update streak atomically.
  INSERT INTO public.user_stats AS s (
    user_id,
    points,
    streak_days,
    last_completed_date
  )
  VALUES (
    p_user_id,
    310,
    1,
    v_today
  )
  ON CONFLICT (user_id)
  DO UPDATE SET

    points = COALESCE(s.points, 0) + 10,

    streak_days = CASE

      WHEN s.last_completed_date = v_today
      THEN COALESCE(s.streak_days, 1)

      WHEN s.last_completed_date = v_today - 1
      THEN COALESCE(s.streak_days, 0) + 1

      ELSE 1

    END,

    last_completed_date = v_today;

  RETURN row_to_json(v_goal);

END;
$$;

REVOKE ALL ON FUNCTION
goat_private.finish_goal(uuid, uuid)
FROM PUBLIC, anon, authenticated;


-- ============================================
-- COMPLETE CHECK-OFF GOAL
-- ============================================

CREATE OR REPLACE FUNCTION goat_private.complete_checkoff(
  p_goal_id uuid
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user uuid := auth.uid();
  v_goal public.goals%ROWTYPE;
BEGIN

  IF v_user IS NULL THEN
    RAISE EXCEPTION 'Please sign in first.';
  END IF;

  -- Lock the goal to prevent simultaneous completion.
  SELECT *
  INTO v_goal
  FROM public.goals
  WHERE id = p_goal_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Goal not found.';
  END IF;

  IF v_goal.assigned_to IS DISTINCT FROM v_user THEN
    RAISE EXCEPTION
      'Only the assigned user can complete this goal.';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.friendships f
    WHERE f.id = v_goal.friendship_id
      AND (
        f.user_a_id = v_user
        OR f.user_b_id = v_user
      )
  ) THEN
    RAISE EXCEPTION 'Access denied.';
  END IF;

  IF v_goal.is_verifiable IS DISTINCT FROM false THEN
    RAISE EXCEPTION
      'This goal requires photo verification.';
  END IF;

  -- Return an already completed goal without
  -- awarding additional points.
  IF v_goal.completed_at IS NOT NULL THEN
    RETURN row_to_json(v_goal);
  END IF;

  RETURN goat_private.finish_goal(
    p_goal_id,
    v_user
  );

END;
$$;

REVOKE ALL ON FUNCTION
goat_private.complete_checkoff(uuid)
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION
goat_private.complete_checkoff(uuid)
TO authenticated;


-- ============================================
-- PHOTO PROOF REVIEW
-- ============================================

CREATE OR REPLACE FUNCTION goat_private.review_proof(
  p_proof_id uuid,
  p_approve boolean
)
RETURNS json
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_reviewer uuid := auth.uid();
  v_goal_id uuid;
  v_goal public.goals%ROWTYPE;
  v_proof public.goal_proofs%ROWTYPE;
BEGIN

  IF v_reviewer IS NULL THEN
    RAISE EXCEPTION 'Please sign in first.';
  END IF;

  IF p_approve IS NULL THEN
    RAISE EXCEPTION 'Invalid review decision.';
  END IF;

  SELECT goal_id
  INTO v_goal_id
  FROM public.goal_proofs
  WHERE id = p_proof_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Proof not found.';
  END IF;

  -- Lock the goal first.
  SELECT *
  INTO v_goal
  FROM public.goals
  WHERE id = v_goal_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Goal not found.';
  END IF;

  -- The reviewer must be the other person
  -- in the friendship.
  IF NOT EXISTS (
    SELECT 1
    FROM public.friendships f
    WHERE f.id = v_goal.friendship_id
      AND (
        (
          f.user_a_id = v_reviewer
          AND f.user_b_id = v_goal.assigned_to
        )
        OR
        (
          f.user_b_id = v_reviewer
          AND f.user_a_id = v_goal.assigned_to
        )
      )
  )
  OR v_reviewer IS NOT DISTINCT FROM v_goal.assigned_to
  THEN
    RAISE EXCEPTION
      'Only the other friendship member can review this proof.';
  END IF;

  IF v_goal.is_verifiable IS DISTINCT FROM true THEN
    RAISE EXCEPTION
      'This goal does not require photo verification.';
  END IF;

  IF v_goal.completed_at IS NOT NULL
     OR v_goal.completed_by IS NOT NULL THEN
    RAISE EXCEPTION
      'This goal has already been completed.';
  END IF;

  -- Lock the submitted proof.
  SELECT *
  INTO v_proof
  FROM public.goal_proofs
  WHERE id = p_proof_id
    AND goal_id = v_goal_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Proof not found.';
  END IF;

  IF v_proof.submitted_by
     IS DISTINCT FROM v_goal.assigned_to THEN
    RAISE EXCEPTION
      'Invalid proof submitter.';
  END IF;

  IF v_proof.status IS DISTINCT FROM 'pending' THEN
    RAISE EXCEPTION
      'This proof has already been reviewed.';
  END IF;

  IF NULLIF(TRIM(v_proof.image_url), '') IS NULL THEN
    RAISE EXCEPTION 'No proof image was submitted.';
  END IF;

  IF p_approve THEN

    UPDATE public.goal_proofs
    SET
      status = 'approved',
      reviewed_at = now()
    WHERE id = p_proof_id;

    -- Complete goal and award reward in the
    -- same transaction.
    PERFORM goat_private.finish_goal(
      v_goal.id,
      v_goal.assigned_to
    );

    -- Close any other pending submissions
    -- for the now-completed goal.
    UPDATE public.goal_proofs
    SET
      status = 'declined',
      reviewed_at = now()
    WHERE goal_id = v_goal.id
      AND id <> p_proof_id
      AND status = 'pending';

    RETURN json_build_object(
      'success', true,
      'goal_id', v_goal.id,
      'proof_id', p_proof_id,
      'status', 'approved'
    );

  ELSE

    UPDATE public.goal_proofs
    SET
      status = 'declined',
      reviewed_at = now()
    WHERE id = p_proof_id;

    RETURN json_build_object(
      'success', true,
      'goal_id', v_goal.id,
      'proof_id', p_proof_id,
      'status', 'declined'
    );

  END IF;

END;
$$;

REVOKE ALL ON FUNCTION
goat_private.review_proof(uuid, boolean)
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION
goat_private.review_proof(uuid, boolean)
TO authenticated;


-- ============================================
-- PUBLIC RPC WRAPPERS
-- ============================================

CREATE OR REPLACE FUNCTION public.approve_goal_proof(
  proof_id_input uuid
)
RETURNS json
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT goat_private.review_proof(
    proof_id_input,
    true
  );
$$;


CREATE OR REPLACE FUNCTION public.decline_goal_proof(
  proof_id_input uuid
)
RETURNS json
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT goat_private.review_proof(
    proof_id_input,
    false
  );
$$;


CREATE OR REPLACE FUNCTION public.complete_checkoff_goal(
  goal_id_input uuid
)
RETURNS json
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $$
  SELECT goat_private.complete_checkoff(
    goal_id_input
  );
$$;


REVOKE EXECUTE ON FUNCTION
public.approve_goal_proof(uuid)
FROM PUBLIC, anon;

REVOKE EXECUTE ON FUNCTION
public.decline_goal_proof(uuid)
FROM PUBLIC, anon;

REVOKE EXECUTE ON FUNCTION
public.complete_checkoff_goal(uuid)
FROM PUBLIC, anon;


GRANT EXECUTE ON FUNCTION
public.approve_goal_proof(uuid)
TO authenticated;

GRANT EXECUTE ON FUNCTION
public.decline_goal_proof(uuid)
TO authenticated;

GRANT EXECUTE ON FUNCTION
public.complete_checkoff_goal(uuid)
TO authenticated;


-- ============================================
-- CLEAN UP GOAL CREATION POLICY
-- ============================================

DROP POLICY IF EXISTS
"Users can create goals"
ON public.goals;

CREATE POLICY "Users can create goals"
ON public.goals
FOR INSERT
TO authenticated
WITH CHECK (

  created_by = auth.uid()

  AND completed_by IS NULL
  AND completed_at IS NULL

  AND EXISTS (
    SELECT 1
    FROM public.friendships f
    WHERE f.id = goals.friendship_id

      AND (
        f.user_a_id = auth.uid()
        OR f.user_b_id = auth.uid()
      )

      AND (
        goals.assigned_to = f.user_a_id
        OR goals.assigned_to = f.user_b_id
      )
  )
);


-- ============================================
-- CLEAN UP PHOTO SUBMISSION POLICIES
-- ============================================

DROP POLICY IF EXISTS
"Assigned users can submit proofs"
ON public.goal_proofs;

DROP POLICY IF EXISTS
"Users can submit proofs for their own goals"
ON public.goal_proofs;

CREATE POLICY "Assigned users can submit eligible proofs"
ON public.goal_proofs
FOR INSERT
TO authenticated
WITH CHECK (

  submitted_by = auth.uid()
  AND status = 'pending'
  AND reviewed_at IS NULL

  AND NULLIF(TRIM(image_url), '') IS NOT NULL

  AND EXISTS (
    SELECT 1
    FROM public.goals g

    JOIN public.friendships f
      ON f.id = g.friendship_id

    WHERE g.id = goal_proofs.goal_id
      AND g.assigned_to = auth.uid()
      AND g.is_verifiable = true
      AND g.completed_at IS NULL
      AND g.completed_by IS NULL

      AND (
        f.user_a_id = auth.uid()
        OR f.user_b_id = auth.uid()
      )
  )
);


-- ============================================
-- PREVENT DIRECT CLIENT-SIDE APPROVAL
-- ============================================

DROP POLICY IF EXISTS
"Friends can review each other's proofs"
ON public.goal_proofs;

DROP POLICY IF EXISTS
"Goal creators can review proofs"
ON public.goal_proofs;

DROP POLICY IF EXISTS
"Users can update their own goals"
ON public.goals;

REVOKE UPDATE ON public.goals
FROM PUBLIC, anon, authenticated;

REVOKE UPDATE ON public.goal_proofs
FROM PUBLIC, anon, authenticated;


-- Refresh the REST API schema.
NOTIFY pgrst, 'reload schema';
