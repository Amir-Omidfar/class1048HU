import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { after, before, test } from "node:test";
import { startFakeS3 } from "./fakeS3";
import { BACKEND, POST, Site, startSite } from "./helpers";

const SITE = "https://class.example";

let site: Site;
let s3: Awaited<ReturnType<typeof startFakeS3>>;
before(async () => {
  const build = spawnSync(process.execPath, [path.join(BACKEND, "node_modules/typescript/bin/tsc")], { cwd: BACKEND, encoding: "utf8" });
  assert.equal(build.status, 0, build.stdout);
  s3 = await startFakeS3();
  site = await startSite("live", { live: true, env: { R2_ACCOUNT_ID: "account", ...s3.env, SITE_URL: `${SITE}/, https://www.class.example` } });
  await site.addUser("mina", "member", "Mina");
});
after(async () => {
  await site?.stop();
  s3?.stop();
});

test("the built server works with the settings of the live site", async () => {
  assert.deepEqual(await site.call(200, null, "GET", "/health"), { ok: true });
  const { id } = await site.call(200, "mina", "POST", "/posts", POST);
  assert.equal((await site.call(200, "mina", "GET", `/posts/${id}`)).author_name, "Mina Test");
});

test("it keeps running when the database closes its connections", async () => {
  await site.call(200, null, "GET", "/sections");
  const others = "FROM pg_stat_activity WHERE datname = current_database() AND pid <> pg_backend_pid()";
  const { rowCount } = await site.db.query(`SELECT pg_terminate_backend(pid) ${others}`);
  assert.ok(rowCount > 0);
  // Closing them takes a moment, longer on a busy computer
  for (let i = 0; (await site.db.query(`SELECT 1 ${others}`)).rowCount > 0; i++) {
    assert.ok(i < 100, "the connections were not closed");
    await new Promise((r) => setTimeout(r, 100));
  }
  await site.call(200, null, "GET", "/health"); // by its answer, the server has noticed too
  await site.call(200, null, "GET", "/sections");
});

test("only the class site can use the API from a browser", async () => {
  const allowed = async (Origin: string) =>
    (await fetch(`${site.url}/sections`, { headers: { Origin } })).headers.get("access-control-allow-origin");
  assert.equal(await allowed(SITE), SITE);
  assert.equal(await allowed("https://www.class.example"), "https://www.class.example");
  assert.equal(await allowed("https://other.example"), null);
});

test("a sign-in made for another site is refused", async () => {
  const status = async (from: string) =>
    (await fetch(`${site.url}/users/me`, { headers: { authorization: `Bearer ${site.clerk.token("mina", 3600, from)}` } })).status;
  assert.equal(await status(SITE), 200);
  assert.equal(await status("https://other.example"), 401);
});

test("visitors do not see the details of an error", async () => {
  const res = await fetch(`${site.url}/posts`, { method: "POST", headers: { "content-type": "application/json" }, body: "{" });
  assert.deepEqual(await res.json(), { error: "Internal Server Error" });
});

test("it does not start with a setting missing, and says which", () => {
  const run = spawnSync(process.execPath, ["dist/index.js"], {
    cwd: BACKEND,
    env: { ...process.env, ...site.clerk.env, NODE_ENV: "production", DATABASE_URL: "", SITE_URL: SITE, R2_ACCOUNT_ID: "a", R2_ACCESS_KEY_ID: "a", R2_SECRET_ACCESS_KEY: "a", R2_BUCKET: "" },
    encoding: "utf8",
    timeout: 20_000,
  });
  assert.equal(run.status, 1);
  assert.match(run.stderr, /missing: DATABASE_URL, R2_BUCKET/);
});
