import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { POST, Site, startSite } from "./helpers";

let site: Site;
before(async () => {
  site = await startSite("posts");
  await site.addUser("author", "member", "Amina");
  await site.addUser("other", "member", "Omid");
  await site.addUser("admin", "admin");
  await site.addUser("guest", "guest");
});
after(() => site?.stop());

const add = (post: object) => site.call(200, "author", "POST", "/posts", { ...POST, ...post });

test("a post can be created, read, edited and deleted by its author", async () => {
  const { id } = await add({ title: " First ", tags: ["a", "b"], language: "fa" });
  const post = await site.call(200, "author", "GET", `/posts/${id}`);
  assert.equal(post.title, "First");
  assert.deepEqual(post.tags, ["a", "b"]);
  assert.equal(post.language, "fa");
  assert.equal(post.is_owner, true);
  assert.deepEqual(post.recordings, []);

  await site.call(200, "author", "PUT", `/posts/${id}`, { ...POST, title: "Changed", content_html: "<p>new words</p>" });
  const edited = await site.call(200, null, "GET", `/posts/${id}`);
  assert.equal(edited.title, "Changed");
  assert.equal(edited.content, "new words");
  assert.equal(edited.is_owner, false);

  await site.call(200, "author", "DELETE", `/posts/${id}`);
  await site.call(404, "author", "GET", `/posts/${id}`);
});

test("deleting a post takes its comments with it", async () => {
  const { id } = await add({});
  await site.call(200, "other", "POST", "/comments", { postId: id, text: "hi" });
  await site.call(200, "author", "DELETE", `/posts/${id}`);
  const { rows } = await site.db.query("SELECT 1 FROM comments WHERE post_id = $1", [id]);
  assert.equal(rows.length, 0);
});

test("nobody else can edit or delete a post", async () => {
  const { id } = await add({ title: "Mine" });
  for (const user of ["other", "admin"]) {
    await site.call(403, user, "PUT", `/posts/${id}`, POST);
    await site.call(403, user, "DELETE", `/posts/${id}`);
  }
  await site.call(403, "guest", "PUT", `/posts/${id}`, POST);
  await site.call(403, "guest", "DELETE", `/posts/${id}`);
  await site.call(401, null, "POST", "/posts", POST);
  await site.call(401, null, "PUT", `/posts/${id}`, POST);
  await site.call(401, null, "DELETE", `/posts/${id}`);
  assert.equal((await site.call(200, null, "GET", `/posts/${id}`)).title, "Mine");
});

test("incomplete posts are refused", async () => {
  for (const wrong of [
    { title: " " },
    { title: undefined },
    { content_html: undefined },
    { content_html: "<p> </p><p></p>" },
    { content_html: "<script>x</script>" },
    { section_id: undefined },
    { section_id: "1" },
    { section_id: 99999 },
  ])
    await site.call(400, "author", "POST", "/posts", { ...POST, ...wrong });
});

test("dangerous HTML is removed and formatting is kept", async () => {
  const { content_html: html, content } = await add({
    content_html:
      '<h2 dir="auto" onclick="x()" style="color:red">T &amp; &lt;b&gt;</h2><p>سلام <strong>دنیا</strong></p>' +
      '<script>alert(1)</script><img src=x onerror=alert(1)><a href="javascript:alert(1)">bad</a>' +
      '<a href="//evil.test">relative</a><a href="https://ok.test" onmouseover="x">ok</a>' +
      '<iframe src="https://evil.test"></iframe><ul><li><p>one</p></li></ul><svg onload=alert(1)></svg>',
  });
  assert.doesNotMatch(html, /script|onclick|onerror|onmouse|onload|style|dir=|<img|iframe|svg|evil/i);
  assert.match(html, /<strong>دنیا<\/strong>/);
  assert.match(html, /<ul><li>/);
  assert.match(html, /href="https:\/\/ok\.test"[^>]*noopener/);
  assert.ok(content.startsWith("T & <b>\nسلام دنیا"), content);
});

test("posts can be filtered by language, tag, words and section together", async () => {
  await add({ title: "Needle", tags: ["sewing"], language: "fa", content_html: "<p>نخ <strong>سوزن</strong></p>" });
  const found = (query: string) => site.call(200, null, "GET", `/posts?${query}`).then((r) => r.map((p: any) => p.title));
  assert.deepEqual(await found("search=needle"), ["Needle"]);
  assert.deepEqual(await found(`search=${encodeURIComponent("نخ سوزن")}`), ["Needle"]);
  assert.deepEqual(await found("tag=sewing"), ["Needle"]);
  assert.deepEqual(await found("language=fa&tag=sewing&search=needle&section=1"), ["Needle"]);
  assert.deepEqual(await found("language=en&tag=sewing"), []);
  assert.deepEqual(await found("search=strong"), []); // the HTML itself is not searched
});

test("names are for approved members only, and emails for nobody", async () => {
  const { id } = await add({ title: "Named" });
  assert.equal((await site.call(200, "other", "GET", `/posts/${id}`)).author_name, "Amina Test");
  for (const user of [null, "guest"])
    for (const route of [`/posts/${id}`, "/posts"]) {
      const answer = JSON.stringify(await site.call(200, user, "GET", route));
      assert.doesNotMatch(answer, /Amina|author_clerk_id|private\.test/);
    }
  assert.doesNotMatch(JSON.stringify(await site.call(200, "other", "GET", "/posts")), /author_clerk_id|private\.test/);
});

test("very long posts are accepted", async () => {
  await add({ content_html: `<p>${"متن ".repeat(60000)}</p>` });
});
