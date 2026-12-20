


SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;


CREATE SCHEMA IF NOT EXISTS "public";


ALTER SCHEMA "public" OWNER TO "pg_database_owner";


COMMENT ON SCHEMA "public" IS 'standard public schema';



CREATE OR REPLACE FUNCTION "public"."approve_goal_proof"("proof_id_input" "uuid") RETURNS json
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
declare
  proof_record goal_proofs%rowtype;
  goal_record goals%rowtype;
  friendship_record friendships%rowtype;
  reviewer_id uuid;
  assigned_user_id uuid;
  existing_stats user_stats%rowtype;
  today_date date;
  new_streak integer;
begin

  /*
   * Get current user.
   */
  reviewer_id := auth.uid();

  if reviewer_id is null then
    raise exception 'You must be logged in.';
  end if;


  /*
   * Get proof.
   */
  select *
  into proof_record
  from goal_proofs
  where id = proof_id_input;

  if proof_record.id is null then
    raise exception 'Proof not found.';
  end if;


  /*
   * Get goal.
   */
  select *
  into goal_record
  from goals
  where id = proof_record.goal_id;

  if goal_record.id is null then
    raise exception 'Goal not found.';
  end if;


  /*
   * Get friendship.
   */
  select *
  into friendship_record
  from friendships
  where id = goal_record.friendship_id;

  if friendship_record.id is null then
    raise exception 'Friendship not found.';
  end if;


  /*
   * Make sure reviewer is part of the friendship.
   */
  if reviewer_id <> friendship_record.user_a_id
     and reviewer_id <> friendship_record.user_b_id then

    raise exception 'You are not part of this friendship.';

  end if;


  /*
   * The reviewer cannot approve their own proof.
   */
  if proof_record.submitted_by = reviewer_id then
    raise exception 'You cannot approve your own proof.';
  end if;


  /*
   * Only pending proofs can be approved.
   */
  if proof_record.status <> 'pending' then
    raise exception 'This proof has already been reviewed.';
  end if;


  /*
   * Assigned user.
   */
  assigned_user_id := goal_record.assigned_to;


  /*
   * Approve proof.
   */
  update goal_proofs
  set
    status = 'approved',
    reviewed_at = now()
  where id = proof_id_input;


  /*
   * Complete goal.
   */
  update goals
  set
    completed_by = assigned_user_id,
    completed_at = now()
  where id = goal_record.id
    and completed_at is null;


  /*
   * Get existing stats.
   */
  select *
  into existing_stats
  from user_stats
  where user_id = assigned_user_id;


  /*
   * Calculate streak.
   */
  today_date := current_date;

  if existing_stats.user_id is null then

    new_streak := 1;

  elsif existing_stats.last_completed_date = today_date then

    new_streak := existing_stats.streak_days;

  elsif existing_stats.last_completed_date =
        today_date - interval '1 day' then

    new_streak := existing_stats.streak_days + 1;

  else

    new_streak := 1;

  end if;


  /*
   * Update stats for the person who completed the goal.
   */
  insert into user_stats (
    user_id,
    points,
    streak_days,
    last_completed_date
  )
  values (
    assigned_user_id,
    coalesce(existing_stats.points, 0) + 10,
    new_streak,
    today_date
  )
  on conflict (user_id)
  do update set
    points = excluded.points,
    streak_days = excluded.streak_days,
    last_completed_date = excluded.last_completed_date;


  return json_build_object(
    'success', true,
    'goal_id', goal_record.id,
    'proof_id', proof_record.id
  );

end;
$$;


