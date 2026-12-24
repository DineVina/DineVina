CREATE TABLE IF NOT EXISTS public.reservation_expiry_emails (
    reservation_id VARCHAR(64) NOT NULL REFERENCES public.reservations(id) ON DELETE CASCADE,
    user_id VARCHAR(64) NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    audience VARCHAR(16) NOT NULL,
    recipient VARCHAR(254) NOT NULL,
    status VARCHAR(20) NOT NULL,
    attempts INTEGER NOT NULL,
    next_attempt_at TIMESTAMPTZ NOT NULL,
    sent_at TIMESTAMPTZ,
    PRIMARY KEY (reservation_id, user_id)
);
CREATE INDEX IF NOT EXISTS ix_reservation_expiry_emails_due
    ON public.reservation_expiry_emails(status, next_attempt_at);
