-- Run against an isolated restore of deployment/supabase-public-schema.sql.
-- These checks do not change the database.
DO $$
DECLARE
  table_name text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY[
    'profiles', 'venues', 'menu_categories', 'dishes', 'reservations',
    'event_bookings', 'event_messages', 'reviews', 'notifications',
    'reservation_status_history'
  ] LOOP
    IF NOT EXISTS (
      SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relname = table_name
        AND c.relkind = 'r' AND c.relrowsecurity
    ) THEN
      RAISE EXCEPTION 'Missing table or RLS: %', table_name;
    END IF;
  END LOOP;

  IF (SELECT count(*) FROM pg_policies WHERE schemaname = 'public') <> 3 THEN
    RAISE EXCEPTION 'Expected three public-schema policies';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public' AND c.relname = 'public_approved_venues'
      AND c.relkind = 'v' AND 'security_invoker=true' = ANY(c.reloptions)
  ) THEN
    RAISE EXCEPTION 'Missing security-invoker public venue view';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.dishes d LEFT JOIN public.venues v ON v.id = d.venue_id
    LEFT JOIN public.menu_categories c ON c.id = d.category_id
    WHERE v.id IS NULL OR c.id IS NULL OR c.venue_id <> d.venue_id
  ) THEN
    RAISE EXCEPTION 'Dish references are inconsistent';
  END IF;
END $$;
