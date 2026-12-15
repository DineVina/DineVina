-- Apply only to an isolated backend database after importing the captured
-- Supabase tables as foreign tables in the supabase_import schema.
-- Existing backend IDs win. Other unique-key conflicts abort the transaction.
BEGIN;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM supabase_import.dishes WHERE price <> trunc(price)) THEN
    RAISE EXCEPTION 'Fractional dish prices require an explicit conversion decision';
  END IF;
END $$;

INSERT INTO public.venues (
  id, name, slug, tagline, description, address, district, city, cuisine,
  price_range, min_budget_vnd, max_budget_vnd, max_capacity, rating,
  review_count, cover_image, gallery_images, amenities, opening_hours,
  contact_phone, cancellation_policy, available_slots, status, is_sample, sample_label
)
SELECT s.id, s.name, s.slug, coalesce(s.tagline, ''), coalesce(s.description, ''),
  s.address, s.district, s.city, s.cuisine, s.price_range,
  coalesce(s.min_spend, 0), coalesce(s.max_spend, 0), s.total_capacity,
  coalesce(s.rating, 0), coalesce(s.total_reviews, 0), coalesce(s.cover_image, ''),
  '[]'::json, coalesce(to_json(s.amenities), '[]'::json),
  to_char(s.opening_time, 'HH24:MI') || ' - ' || to_char(s.closing_time, 'HH24:MI'),
  s.phone, '', coalesce(s.available_slots::json, '[]'::json),
  CASE WHEN s.approval_status = 'approved' AND coalesce(s.is_verified, false) THEN 'approved'
       WHEN s.approval_status = 'approved' THEN 'pending_review'
       ELSE s.approval_status END,
  true, 'Imported Supabase record'
FROM supabase_import.venues s
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.dishes (
  id, venue_id, category_name, name, description, price_vnd, image_url,
  dietary_tags, is_signature, is_available
)
SELECT s.id, s.venue_id, c.name, s.name, coalesce(s.description, ''),
  s.price::integer, coalesce(s.image_url, ''), '[]'::json,
  false, true
FROM supabase_import.dishes s
JOIN supabase_import.menu_categories c ON c.id = s.category_id
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.reservations (
  id, reservation_code, venue_id, customer_id, customer_name, customer_phone,
  reserved_date, reserved_time, party_size, special_requests, status,
  idempotency_key, response_deadline, cancellation_deadline, created_at, updated_at
)
SELECT s.id, coalesce(s.reservation_code, 'LEGACY-' || s.id), s.venue_id,
  coalesce(s.customer_id::text, 'supabase-legacy:' || s.id), s.customer_name,
  s.customer_phone, s.reserved_date::text, s.reserved_time, s.party_size,
  coalesce(s.special_requests, ''), s.status, s.idempotency_key,
  coalesce(s.response_deadline, s.created_at, now()),
  coalesce(s.cancellation_deadline, s.created_at, now()),
  coalesce(s.created_at, now()), coalesce(s.updated_at, s.created_at, now())
FROM supabase_import.reservations s
ON CONFLICT (id) DO NOTHING;

COMMIT;
