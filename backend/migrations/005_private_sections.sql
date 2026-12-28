BEGIN;

-- Set on sections only; folders follow the section they are in.
ALTER TABLE sections ADD COLUMN IF NOT EXISTS members_only BOOLEAN NOT NULL DEFAULT false;

-- guest: signed in but not approved yet. People who already have an account keep their role.
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('guest', 'member', 'editor', 'admin'));
ALTER TABLE users ALTER COLUMN role SET DEFAULT 'guest';

COMMIT;
