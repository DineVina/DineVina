-- Schema public snapshot reconstructed from Supabase PostgreSQL catalogs on 2026-12-15.

-- Requires pre-existing roles anon and authenticated. Does not include grants,

-- Supabase Auth/Storage, extensions, event triggers, or row data.

-- Run only against a new empty database, and review before using in production.

BEGIN;

SET LOCAL search_path = public, pg_catalog;



CREATE TABLE public.dishes (id text NOT NULL,
  category_id text NOT NULL,
  venue_id text NOT NULL,
  name text NOT NULL,
  price numeric(12,2) NOT NULL,
  description text,
  image_url text,
  is_popular boolean DEFAULT false,
  created_at timestamp with time zone DEFAULT now());

CREATE TABLE public.event_bookings (id text NOT NULL,
  venue_id text NOT NULL,
  venue_name text NOT NULL,
  customer_id uuid,
  customer_name text NOT NULL,
  customer_phone text NOT NULL,
  occasion text NOT NULL,
  headcount integer NOT NULL,
  event_date date NOT NULL,
  event_time text NOT NULL,
  budget_range text,
  special_needs text,
  status text DEFAULT 'ProposalSent'::text NOT NULL,
  created_at timestamp with time zone DEFAULT now());

CREATE TABLE public.event_messages (id text NOT NULL,
  event_id text NOT NULL,
  sender_role text NOT NULL,
  sender_name text NOT NULL,
  body text NOT NULL,
  created_at timestamp with time zone DEFAULT now());

CREATE TABLE public.menu_categories (id text NOT NULL,
  venue_id text NOT NULL,
  name text NOT NULL,
  sort_order integer DEFAULT 0,
  created_at timestamp with time zone DEFAULT now());

CREATE TABLE public.notifications (id text NOT NULL,
  user_id text NOT NULL,
  title text NOT NULL,
  message text NOT NULL,
  type text NOT NULL,
  is_read boolean DEFAULT false,
  created_at timestamp with time zone DEFAULT now());

CREATE TABLE public.profiles (id uuid DEFAULT gen_random_uuid() NOT NULL,
  email text NOT NULL,
  full_name text NOT NULL,
  phone text,
  role text DEFAULT 'customer'::text NOT NULL,
  role_label text DEFAULT 'Thực khách'::text,
  avatar_url text,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now());

CREATE TABLE public.reservation_status_history (id character varying(64) NOT NULL,
  reservation_id character varying(64) NOT NULL,
  from_state character varying(32),
  to_state character varying(32) NOT NULL,
  actor_id character varying(64) NOT NULL,
  actor_role character varying(32) NOT NULL,
  reason text DEFAULT ''::text NOT NULL,
  created_at timestamp with time zone DEFAULT now() NOT NULL);

CREATE TABLE public.reservations (id text NOT NULL,
  venue_id text NOT NULL,
  customer_id uuid,
  customer_name text NOT NULL,
  customer_phone text NOT NULL,
  customer_email text,
  reserved_date date NOT NULL,
  reserved_time text NOT NULL,
  party_size integer NOT NULL,
  status text DEFAULT 'PendingConfirmation'::text NOT NULL,
  special_requests text,
  cancellation_reason text,
  confirmed_by text,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now(),
  reservation_code character varying(24),
  idempotency_key character varying(128),
  response_deadline timestamp with time zone,
  cancellation_deadline timestamp with time zone);

CREATE TABLE public.reviews (id text NOT NULL,
  venue_id text NOT NULL,
  customer_name text NOT NULL,
  rating integer NOT NULL,
  comment text,
  created_at timestamp with time zone DEFAULT now());

