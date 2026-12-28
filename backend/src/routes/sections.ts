import { Router, Request, Response } from "express";
import { pool } from "../db";
import { requireUser, requireRole } from "../middleware/syncUser";

const router = Router();
const canManage = [requireUser, requireRole("editor", "admin")];

// Either name may be left out; it then falls back to the other one.
function readNames(body: any) {
  const clean = (v: unknown) => (typeof v === "string" ? v.trim() : "");
  const en = clean(body.name_en);
  const fa = clean(body.name_fa);
  if ((!en && !fa) || en.length > 100 || fa.length > 100) return null;
  return { en: en || fa, fa: fa || en };
}

router.get("/", async (_req: Request, res: Response) => {
  try {
    const result = await pool.query(
      `SELECT s.id, s.parent_id, s.name_en, s.name_fa,
              (SELECT COUNT(*)::int FROM posts p WHERE p.section_id = s.id) AS post_count
       FROM sections s ORDER BY s.id`
    );
    res.json(result.rows);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.post("/", canManage, async (req: Request, res: Response) => {
  const names = readNames(req.body);
  if (!names) return res.status(400).json({ error: "A name of up to 100 characters is required" });
  const parentId = req.body.parent_id ?? null;

  try {
    if (parentId !== null) {
      if (!Number.isInteger(parentId)) return res.status(400).json({ error: "Invalid section" });
      const parent = await pool.query("SELECT parent_id FROM sections WHERE id = $1", [parentId]);
      if (!parent.rows.length) return res.status(400).json({ error: "Section not found" });
      if (parent.rows[0].parent_id !== null)
        return res.status(400).json({ error: "Folders cannot contain other folders" });
    }
    const result = await pool.query(
      "INSERT INTO sections (parent_id, name_en, name_fa, created_by) VALUES ($1, $2, $3, $4) RETURNING *",
      [parentId, names.en, names.fa, res.locals.userId]
    );
    res.json(result.rows[0]);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.put("/:id", canManage, async (req: Request, res: Response) => {
  const names = readNames(req.body);
  if (!names) return res.status(400).json({ error: "A name of up to 100 characters is required" });

  try {
    const result = await pool.query(
      "UPDATE sections SET name_en = $1, name_fa = $2 WHERE id = $3 RETURNING *",
      [names.en, names.fa, req.params.id]
    );
    if (!result.rows.length) return res.status(404).json({ error: "Not found" });
    res.json(result.rows[0]);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.delete("/:id", canManage, async (req: Request, res: Response) => {
  try {
    const result = await pool.query("DELETE FROM sections WHERE id = $1 RETURNING id", [req.params.id]);
    if (!result.rows.length) return res.status(404).json({ error: "Not found" });
    res.json({ message: "Section deleted" });
  } catch (err: any) {
    // 23503: still referenced by posts or folders
    if (err.code === "23503") return res.status(409).json({ error: "Section is not empty" });
    res.status(500).json({ error: err.message });
  }
});

export default router;
