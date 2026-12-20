-- Automatically create a profile for new users.
CREATE TRIGGER on_auth_user_created
AFTER INSERT ON auth.users
FOR EACH ROW
EXECUTE FUNCTION public.handle_new_user();

-- Automatically initialize user points and streaks.
CREATE TRIGGER on_auth_user_created_stats
AFTER INSERT ON auth.users
FOR EACH ROW
EXECUTE FUNCTION public.handle_new_user_stats();

-- Recreate the original photo proof storage bucket.
INSERT INTO storage.buckets (id, name, public)
VALUES ('goal-proofs', 'goal-proofs', true)
ON CONFLICT (id) DO NOTHING;

-- Restore original upload permissions.
CREATE POLICY "Authenticated users can upload goal proofs"
ON storage.objects
FOR INSERT
TO authenticated
WITH CHECK (
    bucket_id = 'goal-proofs'
    AND (storage.foldername(name))[1] = auth.uid()::text
);

-- Restore original read permissions.
CREATE POLICY "Anyone can view goal proofs"
ON storage.objects
FOR SELECT
TO public
USING (bucket_id = 'goal-proofs');

CREATE POLICY "Authenticated users can view goal proofs"
ON storage.objects
FOR SELECT
TO authenticated
USING (bucket_id = 'goal-proofs');