CREATE TABLE public.venues (id text NOT NULL,
  name text NOT NULL,
  slug text NOT NULL,
  tagline text,
  description text,
  cuisine text NOT NULL,
  address text NOT NULL,
  district text NOT NULL,
  city text DEFAULT 'Hồ Chí Minh'::text NOT NULL,
  phone text NOT NULL,
  price_range text NOT NULL,
  min_spend integer DEFAULT 0,
  max_spend integer DEFAULT 0,
  rating numeric(2,1) DEFAULT 5.0,
  total_reviews integer DEFAULT 0,
  cover_image text,
  is_verified boolean DEFAULT true,
  features jsonb DEFAULT '[]'::jsonb,
  available_slots jsonb DEFAULT '[]'::jsonb,
  created_at timestamp with time zone DEFAULT now(),
  updated_at timestamp with time zone DEFAULT now(),
  approval_status text DEFAULT 'approved'::text NOT NULL,
  cuisine_types text[] DEFAULT ARRAY[]::text[] NOT NULL,
  total_capacity integer DEFAULT 50 NOT NULL,
  max_party_size integer DEFAULT 10 NOT NULL,
  amenities text[] DEFAULT ARRAY[]::text[] NOT NULL,
  opening_time time without time zone DEFAULT '10:00:00'::time without time zone NOT NULL,
  closing_time time without time zone DEFAULT '22:00:00'::time without time zone NOT NULL);

ALTER TABLE public.dishes ADD CONSTRAINT dishes_pkey PRIMARY KEY (id);

ALTER TABLE public.event_bookings ADD CONSTRAINT event_bookings_pkey PRIMARY KEY (id);

ALTER TABLE public.event_messages ADD CONSTRAINT event_messages_pkey PRIMARY KEY (id);

ALTER TABLE public.event_messages ADD CONSTRAINT event_messages_sender_role_check CHECK (sender_role = ANY (ARRAY['customer'::text, 'partner'::text, 'admin'::text]));

ALTER TABLE public.menu_categories ADD CONSTRAINT menu_categories_pkey PRIMARY KEY (id);

ALTER TABLE public.notifications ADD CONSTRAINT notifications_pkey PRIMARY KEY (id);

ALTER TABLE public.profiles ADD CONSTRAINT profiles_email_key UNIQUE (email);

ALTER TABLE public.profiles ADD CONSTRAINT profiles_pkey PRIMARY KEY (id);

ALTER TABLE public.profiles ADD CONSTRAINT profiles_role_check CHECK (role = ANY (ARRAY['customer'::text, 'partner'::text, 'admin'::text]));

ALTER TABLE public.reservation_status_history ADD CONSTRAINT reservation_status_history_pkey PRIMARY KEY (id);

ALTER TABLE public.reservations ADD CONSTRAINT reservations_party_size_check CHECK (party_size > 0);

ALTER TABLE public.reservations ADD CONSTRAINT reservations_pkey PRIMARY KEY (id);

ALTER TABLE public.reservations ADD CONSTRAINT reservations_status_check CHECK (status = ANY (ARRAY['PendingConfirmation'::text, 'Confirmed'::text, 'Declined'::text, 'Cancelled'::text, 'Completed'::text, 'NoShow'::text, 'Expired'::text]));

ALTER TABLE public.reviews ADD CONSTRAINT reviews_pkey PRIMARY KEY (id);

ALTER TABLE public.reviews ADD CONSTRAINT reviews_rating_check CHECK (rating >= 1 AND rating <= 5);

ALTER TABLE public.venues ADD CONSTRAINT venues_approval_status_check CHECK (approval_status = ANY (ARRAY['approved'::text, 'pending_review'::text, 'returned'::text, 'suspended'::text]));

ALTER TABLE public.venues ADD CONSTRAINT venues_capacity_check CHECK (total_capacity >= 1 AND max_party_size >= 1 AND max_party_size <= total_capacity);

ALTER TABLE public.venues ADD CONSTRAINT venues_hours_check CHECK (closing_time > opening_time);

ALTER TABLE public.venues ADD CONSTRAINT venues_pkey PRIMARY KEY (id);

ALTER TABLE public.venues ADD CONSTRAINT venues_slug_key UNIQUE (slug);

ALTER TABLE public.dishes ADD CONSTRAINT dishes_category_id_fkey FOREIGN KEY (category_id) REFERENCES menu_categories(id) ON DELETE CASCADE;

ALTER TABLE public.dishes ADD CONSTRAINT dishes_venue_id_fkey FOREIGN KEY (venue_id) REFERENCES venues(id) ON DELETE CASCADE;

ALTER TABLE public.event_bookings ADD CONSTRAINT event_bookings_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES profiles(id) ON DELETE SET NULL;

ALTER TABLE public.event_bookings ADD CONSTRAINT event_bookings_venue_id_fkey FOREIGN KEY (venue_id) REFERENCES venues(id) ON DELETE RESTRICT;

