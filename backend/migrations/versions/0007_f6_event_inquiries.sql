ALTER TABLE public.event_inquiries
    ADD COLUMN IF NOT EXISTS preferred_time VARCHAR(5) NOT NULL DEFAULT '19:00',
    ADD COLUMN IF NOT EXISTS idempotency_key VARCHAR(128),
    ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1,
    ADD COLUMN IF NOT EXISTS accepted_proposal_id VARCHAR(64),
    ADD COLUMN IF NOT EXISTS confirmed_proposal_id VARCHAR(64),
    ADD COLUMN IF NOT EXISTS closed_reason TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS cancellation_requested_by VARCHAR(64),
    ADD COLUMN IF NOT EXISTS cancellation_requested_role VARCHAR(32),
    ADD COLUMN IF NOT EXISTS cancellation_reason TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS cancellation_requested_at TIMESTAMPTZ,
    ADD COLUMN IF NOT EXISTS cancellation_decision_reason TEXT NOT NULL DEFAULT '',
    ADD COLUMN IF NOT EXISTS cancellation_decided_by VARCHAR(64),
    ADD COLUMN IF NOT EXISTS cancellation_decided_at TIMESTAMPTZ;

CREATE UNIQUE INDEX IF NOT EXISTS uq_event_inquiry_customer_idempotency
    ON public.event_inquiries (customer_id, idempotency_key)
    WHERE idempotency_key IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.event_proposals (
    id VARCHAR(64) PRIMARY KEY,
    inquiry_id VARCHAR(64) NOT NULL REFERENCES public.event_inquiries(id) ON DELETE CASCADE,
    version INTEGER NOT NULL,
    menu_summary TEXT NOT NULL,
    area VARCHAR(200) NOT NULL,
    price_vnd INTEGER NOT NULL CHECK (price_vnd > 0),
    terms TEXT NOT NULL,
    event_date VARCHAR(10) NOT NULL,
    start_time VARCHAR(5) NOT NULL,
    end_time VARCHAR(5) NOT NULL,
    seats_to_reserve INTEGER NOT NULL CHECK (seats_to_reserve > 0),
    expires_at TIMESTAMPTZ NOT NULL,
    created_by VARCHAR(64) NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    CONSTRAINT uq_event_proposal_version UNIQUE (inquiry_id, version)
);

CREATE INDEX IF NOT EXISTS ix_event_proposals_inquiry_id
    ON public.event_proposals (inquiry_id);

CREATE TABLE IF NOT EXISTS public.event_allocations (
    id VARCHAR(64) PRIMARY KEY,
    inquiry_id VARCHAR(64) NOT NULL REFERENCES public.event_inquiries(id) ON DELETE CASCADE,
    proposal_id VARCHAR(64) NOT NULL REFERENCES public.event_proposals(id) ON DELETE CASCADE,
    venue_id VARCHAR(64) NOT NULL REFERENCES public.venues(id) ON DELETE CASCADE,
    slot_date VARCHAR(10) NOT NULL,
    slot_time VARCHAR(5) NOT NULL,
    seats_reserved INTEGER NOT NULL CHECK (seats_reserved > 0),
    status VARCHAR(20) NOT NULL DEFAULT 'Active',
    created_at TIMESTAMPTZ NOT NULL,
    released_at TIMESTAMPTZ,
    released_by VARCHAR(64),
    CONSTRAINT uq_event_allocation_slot UNIQUE (inquiry_id, slot_date, slot_time)
);

CREATE INDEX IF NOT EXISTS ix_event_allocations_inquiry_id
    ON public.event_allocations (inquiry_id);
CREATE INDEX IF NOT EXISTS ix_event_allocations_proposal_id
    ON public.event_allocations (proposal_id);
CREATE INDEX IF NOT EXISTS ix_event_allocations_venue_id
    ON public.event_allocations (venue_id);
CREATE INDEX IF NOT EXISTS ix_event_allocations_slot_date
    ON public.event_allocations (slot_date);
CREATE INDEX IF NOT EXISTS ix_event_allocations_slot_lookup
    ON public.event_allocations (venue_id, slot_date, slot_time, status);

CREATE TABLE IF NOT EXISTS public.event_activities (
    id VARCHAR(64) PRIMARY KEY,
    inquiry_id VARCHAR(64) NOT NULL REFERENCES public.event_inquiries(id) ON DELETE CASCADE,
    actor_id VARCHAR(64) NOT NULL,
    actor_role VARCHAR(32) NOT NULL,
    action VARCHAR(48) NOT NULL,
    from_status VARCHAR(40),
    to_status VARCHAR(40),
    proposal_id VARCHAR(64),
    message TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL
);

CREATE INDEX IF NOT EXISTS ix_event_activities_inquiry_id
    ON public.event_activities (inquiry_id);
CREATE INDEX IF NOT EXISTS ix_event_activities_created_at
    ON public.event_activities (created_at);
