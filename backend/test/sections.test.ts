import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { POST, Site, startSite } from "./helpers";

let site: Site;
before(async () => {
  site = await startSite("sections");
  await site.addUser("admin", "admin");
  await site.addUser("editor", "editor");
  await site.addUser("member", "member");
});
after(() => site?.stop());

const add = (body: object) => site.call(200, "editor", "POST", "/sections", body);

test("only editors and admins manage sections", async () => {
  const { id } = await add({ name_en: "Rules" });
  for (const [status, user] of [[401, null], [403, "member"]] as const) {
    await site.call(status, user, "POST", "/sections", { name_en: "x" });
    await site.call(status, user, "PUT", `/sections/${id}`, { name_en: "x" });
    await site.call(status, user, "DELETE", `/sections/${id}`);
  }
  await site.call(200, "admin", "PUT", `/sections/${id}`, { name_en: "Rules 2" });
});

test("one name is enough, none or too long is not", async () => {
  assert.equal((await add({ name_fa: "خاطرات" })).name_en, "خاطرات");
  assert.equal((await add({ name_en: " Memories " })).name_fa, "Memories");
  await site.call(400, "editor", "POST", "/sections", { name_en: " " });
  await site.call(400, "editor", "POST", "/sections", { name_en: "x".repeat(101) });
});

test("folders go one level deep", async () => {
  const section = await add({ name_en: "Parent" });
  const folder = await add({ name_en: "Folder", parent_id: section.id });
  assert.equal(folder.parent_id, section.id);
  await site.call(400, "editor", "POST", "/sections", { name_en: "x", parent_id: folder.id });
  await site.call(400, "editor", "POST", "/sections", { name_en: "x", parent_id: 99999 });
  await site.call(400, "editor", "POST", "/sections", { name_en: "x", parent_id: "1" });
});

test("a section shows and counts its posts, and lists those in its folders", async () => {
  const section = await add({ name_en: "Counted" });
  const folder = await add({ name_en: "Counted folder", parent_id: section.id });
  await site.call(200, "member", "POST", "/posts", { ...POST, section_id: folder.id });
  const posts = await site.call(200, null, "GET", `/posts?section=${section.id}`);
  assert.equal(posts.length, 1);
  assert.equal(posts[0].section_name_en, "Counted folder");
  const all = await site.call(200, null, "GET", "/sections");
  assert.equal(all.find((s: any) => s.id === folder.id).post_count, 1);
  assert.equal(all.find((s: any) => s.id === section.id).post_count, 0);
});

test("only empty sections can be deleted", async () => {
  const section = await add({ name_en: "Full" });
  const folder = await add({ name_en: "Full folder", parent_id: section.id });
  const post = await site.call(200, "member", "POST", "/posts", { ...POST, section_id: folder.id });
  await site.call(409, "editor", "DELETE", `/sections/${folder.id}`);
  await site.call(409, "editor", "DELETE", `/sections/${section.id}`);
  await site.call(200, "member", "DELETE", `/posts/${post.id}`);
  await site.call(200, "editor", "DELETE", `/sections/${folder.id}`);
  await site.call(200, "editor", "DELETE", `/sections/${section.id}`);
  await site.call(404, "editor", "DELETE", `/sections/${section.id}`);
  await site.call(404, "editor", "PUT", `/sections/${section.id}`, { name_en: "x" });
});