ALTER FUNCTION "public"."approve_goal_proof"("proof_id_input" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."create_pet_for_friendship"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
begin
  insert into public.pets (friendship_id)
  values (new.id);

  return new;
end;
$$;


ALTER FUNCTION "public"."create_pet_for_friendship"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."decline_goal_proof"("proof_id_input" "uuid") RETURNS json
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
declare
  proof_record goal_proofs%rowtype;
  goal_record goals%rowtype;
  friendship_record friendships%rowtype;
  reviewer_id uuid;
begin

  reviewer_id := auth.uid();

  if reviewer_id is null then
    raise exception 'You must be logged in.';
  end if;


  /*
   * Get proof.
   */
  select *
  into proof_record
  from goal_proofs
  where id = proof_id_input;

  if proof_record.id is null then
    raise exception 'Proof not found.';
  end if;


  /*
   * Get goal.
   */
  select *
  into goal_record
  from goals
  where id = proof_record.goal_id;

  if goal_record.id is null then
    raise exception 'Goal not found.';
  end if;


  /*
   * Get friendship.
   */
  select *
  into friendship_record
  from friendships
  where id = goal_record.friendship_id;

  if friendship_record.id is null then
    raise exception 'Friendship not found.';
  end if;


  /*
   * Reviewer must be part of friendship.
   */
  if reviewer_id <> friendship_record.user_a_id
     and reviewer_id <> friendship_record.user_b_id then

    raise exception 'You are not part of this friendship.';

  end if;


  /*
   * Cannot review your own proof.
   */
  if proof_record.submitted_by = reviewer_id then
    raise exception 'You cannot decline your own proof.';
  end if;


  /*
   * Only pending proofs can be declined.
   */
  if proof_record.status <> 'pending' then
    raise exception 'This proof has already been reviewed.';
  end if;


  /*
   * Decline proof.
   */
  update goal_proofs
  set
    status = 'declined',
    reviewed_at = now()
  where id = proof_id_input;


  return json_build_object(
    'success', true,
    'proof_id', proof_record.id
  );

end;
$$;


ALTER FUNCTION "public"."decline_goal_proof"("proof_id_input" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."handle_new_user"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
begin
  insert into public.profiles (id, username)
  values (
    new.id,
    new.raw_user_meta_data ->> 'username'
  );

  return new;
end;
$$;


ALTER FUNCTION "public"."handle_new_user"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."handle_new_user_stats"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
begin
  insert into public.user_stats (
    user_id,
    points,
    streak_days,
    last_completed_date
  )
  values (
    new.id,
    300,
    0,
    null
  );

  return new;
end;
$$;


ALTER FUNCTION "public"."handle_new_user_stats"() OWNER TO "postgres";

SET default_tablespace = '';

SET default_table_access_method = "heap";


CREATE TABLE IF NOT EXISTS "public"."friend_requests" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "sender_id" "uuid" NOT NULL,
    "receiver_id" "uuid" NOT NULL,
    "status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "friend_requests_status_check" CHECK (("status" = ANY (ARRAY['pending'::"text", 'accepted'::"text", 'declined'::"text"]))),
    CONSTRAINT "no_self_friend_request" CHECK (("sender_id" <> "receiver_id"))
);


ALTER TABLE "public"."friend_requests" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."friendships" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_a_id" "uuid" NOT NULL,
    "user_b_id" "uuid",
    "pairing_code" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"(),
    CONSTRAINT "different_users" CHECK ((("user_b_id" IS NULL) OR ("user_a_id" <> "user_b_id")))
);


ALTER TABLE "public"."friendships" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."goal_proofs" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "goal_id" "uuid" NOT NULL,
    "submitted_by" "uuid" NOT NULL,
    "image_url" "text" NOT NULL,
    "status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "submitted_at" timestamp with time zone DEFAULT "now"(),
    "reviewed_at" timestamp with time zone,
    CONSTRAINT "goal_proofs_status_check" CHECK (("status" = ANY (ARRAY['pending'::"text", 'approved'::"text", 'declined'::"text"])))
);


ALTER TABLE "public"."goal_proofs" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."goals" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "friendship_id" "uuid" NOT NULL,
    "created_by" "uuid" NOT NULL,
    "title" "text" NOT NULL,
    "description" "text",
    "is_verifiable" boolean DEFAULT false NOT NULL,
    "completed_by" "uuid",
    "completed_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"(),
    "assigned_to" "uuid"
);


ALTER TABLE "public"."goals" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."pet_items" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "name" "text" NOT NULL,
    "emoji" "text" NOT NULL,
    "cost" integer NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."pet_items" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."pets" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "friendship_id" "uuid" NOT NULL,
    "name" "text" DEFAULT 'Buddy'::"text" NOT NULL,
    "health" integer DEFAULT 100 NOT NULL,
    "equipped_item" "text",
    "created_at" timestamp with time zone DEFAULT "now"(),
    CONSTRAINT "pets_health_check" CHECK ((("health" >= 0) AND ("health" <= 100)))
);


