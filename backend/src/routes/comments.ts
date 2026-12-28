import { Router, Request, Response } from "express";
import { pool } from "../db";
import { getAuth } from "@clerk/express";
import { requireUser } from "../middleware/syncUser";
import { withAuthorNames } from "../utils/profiles";

const router = Router();

// Add comment
router.post("/", requireUser, async (req: Request, res: Response) => {
  const { postId, text, language } = req.body;
  const { userId } = res.locals;

  try {
    const result = await pool.query(
      "INSERT INTO comments (post_id, user_id, text, language) VALUES ($1, $2, $3, $4) RETURNING *",
      [postId, userId, text, language || "en"]
    );
    res.json(result.rows[0]);
  } catch (err: any) {
    res.status(400).json({ error: err.message });
  }
});

// Get comments for a post (with optional lang + search)
router.get("/:postId", async (req: Request, res: Response) => {
  const { language, search } = req.query;
  const { postId } = req.params;

  const viewerId = getAuth(req).userId;

  let query = `
    SELECT c.*, COALESCE(u.clerk_id = $2, false) AS is_owner, u.clerk_id AS author_clerk_id
    FROM comments c LEFT JOIN users u ON u.id = c.user_id
    WHERE c.post_id = $1`;
  const values: any[] = [postId, viewerId];

  if (language) {
    values.push(language);
    query += ` AND language = $${values.length}`;
  }
  if (search) {
    values.push(`%${search}%`);
    query += ` AND text ILIKE $${values.length}`;
  }

  query += " ORDER BY c.created_at DESC";

  try {
    const result = await pool.query(query, values);
    res.json(await withAuthorNames(result.rows, viewerId));
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// Delete comment
router.delete("/:id", requireUser, async (req: Request, res: Response) => {
  const { userId } = res.locals;

  try {
    // Ensure the comment belongs to the user
    const commentResult = await pool.query("SELECT * FROM comments WHERE id = $1", [req.params.id]);
    if (commentResult.rows.length === 0) return res.status(404).json({ error: "Not found" });
    if (commentResult.rows[0].user_id !== userId) return res.status(403).json({ error: "Forbidden" });

    await pool.query("DELETE FROM comments WHERE id = $1", [req.params.id]);
    res.json({ message: "Comment deleted" });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});


export default router;
