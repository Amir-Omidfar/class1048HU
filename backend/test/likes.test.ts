import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { POST, Site, startSite } from "./helpers";

let site: Site;
let id: number;
before(async () => {
  site = await startSite("likes");
  await site.addUser("author", "member", "Amina");
  await site.addUser("reader", "member", "Reza");
  await site.addUser("guest", "guest");
  id = (await site.call(200, "author", "POST", "/posts", POST)).id;
});
after(() => site?.stop());

const seen = async (user: string | null) => {
  const post = await site.call(200, user, "GET", `/posts/${id}`);
  const listed = (await site.call(200, user, "GET", "/posts")).find((p: any) => p.id === id);
  for (const key of ["like_count", "is_liked", "comment_count", "members_only"]) assert.equal(listed[key], post[key], key);
  return { likes: post.like_count, mine: post.is_liked, comments: post.comment_count };
};

test("a like counts once and can be taken back", async () => {
  assert.deepEqual(await seen("reader"), { likes: 0, mine: false, comments: 0 });
  for (let i = 0; i < 2; i++)
    assert.deepEqual(await site.call(200, "reader", "PUT", `/posts/${id}/like`), { is_liked: true, like_count: 1 });
  await site.call(200, "author", "PUT", `/posts/${id}/like`);
  for (let i = 0; i < 2; i++)
    assert.deepEqual(await site.call(200, "author", "DELETE", `/posts/${id}/like`), { is_liked: false, like_count: 1 });
  assert.deepEqual(await seen("reader"), { likes: 1, mine: true, comments: 0 });
  assert.deepEqual(await seen("author"), { likes: 1, mine: false, comments: 0 });
});

test("everyone sees the count, but only members like", async () => {
  for (const [user, status] of [[null, 401], ["guest", 403]] as const) {
    assert.deepEqual(await seen(user), { likes: 1, mine: false, comments: 0 });
    await site.call(status, user, "PUT", `/posts/${id}/like`);
    await site.call(status, user, "DELETE", `/posts/${id}/like`);
  }
});

test("posts that do not exist cannot be liked", async () => {
  for (const bad of ["99999", "abc", "99999999999999"]) await site.call(404, "reader", "PUT", `/posts/${bad}/like`);
});

test("posts say how many comments they have", async () => {
  const comment = await site.call(200, "reader", "POST", "/comments", { postId: id, text: "one" });
  await site.call(200, "author", "POST", "/comments", { postId: id, text: "two" });
  assert.equal((await seen(null)).comments, 2);
  await site.call(200, "reader", "DELETE", `/comments/${comment.id}`);
  assert.equal((await seen(null)).comments, 1);
});

test("posts in private sections and their folders are marked", async () => {
  await site.addUser("admin", "admin");
  const section = await site.call(200, "admin", "POST", "/sections", { name_en: "Secret", members_only: true });
  const folder = await site.call(200, "admin", "POST", "/sections", { name_en: "Folder", parent_id: section.id });
  for (const [section_id, expected] of [[1, false], [section.id, true], [folder.id, true]]) {
    const post = await site.call(200, "author", "POST", "/posts", { ...POST, section_id });
    assert.equal((await site.call(200, "author", "GET", `/posts/${post.id}`)).members_only, expected);
  }
});

test("a liked post can be deleted, and its likes go with it", async () => {
  await site.call(200, "author", "DELETE", `/posts/${id}`);
  const { rows } = await site.db.query("SELECT 1 FROM post_likes WHERE post_id = $1", [id]);
  assert.equal(rows.length, 0);
});
