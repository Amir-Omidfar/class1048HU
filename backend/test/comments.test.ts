import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { POST, Site, startSite } from "./helpers";

let site: Site;
let postId: number;
before(async () => {
  site = await startSite("comments");
  await site.addUser("author", "member", "Amina");
  await site.addUser("reader", "member", "Reza");
  await site.addUser("guest", "guest");
  postId = (await site.call(200, "author", "POST", "/posts", POST)).id;
});
after(() => site?.stop());

test("members comment and see who wrote what", async () => {
  await site.call(200, "reader", "POST", "/comments", { postId, text: "سلام", language: "fa" });
  const [own] = await site.call(200, "reader", "GET", `/comments/${postId}`);
  assert.equal(own.text, "سلام");
  assert.equal(own.is_owner, true);
  const [seen] = await site.call(200, "author", "GET", `/comments/${postId}`);
  assert.equal(seen.author_name, "Reza Test");
  assert.equal(seen.is_owner, false);
  for (const user of [null, "guest"]) {
    const answer = await site.call(200, user, "GET", `/comments/${postId}`);
    assert.equal(answer.length, 1);
    assert.doesNotMatch(JSON.stringify(answer), /Reza|author_clerk_id|private\.test/);
  }
});

test("comments can be filtered by language and words", async () => {
  await site.call(200, "reader", "POST", "/comments", { postId, text: "Good point" });
  const count = async (query: string) => (await site.call(200, null, "GET", `/comments/${postId}?${query}`)).length;
  assert.equal(await count("search=good&language=en"), 1);
  assert.equal(await count("search=good&language=fa"), 0);
});

test("only members comment, and only on posts that exist", async () => {
  await site.call(401, null, "POST", "/comments", { postId, text: "x" });
  await site.call(403, "guest", "POST", "/comments", { postId, text: "x" });
  await site.call(400, "reader", "POST", "/comments", { postId: 99999, text: "x" });
  await site.call(400, "reader", "POST", "/comments", { postId });
});

test("a comment is deleted by its writer only", async () => {
  const { id } = await site.call(200, "reader", "POST", "/comments", { postId, text: "bye" });
  await site.call(401, null, "DELETE", `/comments/${id}`);
  await site.call(403, "author", "DELETE", `/comments/${id}`);
  await site.call(200, "reader", "DELETE", `/comments/${id}`);
  await site.call(404, "reader", "DELETE", `/comments/${id}`);
});
