-- Automatically generate pairing codes for new profiles.
ALTER TABLE public.profiles
ALTER COLUMN pairing_code
SET DEFAULT UPPER(
    SUBSTRING(REPLACE(gen_random_uuid()::text, '-', ''), 1, 12)
);

-- Generate codes for existing profiles that are missing them.
UPDATE public.profiles
SET pairing_code = UPPER(
    SUBSTRING(REPLACE(gen_random_uuid()::text, '-', ''), 1, 12)
)
WHERE pairing_code IS NULL
   OR TRIM(pairing_code) = '';

-- Prevent future profiles from having NULL codes.
ALTER TABLE public.profiles
ALTER COLUMN pairing_code SET NOT NULL;