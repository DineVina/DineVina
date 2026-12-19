ALTER TABLE reservations ADD COLUMN IF NOT EXISTS customer_email VARCHAR(254);
CREATE TABLE IF NOT EXISTS cancellation_emails (
    reservation_id VARCHAR(64) PRIMARY KEY REFERENCES reservations(id) ON DELETE CASCADE,
    recipient VARCHAR(254) NOT NULL,
    partner_name VARCHAR(120) NOT NULL,
    message TEXT NOT NULL,
    status VARCHAR(20) NOT NULL,
    attempts INTEGER NOT NULL,
    next_attempt_at TIMESTAMPTZ NOT NULL,
    sent_at TIMESTAMPTZ
);
