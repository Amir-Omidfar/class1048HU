-- Sections (parent_id IS NULL) and the folders inside them.
BEGIN;

CREATE TABLE IF NOT EXISTS sections (
  id SERIAL PRIMARY KEY,
  parent_id INT REFERENCES sections(id) ON DELETE RESTRICT,
  name_en VARCHAR(100) NOT NULL,
  name_fa VARCHAR(100) NOT NULL,
  created_by INT REFERENCES users(id),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_sections_parent ON sections(parent_id);

INSERT INTO sections (name_en, name_fa)
SELECT 'General', 'عمومی' WHERE NOT EXISTS (SELECT 1 FROM sections);

-- RESTRICT: a section or folder that still holds posts cannot be deleted.
ALTER TABLE posts ADD COLUMN IF NOT EXISTS section_id INT REFERENCES sections(id) ON DELETE RESTRICT;
UPDATE posts SET section_id = (SELECT MIN(id) FROM sections WHERE parent_id IS NULL) WHERE section_id IS NULL;
ALTER TABLE posts ALTER COLUMN section_id SET NOT NULL;
CREATE INDEX IF NOT EXISTS idx_posts_section ON posts(section_id);

-- member: post and comment. editor: also manage sections. admin: also manage roles.
UPDATE users SET role = 'member' WHERE role IS NULL;
ALTER TABLE users ALTER COLUMN role SET NOT NULL;
ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('member', 'editor', 'admin'));

COMMIT;
