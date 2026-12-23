-- ============================================
-- SECURE REWARDS AND SHOP TRANSACTIONS
-- ============================================

CREATE SCHEMA IF NOT EXISTS goat_private;

GRANT USAGE ON SCHEMA goat_private TO authenticated;


-- ============================================
-- 1. DATABASE INTEGRITY CONSTRAINTS
-- ============================================

ALTER TABLE public.user_stats
ADD CONSTRAINT user_stats_points_nonnegative
CHECK (points >= 0);

ALTER TABLE public.pet_items
ADD CONSTRAINT pet_items_cost_nonnegative
CHECK (cost >= 0);


-- ============================================
-- 2. ATOMIC ITEM PURCHASE
-- ============================================

CREATE OR REPLACE FUNCTION goat_private.purchase_pet_item(
    p_item_id uuid
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_user_id uuid := auth.uid();
    v_item public.pet_items%ROWTYPE;
    v_purchased public.user_pet_items%ROWTYPE;
    v_points integer;
    v_remaining integer;
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Please sign in first.';
    END IF;

    -- Lock the user's balance to serialize purchases.
    SELECT s.points
    INTO v_points
    FROM public.user_stats s
    WHERE s.user_id = v_user_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'User stats could not be found.';
    END IF;

    -- Read the real price from the database.
    SELECT *
    INTO v_item
    FROM public.pet_items
    WHERE id = p_item_id
    FOR SHARE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'This item does not exist.';
    END IF;

    -- Prevent duplicate purchases.
    IF EXISTS (
        SELECT 1
        FROM public.user_pet_items
        WHERE user_id = v_user_id
        AND item_id = p_item_id
    ) THEN
        RAISE EXCEPTION 'You already own this item.';
    END IF;

    -- Validate affordability.
    IF v_points < v_item.cost THEN
        RAISE EXCEPTION
            'You need % more coins.',
            v_item.cost - v_points;
    END IF;

    -- Deduct the actual item price.
    UPDATE public.user_stats
    SET points = points - v_item.cost
    WHERE user_id = v_user_id
    AND points >= v_item.cost
    RETURNING points INTO v_remaining;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Insufficient coins.';
    END IF;

    -- Grant ownership.
    INSERT INTO public.user_pet_items (
        user_id,
        item_id
    )
    VALUES (
        v_user_id,
        p_item_id
    )
    RETURNING * INTO v_purchased;

    -- Both operations succeed or both roll back.
    RETURN jsonb_build_object(
        'purchasedItem', to_jsonb(v_purchased),
        'item', to_jsonb(v_item),
        'remainingCoins', v_remaining
    );
END;
$$;


-- ============================================
-- 3. SECURE EQUIPPING AND UNEQUIPPING
-- ============================================

CREATE OR REPLACE FUNCTION goat_private.set_pet_item(
    p_friendship_id uuid,
    p_item_name text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_user_id uuid := auth.uid();
    v_pet public.pets%ROWTYPE;
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Please sign in first.';
    END IF;

    -- Only friendship members can modify their pet.
    IF NOT EXISTS (
        SELECT 1
        FROM public.friendships f
        WHERE f.id = p_friendship_id
        AND (
            f.user_a_id = v_user_id
            OR f.user_b_id = v_user_id
        )
    ) THEN
        RAISE EXCEPTION 'Access denied.';
    END IF;

    -- NULL means unequip.
    -- Otherwise, verify actual item ownership.
    IF p_item_name IS NOT NULL THEN
        IF NOT EXISTS (
            SELECT 1
            FROM public.user_pet_items ui
            JOIN public.pet_items pi
                ON pi.id = ui.item_id
            WHERE ui.user_id = v_user_id
            AND pi.name = p_item_name
        ) THEN
            RAISE EXCEPTION
                'You must own this item before equipping it.';
        END IF;
    END IF;

    UPDATE public.pets p
    SET equipped_item = p_item_name
    WHERE p.friendship_id = p_friendship_id
    AND EXISTS (
        SELECT 1
        FROM public.friendships f
        WHERE f.id = p.friendship_id
        AND (
            f.user_a_id = v_user_id
            OR f.user_b_id = v_user_id
        )
    )
    RETURNING p.* INTO v_pet;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Pet could not be found.';
    END IF;

    RETURN to_jsonb(v_pet);
END;
$$;


-- ============================================
-- 4. PUBLIC RPC WRAPPERS
-- ============================================

CREATE OR REPLACE FUNCTION public.purchase_pet_item(
    item_id_input uuid
)
RETURNS jsonb
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $$
    SELECT goat_private.purchase_pet_item(
        item_id_input
    );
$$;


CREATE OR REPLACE FUNCTION public.set_pet_item(
    friendship_id_input uuid,
    item_name_input text
)
RETURNS jsonb
LANGUAGE sql
SECURITY INVOKER
SET search_path = ''
AS $$
    SELECT goat_private.set_pet_item(
        friendship_id_input,
        item_name_input
    );
$$;


-- ============================================
-- 5. RESTRICT FUNCTION ACCESS
-- ============================================

REVOKE ALL ON FUNCTION
    goat_private.purchase_pet_item(uuid)
FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION
    goat_private.set_pet_item(uuid, text)
FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION
    public.purchase_pet_item(uuid)
FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION
    public.set_pet_item(uuid, text)
FROM PUBLIC, anon, authenticated;


GRANT EXECUTE ON FUNCTION
    goat_private.purchase_pet_item(uuid)
TO authenticated;

GRANT EXECUTE ON FUNCTION
    goat_private.set_pet_item(uuid, text)
TO authenticated;

GRANT EXECUTE ON FUNCTION
    public.purchase_pet_item(uuid)
TO authenticated;

GRANT EXECUTE ON FUNCTION
    public.set_pet_item(uuid, text)
TO authenticated;


-- ============================================
-- 6. REMOVE INSECURE WRITE POLICIES
-- ============================================

DROP POLICY IF EXISTS
    "Users can create their stats"
ON public.user_stats;

DROP POLICY IF EXISTS
    "Users can update their stats"
ON public.user_stats;

DROP POLICY IF EXISTS
    "Users can purchase pet items"
ON public.user_pet_items;

DROP POLICY IF EXISTS
    "Users can create their pet"
ON public.pets;

DROP POLICY IF EXISTS
    "Users can update their pet"
ON public.pets;


-- ============================================
-- 7. BLOCK DIRECT CLIENT WRITES
-- ============================================

REVOKE INSERT, UPDATE, DELETE, TRUNCATE
ON public.user_stats,
   public.user_pet_items,
   public.pet_items,
   public.pets
FROM PUBLIC, anon, authenticated;

-- Preserve authenticated reads under existing RLS.
GRANT SELECT
ON public.user_stats,
   public.user_pet_items,
   public.pet_items,
   public.pets
TO authenticated;

NOTIFY pgrst, 'reload schema';