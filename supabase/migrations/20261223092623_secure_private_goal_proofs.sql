-- =====================================================
-- PRIVATE GOAL PROOF STORAGE
-- =====================================================

-- Convert existing public URLs into storage object paths.
-- Existing photos and proof history are preserved.

UPDATE public.goal_proofs
SET image_url = regexp_replace(
    split_part(image_url, '?', 1),
    '^https?://[^/]+/storage/v1/object/public/goal-proofs/',
    ''
)
WHERE image_url ~
    '^https?://[^/]+/storage/v1/object/public/goal-proofs/';


-- =====================================================
-- REMOVE INSECURE STORAGE POLICIES
-- =====================================================

DROP POLICY IF EXISTS
    "Anyone can view goal proofs"
ON storage.objects;

DROP POLICY IF EXISTS
    "Authenticated users can view goal proofs"
ON storage.objects;

DROP POLICY IF EXISTS
    "Authenticated users can upload goal proofs"
ON storage.objects;


-- =====================================================
-- SECURE PHOTO UPLOADS
-- =====================================================

CREATE POLICY "Assigned users can upload goal proof images"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
    bucket_id = 'goal-proofs'

    AND (storage.foldername(name))[1] = auth.uid()::text

    AND name ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9]+[.]jpg$'

    AND EXISTS (
        SELECT 1
        FROM public.goals g
        JOIN public.friendships f
            ON f.id = g.friendship_id
        WHERE g.id::text = (storage.foldername(name))[2]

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


-- =====================================================
-- FRIENDSHIP-BASED PHOTO ACCESS
-- =====================================================

CREATE POLICY "Friendship members can access goal proof images"
ON storage.objects
FOR SELECT
TO authenticated
USING (
    bucket_id = 'goal-proofs'

    AND EXISTS (
        SELECT 1
        FROM public.goals g
        JOIN public.friendships f
            ON f.id = g.friendship_id

        WHERE g.id::text = (storage.foldername(name))[2]

        AND g.assigned_to::text =
            (storage.foldername(name))[1]

        AND (
            f.user_a_id = auth.uid()
            OR f.user_b_id = auth.uid()
        )

        AND (
            g.assigned_to = auth.uid()

            OR EXISTS (
                SELECT 1
                FROM public.goal_proofs p
                WHERE p.goal_id = g.id
                AND p.submitted_by = g.assigned_to
                AND p.image_url = storage.objects.name
            )
        )
    )
);


-- =====================================================
-- VALIDATE PROOF OBJECT REFERENCES
-- =====================================================

-- This private helper checks that a submitted proof
-- references a real storage object belonging to the user.

CREATE OR REPLACE FUNCTION goat_private.valid_proof_object(
    p_name text,
    p_goal_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
    SELECT
        auth.uid() IS NOT NULL

        AND p_name ~
            '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9]+[.]jpg$'

        AND split_part(p_name, '/', 1)
            = auth.uid()::text

        AND split_part(p_name, '/', 2)
            = p_goal_id::text

        AND EXISTS (
            SELECT 1
            FROM storage.objects o
            WHERE o.bucket_id = 'goal-proofs'
            AND o.name = p_name
            AND o.owner_id::text = auth.uid()::text
        );
$$;

REVOKE ALL ON FUNCTION
    goat_private.valid_proof_object(text, uuid)
FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION
    goat_private.valid_proof_object(text, uuid)
TO authenticated;


-- =====================================================
-- STRENGTHEN EXISTING PROOF INSERT POLICY
-- =====================================================

ALTER POLICY "Assigned users can submit eligible proofs"
ON public.goal_proofs
WITH CHECK (
    submitted_by = auth.uid()

    AND status = 'pending'
    AND reviewed_at IS NULL

    AND goat_private.valid_proof_object(
        image_url,
        goal_id
    )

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