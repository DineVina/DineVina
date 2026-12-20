CREATE TABLE IF NOT EXISTS public.users (
    id VARCHAR(64) PRIMARY KEY,
    email VARCHAR(254) NOT NULL UNIQUE,
    phone VARCHAR(32) UNIQUE,
    full_name VARCHAR(120) NOT NULL,
    password_hash TEXT NOT NULL,
    role VARCHAR(32) NOT NULL DEFAULT 'customer',
    status VARCHAR(24) NOT NULL DEFAULT 'active',
    preferences JSON NOT NULL DEFAULT '{}'::json,
    failed_login_attempts INTEGER NOT NULL DEFAULT 0,
    locked_until TIMESTAMPTZ,
    token_version INTEGER NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_users_id ON public.users (id);
CREATE INDEX IF NOT EXISTS ix_users_email ON public.users (email);
CREATE INDEX IF NOT EXISTS ix_users_phone ON public.users (phone);
CREATE INDEX IF NOT EXISTS ix_users_role ON public.users (role);
CREATE INDEX IF NOT EXISTS ix_users_status ON public.users (status);

CREATE TABLE IF NOT EXISTS public.user_venue_memberships (
    id VARCHAR(64) PRIMARY KEY,
    user_id VARCHAR(64) NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    venue_id VARCHAR(64) NOT NULL REFERENCES public.venues(id) ON DELETE CASCADE,
    role VARCHAR(32) NOT NULL DEFAULT 'owner',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_user_venue_membership UNIQUE (user_id, venue_id)
);

CREATE INDEX IF NOT EXISTS ix_user_venue_memberships_id ON public.user_venue_memberships (id);
CREATE INDEX IF NOT EXISTS ix_user_venue_memberships_user_id ON public.user_venue_memberships (user_id);
CREATE INDEX IF NOT EXISTS ix_user_venue_memberships_venue_id ON public.user_venue_memberships (venue_id);

CREATE TABLE IF NOT EXISTS public.password_reset_tokens (
    id VARCHAR(64) PRIMARY KEY,
    user_id VARCHAR(64) NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    token_hash VARCHAR(64) NOT NULL UNIQUE,
    expires_at TIMESTAMPTZ NOT NULL,
    used_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS ix_password_reset_tokens_id ON public.password_reset_tokens (id);
CREATE INDEX IF NOT EXISTS ix_password_reset_tokens_user_id ON public.password_reset_tokens (user_id);
CREATE INDEX IF NOT EXISTS ix_password_reset_tokens_token_hash ON public.password_reset_tokens (token_hash);
CREATE INDEX IF NOT EXISTS ix_password_reset_tokens_expires_at ON public.password_reset_tokens (expires_at);
