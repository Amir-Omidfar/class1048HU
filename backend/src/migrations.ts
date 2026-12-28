import fs from "fs";
import path from "path";
import { pool } from "./db";

const DIR = path.join(__dirname, "../migrations");
const LOCK = 1048; // any fixed number: stops two runs at the same time

// Databases set up before this command existed have no record of what was applied.
// Each of these is something the file creates.
const APPLIED_BY_HAND: Record<string, string> = {
  "001_init.sql": "SELECT to_regclass('posts') IS NOT NULL AS found",
  "002_clerk_users.sql": hasColumn("users", "clerk_id"),
  "003_sections.sql": hasColumn("posts", "section_id"),
  "004_rich_text.sql": hasColumn("posts", "content_html"),
  "005_private_sections.sql": hasColumn("sections", "members_only"),
};

function hasColumn(table: string, column: string) {
  return `SELECT EXISTS (SELECT 1 FROM information_schema.columns
          WHERE table_schema = current_schema() AND table_name = '${table}' AND column_name = '${column}') AS found`;
}

const files = () => fs.readdirSync(DIR).filter((f) => f.endsWith(".sql")).sort();

async function appliedMigrations(db: any): Promise<Set<string>> {
  const { rows } = await db.query("SELECT to_regclass('schema_migrations') IS NOT NULL AS found");
  if (rows[0].found) {
    const applied = await db.query("SELECT name FROM schema_migrations");
    return new Set(applied.rows.map((r: any) => r.name));
  }
  const applied = new Set<string>();
  for (const [name, check] of Object.entries(APPLIED_BY_HAND)) {
    if ((await db.query(check)).rows[0].found) applied.add(name);
  }
  return applied;
}

export async function pendingMigrations() {
  const applied = await appliedMigrations(pool);
  return files().filter((f) => !applied.has(f));
}

/** Applies every missing migration in order. A file that fails leaves the database as it was before it. */
export async function migrate(log: (line: string) => void) {
  const db = await pool.connect();
  try {
    await db.query("SELECT pg_advisory_lock($1)", [LOCK]);
    const applied = await appliedMigrations(db);

    await db.query("BEGIN");
    await db.query(
      "CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY, applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)"
    );
    for (const name of applied) {
      await db.query("INSERT INTO schema_migrations (name) VALUES ($1) ON CONFLICT DO NOTHING", [name]);
    }
    await db.query("COMMIT");

    const pending = files().filter((f) => !applied.has(f));
    for (const name of pending) {
      // The file and its record are saved together, so drop the file's own transaction
      const sql = fs.readFileSync(path.join(DIR, name), "utf8").replace(/^(BEGIN|COMMIT);\s*$/gm, "");
      try {
        await db.query("BEGIN");
        await db.query(sql);
        await db.query("INSERT INTO schema_migrations (name) VALUES ($1)", [name]);
        await db.query("COMMIT");
      } catch (err: any) {
        await db.query("ROLLBACK");
        throw new Error(`${name} failed, nothing from it was saved: ${err.message}`);
      }
      log(`Applied ${name}`);
    }
    if (!pending.length) log("The database is already up to date");
  } finally {
    await db.query("SELECT pg_advisory_unlock($1)", [LOCK]).catch(() => {});
    db.release();
  }
}
