CREATE TABLE IF NOT EXISTS public.promotions (
    id VARCHAR(64) PRIMARY KEY,
    venue_id VARCHAR(64) NOT NULL REFERENCES public.venues(id) ON DELETE CASCADE,
    kind VARCHAR(32) NOT NULL DEFAULT 'promotion',
    lifecycle_status VARCHAR(32) NOT NULL DEFAULT 'draft',
    published_revision_id VARCHAR(64),
    latest_revision_id VARCHAR(64),
    created_by VARCHAR(64) NOT NULL DEFAULT 'system',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_by VARCHAR(64) NOT NULL DEFAULT 'system',
    is_sample BOOLEAN NOT NULL DEFAULT false,
    sample_label VARCHAR(160) NOT NULL DEFAULT ''
);

CREATE INDEX IF NOT EXISTS ix_promotions_id ON public.promotions (id);
CREATE INDEX IF NOT EXISTS ix_promotions_venue_id ON public.promotions (venue_id);
CREATE INDEX IF NOT EXISTS ix_promotions_kind ON public.promotions (kind);
CREATE INDEX IF NOT EXISTS ix_promotions_lifecycle_status ON public.promotions (lifecycle_status);
CREATE INDEX IF NOT EXISTS ix_promotions_published_revision_id ON public.promotions (published_revision_id);
CREATE INDEX IF NOT EXISTS ix_promotions_latest_revision_id ON public.promotions (latest_revision_id);
CREATE INDEX IF NOT EXISTS ix_promotions_venue_status ON public.promotions (venue_id, lifecycle_status);

CREATE TABLE IF NOT EXISTS public.promotion_revisions (
    id VARCHAR(64) PRIMARY KEY,
    promotion_id VARCHAR(64) NOT NULL REFERENCES public.promotions(id) ON DELETE CASCADE,
    revision_number INTEGER NOT NULL,
    kind VARCHAR(32) NOT NULL DEFAULT 'promotion',
    title VARCHAR(200) NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    discount_type VARCHAR(24) NOT NULL DEFAULT 'none',
    discount_value INTEGER NOT NULL DEFAULT 0,
    conditions TEXT NOT NULL DEFAULT '',
    image_url VARCHAR(500) NOT NULL DEFAULT '',
    starts_at TIMESTAMPTZ NOT NULL,
    ends_at TIMESTAMPTZ NOT NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'draft',
    submitted_by VARCHAR(64),
    submitted_at TIMESTAMPTZ,
    reviewed_by VARCHAR(64),
    reviewed_at TIMESTAMPTZ,
    decision_reason TEXT NOT NULL DEFAULT '',
    created_by VARCHAR(64) NOT NULL DEFAULT 'system',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_promotion_revision_number UNIQUE (promotion_id, revision_number)
);

CREATE INDEX IF NOT EXISTS ix_promotion_revisions_id ON public.promotion_revisions (id);
CREATE INDEX IF NOT EXISTS ix_promotion_revisions_promotion_id ON public.promotion_revisions (promotion_id);
CREATE INDEX IF NOT EXISTS ix_promotion_revisions_starts_at ON public.promotion_revisions (starts_at);
CREATE INDEX IF NOT EXISTS ix_promotion_revisions_ends_at ON public.promotion_revisions (ends_at);
CREATE INDEX IF NOT EXISTS ix_promotion_revisions_status ON public.promotion_revisions (status);
CREATE INDEX IF NOT EXISTS ix_promo_rev_lookup ON public.promotion_revisions (promotion_id, status);
CREATE INDEX IF NOT EXISTS ix_promo_rev_window ON public.promotion_revisions (status, starts_at, ends_at);

CREATE TABLE IF NOT EXISTS public.promotion_moderation_audits (
    id VARCHAR(64) PRIMARY KEY,
    promotion_id VARCHAR(64) NOT NULL REFERENCES public.promotions(id) ON DELETE CASCADE,
    revision_id VARCHAR(64) NOT NULL REFERENCES public.promotion_revisions(id) ON DELETE CASCADE,
    revision_number INTEGER NOT NULL,
    action VARCHAR(32) NOT NULL,
    from_status VARCHAR(32),
    to_status VARCHAR(32) NOT NULL,
    actor_id VARCHAR(64) NOT NULL,
    actor_role VARCHAR(32) NOT NULL,
    reason TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_promotion_moderation_audits_id ON public.promotion_moderation_audits (id);
CREATE INDEX IF NOT EXISTS ix_promotion_moderation_audits_promotion_id ON public.promotion_moderation_audits (promotion_id);
CREATE INDEX IF NOT EXISTS ix_promotion_moderation_audits_revision_id ON public.promotion_moderation_audits (revision_id);
CREATE INDEX IF NOT EXISTS ix_promotion_moderation_audits_created_at ON public.promotion_moderation_audits (created_at);
