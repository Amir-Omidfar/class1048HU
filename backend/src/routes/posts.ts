import { Router, Request, Response } from "express";
import { getAuth } from "@clerk/express";
import { pool } from "../db";
import { requireUser } from "../middleware/syncUser";

const router = Router();

// $1 is the viewer's Clerk id (null when signed out)
const SELECT_POSTS = `
  SELECT p.*, COALESCE(u.clerk_id = $1, false) AS is_owner
  FROM posts p LEFT JOIN users u ON u.id = p.author_id`;

// Create a post
router.post("/", requireUser, async (req: Request, res: Response) => {
  const { title, content, tags, language } = req.body;
  const { userId } = res.locals;

  try {
    const result = await pool.query(
      "INSERT INTO posts (title, content, tags, language, author_id) VALUES ($1, $2, $3, $4, $5) RETURNING *",
      [title, content, tags || [], language || "en", userId]
    );
    res.json(result.rows[0]);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// Get posts
router.get("/", async (req: Request, res: Response) => {
  const { language, tag, search } = req.query;
  let query = `${SELECT_POSTS} WHERE 1=1`;
  const values: any[] = [getAuth(req).userId];

  if (language) {
    values.push(language);
    query += ` AND language = $${values.length}`;
  }
  if (tag) {
    values.push(tag);
    query += ` AND $${values.length} = ANY(tags)`;
  }
  if (search) {
    values.push(`%${search}%`);
    query += ` AND (title ILIKE $${values.length} OR content ILIKE $${values.length})`;
  }

  query += " ORDER BY p.created_at DESC";

  try {
    const result = await pool.query(query, values);
    res.json(result.rows);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Single post
router.get("/:id", async (req: Request, res: Response) => {
  try {
    const result = await pool.query(`${SELECT_POSTS} WHERE p.id = $2`, [
      getAuth(req).userId,
      req.params.id,
    ]);
    if (!result.rows.length) return res.status(404).json({ error: "Not found" });
    res.json(result.rows[0]);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Update post
router.put("/:id", requireUser, async (req: Request, res: Response) => {
  const { id } = req.params;
  const { title, content, tags, language } = req.body;
  const { userId } = res.locals;

  try {
    const result = await pool.query(
      `UPDATE posts
       SET title=$1, content=$2, tags=$3, language=$4
       WHERE id=$5 AND author_id=$6
       RETURNING *`,
      [title, content, tags || [], language || "en", id, userId]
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
    const result = await pool.query(
      "DELETE FROM posts WHERE id=$1 AND author_id=$2 RETURNING *",
      [id, userId]
    );
    if (!result.rows.length) return res.status(403).json({ error: "Not authorized" });
    res.json({ message: "Post deleted" });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
