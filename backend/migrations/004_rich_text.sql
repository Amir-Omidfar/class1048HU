-- Formatted version of a post. posts.content keeps the same text without
-- formatting, for search and previews. Older posts have no content_html.
ALTER TABLE posts ADD COLUMN IF NOT EXISTS content_html TEXT;
