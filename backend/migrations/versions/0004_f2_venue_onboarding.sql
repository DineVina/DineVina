ALTER TABLE public.venues
    ADD COLUMN IF NOT EXISTS owner_user_id VARCHAR(64) NOT NULL DEFAULT 'seed',
    ADD COLUMN IF NOT EXISTS published_revision_id VARCHAR(64),
    ADD COLUMN IF NOT EXISTS latest_revision_id VARCHAR(64),
    ADD COLUMN IF NOT EXISTS created_by VARCHAR(64) NOT NULL DEFAULT 'seed',
    ADD COLUMN IF NOT EXISTS updated_by VARCHAR(64) NOT NULL DEFAULT 'seed',
    ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT now();

CREATE INDEX IF NOT EXISTS ix_venues_owner_user_id ON public.venues (owner_user_id);
CREATE INDEX IF NOT EXISTS ix_venues_published_revision_id ON public.venues (published_revision_id);
CREATE INDEX IF NOT EXISTS ix_venues_latest_revision_id ON public.venues (latest_revision_id);

CREATE TABLE IF NOT EXISTS public.venue_revisions (
    id VARCHAR(64) PRIMARY KEY,
    venue_id VARCHAR(64) NOT NULL REFERENCES public.venues(id) ON DELETE CASCADE,
    revision_number INTEGER NOT NULL,
    name VARCHAR(200) NOT NULL,
    tagline VARCHAR(300) NOT NULL DEFAULT '',
    description TEXT NOT NULL DEFAULT '',
    address VARCHAR(300) NOT NULL DEFAULT '',
    district VARCHAR(100) NOT NULL DEFAULT '',
    city VARCHAR(100) NOT NULL DEFAULT 'TP. Hồ Chí Minh',
    cuisine VARCHAR(120) NOT NULL DEFAULT '',
    price_range VARCHAR(120) NOT NULL DEFAULT '',
    min_budget_vnd INTEGER NOT NULL DEFAULT 0,
    max_budget_vnd INTEGER NOT NULL DEFAULT 0,
    max_capacity INTEGER NOT NULL DEFAULT 20,
    cover_image VARCHAR(500) NOT NULL DEFAULT '',
    gallery_images JSON NOT NULL DEFAULT '[]'::json,
    amenities JSON NOT NULL DEFAULT '[]'::json,
    opening_hours VARCHAR(120) NOT NULL DEFAULT '10:00 - 22:00',
    contact_phone VARCHAR(40) NOT NULL DEFAULT '',
    cancellation_policy VARCHAR(300) NOT NULL DEFAULT 'Hủy miễn phí trước giờ hẹn ít nhất 2 tiếng.',
    status VARCHAR(40) NOT NULL DEFAULT 'draft',
    submitted_by VARCHAR(64),
    submitted_at TIMESTAMPTZ,
    reviewed_by VARCHAR(64),
    reviewed_at TIMESTAMPTZ,
    decision_reason TEXT NOT NULL DEFAULT '',
    created_by VARCHAR(64) NOT NULL DEFAULT 'system',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_venue_revision_number UNIQUE (venue_id, revision_number)
);

CREATE INDEX IF NOT EXISTS ix_venue_revisions_id ON public.venue_revisions (id);
CREATE INDEX IF NOT EXISTS ix_venue_revisions_venue_id ON public.venue_revisions (venue_id);
CREATE INDEX IF NOT EXISTS ix_venue_revisions_status ON public.venue_revisions (status);
CREATE INDEX IF NOT EXISTS ix_venue_rev_lookup ON public.venue_revisions (venue_id, status);

CREATE TABLE IF NOT EXISTS public.venue_moderation_audits (
    id VARCHAR(64) PRIMARY KEY,
    venue_id VARCHAR(64) NOT NULL REFERENCES public.venues(id) ON DELETE CASCADE,
    revision_id VARCHAR(64) NOT NULL REFERENCES public.venue_revisions(id) ON DELETE CASCADE,
    revision_number INTEGER NOT NULL,
    action VARCHAR(32) NOT NULL,
    from_status VARCHAR(40),
    to_status VARCHAR(40) NOT NULL,
    actor_id VARCHAR(64) NOT NULL,
    actor_role VARCHAR(32) NOT NULL,
    reason TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_venue_moderation_audits_id ON public.venue_moderation_audits (id);
CREATE INDEX IF NOT EXISTS ix_venue_moderation_audits_venue_id ON public.venue_moderation_audits (venue_id);
CREATE INDEX IF NOT EXISTS ix_venue_moderation_audits_revision_id ON public.venue_moderation_audits (revision_id);
CREATE INDEX IF NOT EXISTS ix_venue_moderation_audits_created_at ON public.venue_moderation_audits (created_at);
