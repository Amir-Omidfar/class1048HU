import { Request, Response, NextFunction } from "express";
import { getAuth } from "@clerk/express";
import { pool } from "../db";

/**
 * Requires a signed-in Clerk user and exposes their local users.id as
 * res.locals.userId (and role as res.locals.role), creating the row on first use.
 *
 * Used instead of Clerk's requireAuth(), which redirects to a sign-in page
 * rather than returning a 401 as an API should.
 */
export const requireUser = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const { userId: clerkId } = getAuth(req);
    if (!clerkId) return res.status(401).json({ error: "Auth required" });

    const find = () => pool.query("SELECT id, role FROM users WHERE clerk_id = $1", [clerkId]);
    let result = await find();
    if (!result.rows.length) {
      await pool.query(
        "INSERT INTO users (clerk_id) VALUES ($1) ON CONFLICT (clerk_id) DO NOTHING",
        [clerkId]
      );
      result = await find();
    }

    res.locals.userId = result.rows[0].id;
    res.locals.role = result.rows[0].role;
    next();
  } catch (err) {
    next(err);
  }
};

/** Use after requireUser. */
export const requireRole =
  (...roles: string[]) =>
  (_req: Request, res: Response, next: NextFunction) => {
    if (!roles.includes(res.locals.role)) return res.status(403).json({ error: "Forbidden" });
    next();
  };