ALTER TABLE "public"."pets" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."profiles" (
    "id" "uuid" NOT NULL,
    "username" "text",
    "created_at" timestamp with time zone DEFAULT "now"(),
    "pairing_code" "text"
);


ALTER TABLE "public"."profiles" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."user_pet_items" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "item_id" "uuid" NOT NULL,
    "purchased_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."user_pet_items" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."user_stats" (
    "user_id" "uuid" NOT NULL,
    "points" integer DEFAULT 0 NOT NULL,
    "streak_days" integer DEFAULT 0 NOT NULL,
    "last_completed_date" "date",
    "created_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."user_stats" OWNER TO "postgres";


ALTER TABLE ONLY "public"."friend_requests"
    ADD CONSTRAINT "friend_requests_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."friendships"
    ADD CONSTRAINT "friendships_pairing_code_key" UNIQUE ("pairing_code");



ALTER TABLE ONLY "public"."friendships"
    ADD CONSTRAINT "friendships_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."goal_proofs"
    ADD CONSTRAINT "goal_proofs_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."goals"
    ADD CONSTRAINT "goals_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."pet_items"
    ADD CONSTRAINT "pet_items_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."pets"
    ADD CONSTRAINT "pets_friendship_id_key" UNIQUE ("friendship_id");



ALTER TABLE ONLY "public"."pets"
    ADD CONSTRAINT "pets_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."profiles"
    ADD CONSTRAINT "profiles_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."profiles"
    ADD CONSTRAINT "profiles_username_key" UNIQUE ("username");



ALTER TABLE ONLY "public"."user_pet_items"
    ADD CONSTRAINT "user_pet_items_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."user_pet_items"
    ADD CONSTRAINT "user_pet_items_user_id_item_id_key" UNIQUE ("user_id", "item_id");



ALTER TABLE ONLY "public"."user_stats"
    ADD CONSTRAINT "user_stats_pkey" PRIMARY KEY ("user_id");



CREATE UNIQUE INDEX "friendships_unique_pair" ON "public"."friendships" USING "btree" (LEAST("user_a_id", "user_b_id"), GREATEST("user_a_id", "user_b_id"));



CREATE UNIQUE INDEX "profiles_pairing_code_unique" ON "public"."profiles" USING "btree" ("pairing_code") WHERE ("pairing_code" IS NOT NULL);



CREATE OR REPLACE TRIGGER "create_pet_after_friendship" AFTER INSERT ON "public"."friendships" FOR EACH ROW EXECUTE FUNCTION "public"."create_pet_for_friendship"();



