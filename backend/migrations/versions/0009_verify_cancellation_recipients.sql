ALTER TABLE public.cancellation_emails
    ADD COLUMN IF NOT EXISTS recipient_verified BOOLEAN NOT NULL DEFAULT FALSE;
