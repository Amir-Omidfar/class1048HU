import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { BACKEND, connect, createDatabase, migrate, migrateInBackground } from "./helpers";

const DIR = path.join(BACKEND, "migrations");
const files = fs.readdirSync(DIR).filter((f) => f.endsWith(".sql")).sort();

async function withDatabase(name: string, run: (database: string, db: any) => Promise<void>) {
  const database = await createDatabase(name);
  const db = await connect(database.name);
  try {
    await run(database.name, db);
  } finally {
    await db.end();
    await database.drop();
  }
}

const recorded = async (db: any) =>
  (await db.query("SELECT name FROM schema_migrations ORDER BY name")).rows.map((r: any) => r.name);

test("an empty database gets every migration, once", () =>
  withDatabase("migrate_empty", async (database, db) => {
    const first = migrate(database);
    assert.equal(first.code, 0, first.output);
    assert.deepEqual(await recorded(db), files);
    const second = migrate(database);
    assert.equal(second.code, 0, second.output);
    assert.match(second.output, /already up to date/);
  }));

test("a database that was updated by hand is recognised and keeps its data", () =>
  withDatabase("migrate_hand", async (database, db) => {
    for (const file of files.filter((f) => f < "006")) await db.query(fs.readFileSync(path.join(DIR, file), "utf8"));
    await db.query("INSERT INTO users (clerk_id) VALUES ('someone')");
    const run = migrate(database);
    assert.equal(run.code, 0, run.output);
    assert.doesNotMatch(run.output, /Applied 00[1-5]/);
    assert.deepEqual(await recorded(db), files);
    assert.equal((await db.query("SELECT role FROM users")).rows[0].role, "guest");
  }));

test("two runs at the same time do not get in each other's way", () =>
  withDatabase("migrate_race", async (database, db) => {
    assert.deepEqual(await Promise.all([migrateInBackground(database), migrateInBackground(database)]), [0, 0]);
    assert.deepEqual(await recorded(db), files);
  }));