ALTER TABLE public.event_messages ADD CONSTRAINT event_messages_event_id_fkey FOREIGN KEY (event_id) REFERENCES event_bookings(id) ON DELETE CASCADE;

ALTER TABLE public.menu_categories ADD CONSTRAINT menu_categories_venue_id_fkey FOREIGN KEY (venue_id) REFERENCES venues(id) ON DELETE CASCADE;

ALTER TABLE public.reservation_status_history ADD CONSTRAINT reservation_status_history_reservation_id_fkey FOREIGN KEY (reservation_id) REFERENCES reservations(id) ON DELETE CASCADE;

ALTER TABLE public.reservations ADD CONSTRAINT reservations_customer_id_fkey FOREIGN KEY (customer_id) REFERENCES profiles(id) ON DELETE SET NULL;

ALTER TABLE public.reservations ADD CONSTRAINT reservations_venue_id_fkey FOREIGN KEY (venue_id) REFERENCES venues(id) ON DELETE RESTRICT;

ALTER TABLE public.reviews ADD CONSTRAINT reviews_venue_id_fkey FOREIGN KEY (venue_id) REFERENCES venues(id) ON DELETE CASCADE;

CREATE INDEX idx_dishes_category_id ON public.dishes USING btree (category_id);

CREATE INDEX idx_dishes_venue_id ON public.dishes USING btree (venue_id);

CREATE INDEX idx_menu_categories_venue_id ON public.menu_categories USING btree (venue_id);

CREATE INDEX ix_res_status_history_created_at ON public.reservation_status_history USING btree (created_at);

CREATE INDEX ix_res_status_history_res_id ON public.reservation_status_history USING btree (reservation_id);

CREATE INDEX idx_reservations_status ON public.reservations USING btree (status);

CREATE INDEX idx_reservations_venue_date ON public.reservations USING btree (venue_id, reserved_date);

CREATE INDEX ix_res_slot_lookup ON public.reservations USING btree (venue_id, reserved_date, reserved_time, status);

CREATE UNIQUE INDEX uq_customer_idempotency ON public.reservations USING btree (customer_id, idempotency_key) WHERE ((customer_id IS NOT NULL) AND (idempotency_key IS NOT NULL));

CREATE UNIQUE INDEX uq_reservations_code ON public.reservations USING btree (reservation_code) WHERE (reservation_code IS NOT NULL);

CREATE INDEX idx_venues_approval_status ON public.venues USING btree (approval_status);

CREATE INDEX idx_venues_cuisine ON public.venues USING btree (cuisine);

CREATE INDEX idx_venues_district ON public.venues USING btree (district);

ALTER TABLE public.dishes ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.event_bookings ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.event_messages ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.menu_categories ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.reservation_status_history ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.reservations ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.reviews ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.venues ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public read approved venue dishes" ON public.dishes AS PERMISSIVE FOR SELECT TO anon, authenticated USING ((EXISTS ( SELECT 1
   FROM venues v
  WHERE ((v.id = dishes.venue_id) AND (v.approval_status = 'approved'::text) AND (v.is_verified = true)))));

CREATE POLICY "Public read approved venue categories" ON public.menu_categories AS PERMISSIVE FOR SELECT TO anon, authenticated USING ((EXISTS ( SELECT 1
   FROM venues v
  WHERE ((v.id = menu_categories.venue_id) AND (v.approval_status = 'approved'::text) AND (v.is_verified = true)))));

CREATE POLICY "Public read approved venues" ON public.venues AS PERMISSIVE FOR SELECT TO anon, authenticated USING (((approval_status = 'approved'::text) AND (is_verified = true)));

CREATE VIEW public.public_approved_venues WITH (security_invoker=true) AS  SELECT id,
    name,
    slug,
    tagline,
    description,
    cuisine,
    address,
    district,
    city,
    phone,
    price_range,
    min_spend,
    max_spend,
    rating,
    total_reviews,
    cover_image,
    is_verified,
    features,
    available_slots,
    created_at,
    updated_at,
    approval_status,
    cuisine_types,
    total_capacity,
    max_party_size,
    amenities,
    opening_time,
    closing_time
   FROM venues
  WHERE approval_status = 'approved'::text AND is_verified = true;



COMMIT;


