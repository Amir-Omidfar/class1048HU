import { Router, Request, Response } from "express";
import { pool } from "../db";
import { loadViewer, requireMember, requireUser } from "../middleware/syncUser";
import { withAuthorNames } from "../utils/profiles";
import { recordingsFor, removeFiles } from "./recordings";
import { cleanHtml, toPlainText } from "../utils/richText";

const router = Router();

// $1 is the viewer's Clerk id (null when signed out), $2 whether they are a class member.
// Posts in private sections are left out for everyone else. Continue with AND.
const SELECT_POSTS = `
  SELECT p.*, COALESCE(u.clerk_id = $1, false) AS is_owner, u.clerk_id AS author_clerk_id,
         s.name_en AS section_name_en, s.name_fa AS section_name_fa,
         COALESCE(parent.members_only, s.members_only) AS members_only,
         EXISTS (SELECT 1 FROM recordings r WHERE r.post_id = p.id AND r.ready AND r.content_type ~ '^(audio|video)/') AS has_recording,
         EXISTS (SELECT 1 FROM recordings r WHERE r.post_id = p.id AND r.ready AND r.content_type !~ '^(audio|video)/') AS has_attachment,
         (SELECT COUNT(*)::int FROM comments c WHERE c.post_id = p.id) AS comment_count,
         (SELECT COUNT(*)::int FROM post_likes l WHERE l.post_id = p.id) AS like_count,
         EXISTS (SELECT 1 FROM post_likes l JOIN users me ON me.id = l.user_id
                 WHERE l.post_id = p.id AND me.clerk_id = $1) AS is_liked
  FROM posts p
  LEFT JOIN users u ON u.id = p.author_id
  JOIN sections s ON s.id = p.section_id
  LEFT JOIN sections parent ON parent.id = s.parent_id
  WHERE ($2 OR NOT COALESCE(parent.members_only, s.members_only))`;

// Checks a submitted post and returns its column values, or an error message
function readPost(body: any): { values?: any[]; error?: string } {
  const { title, content_html, tags, language, section_id } = body;
  if (typeof title !== "string" || !title.trim()) return { error: "Title is required" };
  if (typeof content_html !== "string") return { error: "Content is required" };
  if (!Number.isInteger(section_id)) return { error: "Section is required" };

  const html = cleanHtml(content_html);
  const text = toPlainText(html);
  if (!text) return { error: "Content is required" };
  return { values: [title.trim(), text, html, tags || [], language || "en", section_id] };
}

// Create a post
router.post("/", requireUser, requireMember, async (req: Request, res: Response) => {
  const { values, error } = readPost(req.body);
  const { userId } = res.locals;
  if (!values) return res.status(400).json({ error });

  try {
    const result = await pool.query(
      "INSERT INTO posts (title, content, content_html, tags, language, section_id, author_id) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *",
      [...values, userId]
    );
    res.json(result.rows[0]);
  } catch (err: any) {
    // 23503: the section does not exist
    res.status(err.code === "23503" ? 400 : 500).json({ error: err.message });
  }
});

// Get posts
router.get("/", loadViewer, async (req: Request, res: Response) => {
  const { language, tag, search, section } = req.query;
  const { clerkId, isMember } = res.locals;
  let query = SELECT_POSTS;
  const values: any[] = [clerkId, isMember];

  if (language) {
    values.push(language);
    query += ` AND p.language = $${values.length}`;
  }
  if (tag) {
    values.push(tag);
    query += ` AND $${values.length} = ANY(tags)`;
  }
  if (search) {
    values.push(`%${search}%`);
    query += ` AND (title ILIKE $${values.length} OR content ILIKE $${values.length})`;
  }

  if (section) {
    // A section also shows the posts in its folders
    values.push(section);
    query += ` AND (p.section_id = $${values.length} OR s.parent_id = $${values.length})`;
  }

  query += " ORDER BY p.created_at DESC";

  try {
    const result = await pool.query(query, values);
    res.json(await withAuthorNames(result.rows, res.locals.isMember));
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Single post
router.get("/:id", loadViewer, async (req: Request, res: Response) => {
  try {
    const result = await pool.query(`${SELECT_POSTS} AND p.id = $3`, [
      res.locals.clerkId,
      res.locals.isMember,
      req.params.id,
    ]);
    if (!result.rows.length) return res.status(404).json({ error: "Not found" });
    const [post] = await withAuthorNames(result.rows, res.locals.isMember);
    res.json({ ...post, recordings: await recordingsFor(req, post.id) });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Like a post, or take the like back. Doing either twice changes nothing.
const setLike = (is_liked: boolean) => async (req: Request, res: Response) => {
  const { id } = req.params;
  if (!/^\d{1,9}$/.test(id)) return res.status(404).json({ error: "Not found" });
  try {
    await pool.query(
      is_liked
        ? "INSERT INTO post_likes (post_id, user_id) VALUES ($1, $2) ON CONFLICT DO NOTHING"
        : "DELETE FROM post_likes WHERE post_id = $1 AND user_id = $2",
      [id, res.locals.userId]
    );
    const { rows } = await pool.query("SELECT COUNT(*)::int AS like_count FROM post_likes WHERE post_id = $1", [id]);
    res.json({ is_liked, like_count: rows[0].like_count });
  } catch (err: any) {
    // 23503: the post does not exist
    if (err.code === "23503") return res.status(404).json({ error: "Not found" });
    res.status(500).json({ error: err.message });
  }
};
router.put("/:id/like", requireUser, requireMember, setLike(true));
router.delete("/:id/like", requireUser, requireMember, setLike(false));

// Update post
router.put("/:id", requireUser, requireMember, async (req: Request, res: Response) => {
  const { id } = req.params;
  const { values, error } = readPost(req.body);
  const { userId } = res.locals;
  if (!values) return res.status(400).json({ error });

  try {
    const result = await pool.query(
      `UPDATE posts
       SET title=$1, content=$2, content_html=$3, tags=$4, language=$5, section_id=$6
       WHERE id=$7 AND author_id=$8
       RETURNING *`,
      [...values, id, userId]
    );
    if (!result.rows.length) return res.status(403).json({ error: "Not authorized" });
    res.json(result.rows[0]);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Delete post
router.delete("/:id", requireUser, async (req: Request, res: Response) => {
  const { id } = req.params;
  const { userId } = res.locals;

  try {
    // The rows go with the post, so note the files first
    const recordings = await pool.query("SELECT * FROM recordings WHERE post_id = $1", [id]);
    const result = await pool.query(
      "DELETE FROM posts WHERE id=$1 AND author_id=$2 RETURNING *",
      [id, userId]
    );
    if (!result.rows.length) return res.status(403).json({ error: "Not authorized" });
    await removeFiles(recordings.rows);
    res.json({ message: "Post deleted" });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
