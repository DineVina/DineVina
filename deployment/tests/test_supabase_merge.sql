-- Run after importing the snapshot into an isolated backend copy.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM supabase_import.venues s
    LEFT JOIN public.venues d ON d.id = s.id WHERE d.id IS NULL
  ) THEN
    RAISE EXCEPTION 'A source venue is missing';
  END IF;
  IF EXISTS (
    SELECT 1 FROM supabase_import.dishes s
    LEFT JOIN public.dishes d ON d.id = s.id WHERE d.id IS NULL
  ) THEN
    RAISE EXCEPTION 'A source dish is missing';
  END IF;
  IF EXISTS (
    SELECT 1 FROM supabase_import.reservations s
    LEFT JOIN public.reservations d ON d.id = s.id WHERE d.id IS NULL
  ) THEN
    RAISE EXCEPTION 'A source reservation is missing';
  END IF;
END $$;
