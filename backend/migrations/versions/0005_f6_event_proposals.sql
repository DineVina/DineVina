ALTER TABLE event_inquiries ADD COLUMN IF NOT EXISTS preferred_time VARCHAR(5) NOT NULL DEFAULT '19:00';
CREATE TABLE IF NOT EXISTS event_proposals (
    id VARCHAR(64) PRIMARY KEY,
    inquiry_id VARCHAR(64) NOT NULL REFERENCES event_inquiries(id) ON DELETE CASCADE,
    version INTEGER NOT NULL,
    menu TEXT NOT NULL,
    room VARCHAR(200) NOT NULL,
    price_vnd INTEGER NOT NULL,
    terms TEXT NOT NULL,
    preferred_time VARCHAR(5) NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    CONSTRAINT uq_event_proposal_version UNIQUE (inquiry_id, version)
);
CREATE INDEX IF NOT EXISTS ix_event_proposals_inquiry_id ON event_proposals (inquiry_id);
CREATE TABLE IF NOT EXISTS event_activities (
    id VARCHAR(64) PRIMARY KEY,
    inquiry_id VARCHAR(64) NOT NULL REFERENCES event_inquiries(id) ON DELETE CASCADE,
    actor_id VARCHAR(64) NOT NULL,
    actor_role VARCHAR(32) NOT NULL,
    action VARCHAR(40) NOT NULL,
    message TEXT NOT NULL DEFAULT '',
    created_at TIMESTAMPTZ NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_event_activities_inquiry_id ON event_activities (inquiry_id);
