-- Audio and video attached to posts. The files themselves are in file storage.
CREATE TABLE IF NOT EXISTS recordings (
  id SERIAL PRIMARY KEY,
  post_id INT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  storage_key TEXT NOT NULL UNIQUE,
  upload_id TEXT NOT NULL,
  file_name TEXT NOT NULL,
  content_type TEXT NOT NULL,
  size BIGINT NOT NULL,
  ready BOOLEAN NOT NULL DEFAULT false, -- false until the whole file has arrived
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_recordings_post ON recordings(post_id);