ALTER TABLE ONLY "public"."friend_requests"
    ADD CONSTRAINT "friend_requests_receiver_id_fkey" FOREIGN KEY ("receiver_id") REFERENCES "public"."profiles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."friend_requests"
    ADD CONSTRAINT "friend_requests_sender_id_fkey" FOREIGN KEY ("sender_id") REFERENCES "public"."profiles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."friendships"
    ADD CONSTRAINT "friendships_user_a_id_fkey" FOREIGN KEY ("user_a_id") REFERENCES "public"."profiles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."friendships"
    ADD CONSTRAINT "friendships_user_b_id_fkey" FOREIGN KEY ("user_b_id") REFERENCES "public"."profiles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."goal_proofs"
    ADD CONSTRAINT "goal_proofs_goal_id_fkey" FOREIGN KEY ("goal_id") REFERENCES "public"."goals"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."goal_proofs"
    ADD CONSTRAINT "goal_proofs_submitted_by_fkey" FOREIGN KEY ("submitted_by") REFERENCES "public"."profiles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."goals"
    ADD CONSTRAINT "goals_completed_by_fkey" FOREIGN KEY ("completed_by") REFERENCES "public"."profiles"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."goals"
    ADD CONSTRAINT "goals_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "public"."profiles"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."goals"
    ADD CONSTRAINT "goals_friendship_id_fkey" FOREIGN KEY ("friendship_id") REFERENCES "public"."friendships"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."pets"
    ADD CONSTRAINT "pets_friendship_id_fkey" FOREIGN KEY ("friendship_id") REFERENCES "public"."friendships"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."profiles"
    ADD CONSTRAINT "profiles_id_fkey" FOREIGN KEY ("id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."user_pet_items"
    ADD CONSTRAINT "user_pet_items_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "public"."pet_items"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."user_pet_items"
    ADD CONSTRAINT "user_pet_items_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."user_stats"
    ADD CONSTRAINT "user_stats_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."profiles"("id") ON DELETE CASCADE;



CREATE POLICY "Anyone can view pet items" ON "public"."pet_items" FOR SELECT TO "authenticated" USING (true);



CREATE POLICY "Assigned users can submit proofs" ON "public"."goal_proofs" FOR INSERT TO "authenticated" WITH CHECK ((("submitted_by" = "auth"."uid"()) AND (EXISTS ( SELECT 1
   FROM "public"."goals" "g"
  WHERE (("g"."id" = "goal_proofs"."goal_id") AND ("g"."assigned_to" = "auth"."uid"()) AND ("g"."assigned_to" IS NOT NULL) AND ("g"."created_by" IS NOT NULL) AND ("g"."created_by" <> "g"."assigned_to"))))));



CREATE POLICY "Friends can review each other's proofs" ON "public"."goal_proofs" FOR UPDATE TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM ("public"."goals" "g"
     JOIN "public"."friendships" "f" ON (("f"."id" = "g"."friendship_id")))
  WHERE (("g"."id" = "goal_proofs"."goal_id") AND ("goal_proofs"."submitted_by" = "g"."assigned_to") AND ((("f"."user_a_id" = "auth"."uid"()) AND ("f"."user_b_id" = "g"."assigned_to")) OR (("f"."user_b_id" = "auth"."uid"()) AND ("f"."user_a_id" = "g"."assigned_to"))))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM ("public"."goals" "g"
     JOIN "public"."friendships" "f" ON (("f"."id" = "g"."friendship_id")))
  WHERE (("g"."id" = "goal_proofs"."goal_id") AND ("goal_proofs"."submitted_by" = "g"."assigned_to") AND ((("f"."user_a_id" = "auth"."uid"()) AND ("f"."user_b_id" = "g"."assigned_to")) OR (("f"."user_b_id" = "auth"."uid"()) AND ("f"."user_a_id" = "g"."assigned_to")))))));



CREATE POLICY "Goal creators can review proofs" ON "public"."goal_proofs" FOR UPDATE TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."goals" "g"
  WHERE (("g"."id" = "goal_proofs"."goal_id") AND ("g"."created_by" = "auth"."uid"()) AND ("g"."assigned_to" IS NOT NULL) AND ("g"."created_by" <> "g"."assigned_to") AND ("goal_proofs"."submitted_by" = "g"."assigned_to"))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."goals" "g"
  WHERE (("g"."id" = "goal_proofs"."goal_id") AND ("g"."created_by" = "auth"."uid"()) AND ("g"."assigned_to" IS NOT NULL) AND ("g"."created_by" <> "g"."assigned_to") AND ("goal_proofs"."submitted_by" = "g"."assigned_to")))));



CREATE POLICY "Receivers can update friend requests" ON "public"."friend_requests" FOR UPDATE TO "authenticated" USING (("receiver_id" = "auth"."uid"())) WITH CHECK (("receiver_id" = "auth"."uid"()));



CREATE POLICY "Users can create friendships" ON "public"."friendships" FOR INSERT TO "authenticated" WITH CHECK ((("auth"."uid"() = "user_a_id") OR ("auth"."uid"() = "user_b_id")));



CREATE POLICY "Users can create goals" ON "public"."goals" FOR INSERT TO "authenticated" WITH CHECK ((("created_by" = "auth"."uid"()) AND (EXISTS ( SELECT 1
   FROM "public"."friendships" "f"
  WHERE (("f"."id" = "goals"."friendship_id") AND (("f"."user_a_id" = "auth"."uid"()) OR ("f"."user_b_id" = "auth"."uid"())))))));



