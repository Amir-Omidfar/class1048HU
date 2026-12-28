-- Link users to Clerk. Existing rows and integer ids are kept; Clerk users have
-- no local username/password, so those columns become optional.
ALTER TABLE users ADD COLUMN IF NOT EXISTS clerk_id TEXT UNIQUE;
ALTER TABLE users ALTER COLUMN username DROP NOT NULL;
ALTER TABLE users ALTER COLUMN password_hash DROP NOT NULL;
