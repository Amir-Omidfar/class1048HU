import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { POST, Site, startSite } from "./helpers";

let site: Site;
let admin: number, member: number, editor: number;
before(async () => {
  site = await startSite("users");
  admin = await site.addUser("admin", "admin", "Ada");
  member = await site.addUser("member", "member", "Mina");
  editor = await site.addUser("editor", "editor", "Edd");
});
after(() => site?.stop());

test("signed-out visitors get 401, not a redirect", async () => {
  await site.call(401, null, "GET", "/users/me");
  await site.call(401, null, "GET", "/protected");
  await site.call(401, null, "GET", "/users");
  await site.call(401, null, "PUT", `/users/${member}/role`, { role: "admin" });
});

test("forged and expired tokens are not accepted", async () => {
  const good = site.clerk.token("admin");
  const [head, , signature] = good.split(".");
  const payload = Buffer.from(JSON.stringify({ sub: "admin", exp: 9999999999 })).toString("base64url");
  for (const token of [`${head}.${payload}.${signature}`, site.clerk.token("admin", -30), "nonsense"]) {
    const res = await fetch(`${site.url}/users/me`, { headers: { authorization: `Bearer ${token}` } });
    assert.equal(res.status, 401);
  }
});

test("a new account is a guest and keeps one row", async () => {
  const first = await site.call(200, "new", "GET", "/users/me");
  assert.equal(first.role, "guest");
  assert.deepEqual(await site.call(200, "new", "GET", "/users/me"), first);
  assert.equal((await site.call(200, "new", "GET", "/protected")).userId, "new");
});

test("guests cannot post, comment or approve themselves until an admin does", async () => {
  const { id } = await site.call(200, "waiting", "GET", "/users/me");
  await site.call(403, "waiting", "POST", "/posts", POST);
  await site.call(403, "waiting", "POST", "/comments", { postId: 1, text: "hi" });
  await site.call(403, "waiting", "PUT", `/users/${id}/role`, { role: "member" });
  await site.call(200, "admin", "PUT", `/users/${id}/role`, { role: "member" });
  await site.call(200, "waiting", "POST", "/posts", POST);
});

test("only admins see the member list and change roles", async () => {
  for (const user of ["member", "editor"]) {
    await site.call(403, user, "GET", "/users");
    await site.call(403, user, "PUT", `/users/${member}/role`, { role: "admin" });
  }
  await site.call(400, "admin", "PUT", `/users/${editor}/role`, { role: "owner" });
  await site.call(404, "admin", "PUT", "/users/99999/role", { role: "member" });
  await site.call(400, "admin", "PUT", `/users/${admin}/role`, { role: "member" });
});

test("the member list has names and puts guests first", async () => {
  await site.addUser("late", "guest", "Lale");
  const users = await site.call(200, "admin", "GET", "/users");
  assert.equal(users[0].role, "guest");
  assert.ok(users.some((u: any) => u.name === "Lale Test" && u.email));
  assert.ok(users.every((u: any) => !("clerk_id" in u)));
});