CREATE POLICY "Users can create their pet" ON "public"."pets" FOR INSERT TO "authenticated" WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."friendships" "f"
  WHERE (("f"."id" = "pets"."friendship_id") AND (("f"."user_a_id" = "auth"."uid"()) OR ("f"."user_b_id" = "auth"."uid"()))))));



CREATE POLICY "Users can create their stats" ON "public"."user_stats" FOR INSERT TO "authenticated" WITH CHECK (("user_id" = "auth"."uid"()));



CREATE POLICY "Users can delete their friend requests" ON "public"."friend_requests" FOR DELETE TO "authenticated" USING ((("sender_id" = "auth"."uid"()) OR ("receiver_id" = "auth"."uid"())));



CREATE POLICY "Users can join friendships" ON "public"."friendships" FOR UPDATE TO "authenticated" USING (("user_b_id" IS NULL)) WITH CHECK (("auth"."uid"() = "user_b_id"));



CREATE POLICY "Users can purchase pet items" ON "public"."user_pet_items" FOR INSERT TO "authenticated" WITH CHECK (("auth"."uid"() = "user_id"));



CREATE POLICY "Users can send friend requests" ON "public"."friend_requests" FOR INSERT TO "authenticated" WITH CHECK (("sender_id" = "auth"."uid"()));



CREATE POLICY "Users can submit proofs for their own goals" ON "public"."goal_proofs" FOR INSERT TO "authenticated" WITH CHECK ((("submitted_by" = "auth"."uid"()) AND (EXISTS ( SELECT 1
   FROM ("public"."goals" "g"
     JOIN "public"."friendships" "f" ON (("f"."id" = "g"."friendship_id")))
  WHERE (("g"."id" = "goal_proofs"."goal_id") AND ("g"."assigned_to" = "auth"."uid"()) AND (("f"."user_a_id" = "auth"."uid"()) OR ("f"."user_b_id" = "auth"."uid"())))))));



CREATE POLICY "Users can update their own goals" ON "public"."goals" FOR UPDATE TO "authenticated" USING (("created_by" = "auth"."uid"())) WITH CHECK (("created_by" = "auth"."uid"()));



CREATE POLICY "Users can update their own profile" ON "public"."profiles" FOR UPDATE TO "authenticated" USING (("auth"."uid"() = "id")) WITH CHECK (("auth"."uid"() = "id"));



CREATE POLICY "Users can update their pet" ON "public"."pets" FOR UPDATE TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."friendships" "f"
  WHERE (("f"."id" = "pets"."friendship_id") AND (("f"."user_a_id" = "auth"."uid"()) OR ("f"."user_b_id" = "auth"."uid"()))))));



CREATE POLICY "Users can update their stats" ON "public"."user_stats" FOR UPDATE TO "authenticated" USING (("user_id" = "auth"."uid"()));



CREATE POLICY "Users can view goal proofs" ON "public"."goal_proofs" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM ("public"."goals" "g"
     JOIN "public"."friendships" "f" ON (("f"."id" = "g"."friendship_id")))
  WHERE (("g"."id" = "goal_proofs"."goal_id") AND (("f"."user_a_id" = "auth"."uid"()) OR ("f"."user_b_id" = "auth"."uid"()))))));



CREATE POLICY "Users can view profiles" ON "public"."profiles" FOR SELECT TO "authenticated" USING (true);



CREATE POLICY "Users can view their friend requests" ON "public"."friend_requests" FOR SELECT TO "authenticated" USING ((("sender_id" = "auth"."uid"()) OR ("receiver_id" = "auth"."uid"())));



CREATE POLICY "Users can view their friendships" ON "public"."friendships" FOR SELECT TO "authenticated" USING ((("auth"."uid"() = "user_a_id") OR ("auth"."uid"() = "user_b_id")));



CREATE POLICY "Users can view their goals" ON "public"."goals" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."friendships" "f"
  WHERE (("f"."id" = "goals"."friendship_id") AND (("f"."user_a_id" = "auth"."uid"()) OR ("f"."user_b_id" = "auth"."uid"()))))));



