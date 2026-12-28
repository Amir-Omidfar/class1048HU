import { Router, Request, Response } from "express";
import { clerkClient } from "@clerk/express";
import { pool } from "../db";
import { requireUser, requireRole } from "../middleware/syncUser";

const router = Router();
const ROLES = ["member", "editor", "admin"];
const CLERK_PAGE = 100;

// The signed-in user. Calling this also creates their local row.
router.get("/me", requireUser, (_req: Request, res: Response) => {
  res.json({ id: res.locals.userId, role: res.locals.role });
});

// Names and emails live in Clerk; the list still loads without them if Clerk is unreachable.
async function clerkProfiles(ids: string[]) {
  const profiles = new Map<string, { name: string; email: string }>();
  try {
    for (let i = 0; i < ids.length; i += CLERK_PAGE) {
      const { data } = await clerkClient.users.getUserList({
        userId: ids.slice(i, i + CLERK_PAGE),
        limit: CLERK_PAGE,
      });
      for (const u of data) {
        profiles.set(u.id, {
          name: [u.firstName, u.lastName].filter(Boolean).join(" ") || u.username || "",
          email: u.primaryEmailAddress?.emailAddress || "",
        });
      }
    }
  } catch (err) {
    console.error("Could not load profiles from Clerk:", err);
  }
  return profiles;
}

router.get("/", requireUser, requireRole("admin"), async (_req: Request, res: Response) => {
  try {
    const { rows } = await pool.query(
      "SELECT id, clerk_id, role FROM users WHERE clerk_id IS NOT NULL ORDER BY id"
    );
    const profiles = await clerkProfiles(rows.map((r: any) => r.clerk_id));
    res.json(
      rows.map((r: any) => ({
        id: r.id,
        role: r.role,
        name: profiles.get(r.clerk_id)?.name || "",
        email: profiles.get(r.clerk_id)?.email || "",
      }))
    );
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

router.put("/:id/role", requireUser, requireRole("admin"), async (req: Request, res: Response) => {
  const { role } = req.body;
  if (!ROLES.includes(role)) return res.status(400).json({ error: "Invalid role" });
  // Keeps the site from ending up without an admin
  if (req.params.id === String(res.locals.userId))
    return res.status(400).json({ error: "You cannot change your own role" });

  try {
    const result = await pool.query("UPDATE users SET role = $1 WHERE id = $2 RETURNING id, role", [
      role,
      req.params.id,
    ]);
    if (!result.rows.length) return res.status(404).json({ error: "Not found" });
    res.json(result.rows[0]);
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