CREATE POLICY "Users can view their own pet items" ON "public"."user_pet_items" FOR SELECT TO "authenticated" USING (("auth"."uid"() = "user_id"));



CREATE POLICY "Users can view their pet" ON "public"."pets" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."friendships" "f"
  WHERE (("f"."id" = "pets"."friendship_id") AND (("f"."user_a_id" = "auth"."uid"()) OR ("f"."user_b_id" = "auth"."uid"()))))));



CREATE POLICY "Users can view their stats" ON "public"."user_stats" FOR SELECT TO "authenticated" USING (("user_id" = "auth"."uid"()));



ALTER TABLE "public"."friend_requests" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."friendships" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."goal_proofs" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."goals" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."pet_items" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."pets" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."profiles" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."user_pet_items" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."user_stats" ENABLE ROW LEVEL SECURITY;


GRANT USAGE ON SCHEMA "public" TO "postgres";
GRANT USAGE ON SCHEMA "public" TO "anon";
GRANT USAGE ON SCHEMA "public" TO "authenticated";
GRANT USAGE ON SCHEMA "public" TO "service_role";



GRANT ALL ON FUNCTION "public"."approve_goal_proof"("proof_id_input" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."approve_goal_proof"("proof_id_input" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."approve_goal_proof"("proof_id_input" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."create_pet_for_friendship"() TO "anon";
GRANT ALL ON FUNCTION "public"."create_pet_for_friendship"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."create_pet_for_friendship"() TO "service_role";



GRANT ALL ON FUNCTION "public"."decline_goal_proof"("proof_id_input" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."decline_goal_proof"("proof_id_input" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."decline_goal_proof"("proof_id_input" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."handle_new_user"() TO "anon";
GRANT ALL ON FUNCTION "public"."handle_new_user"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."handle_new_user"() TO "service_role";



GRANT ALL ON FUNCTION "public"."handle_new_user_stats"() TO "anon";
GRANT ALL ON FUNCTION "public"."handle_new_user_stats"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."handle_new_user_stats"() TO "service_role";



GRANT ALL ON TABLE "public"."friend_requests" TO "anon";
GRANT ALL ON TABLE "public"."friend_requests" TO "authenticated";
GRANT ALL ON TABLE "public"."friend_requests" TO "service_role";



GRANT ALL ON TABLE "public"."friendships" TO "anon";
GRANT ALL ON TABLE "public"."friendships" TO "authenticated";
GRANT ALL ON TABLE "public"."friendships" TO "service_role";



GRANT ALL ON TABLE "public"."goal_proofs" TO "anon";
GRANT ALL ON TABLE "public"."goal_proofs" TO "authenticated";
GRANT ALL ON TABLE "public"."goal_proofs" TO "service_role";



GRANT ALL ON TABLE "public"."goals" TO "anon";
GRANT ALL ON TABLE "public"."goals" TO "authenticated";
GRANT ALL ON TABLE "public"."goals" TO "service_role";



GRANT ALL ON TABLE "public"."pet_items" TO "anon";
GRANT ALL ON TABLE "public"."pet_items" TO "authenticated";
GRANT ALL ON TABLE "public"."pet_items" TO "service_role";



GRANT ALL ON TABLE "public"."pets" TO "anon";
GRANT ALL ON TABLE "public"."pets" TO "authenticated";
GRANT ALL ON TABLE "public"."pets" TO "service_role";



GRANT ALL ON TABLE "public"."profiles" TO "anon";
GRANT ALL ON TABLE "public"."profiles" TO "authenticated";
GRANT ALL ON TABLE "public"."profiles" TO "service_role";



GRANT ALL ON TABLE "public"."user_pet_items" TO "anon";
GRANT ALL ON TABLE "public"."user_pet_items" TO "authenticated";
GRANT ALL ON TABLE "public"."user_pet_items" TO "service_role";



GRANT ALL ON TABLE "public"."user_stats" TO "anon";
GRANT ALL ON TABLE "public"."user_stats" TO "authenticated";
GRANT ALL ON TABLE "public"."user_stats" TO "service_role";



ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "service_role";







