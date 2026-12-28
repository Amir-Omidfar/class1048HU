import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { POST, Site, startSite } from "./helpers";

let site: Site;
let member: number, section: any, folder: any, inSection: any, inFolder: any;
before(async () => {
  site = await startSite("private");
  await site.addUser("admin", "admin");
  member = await site.addUser("member", "member");
  await site.addUser("guest", "guest");
  section = await site.call(200, "admin", "POST", "/sections", { name_en: "Secret", members_only: true });
  folder = await site.call(200, "admin", "POST", "/sections", { name_en: "Secret folder", parent_id: section.id });
  const post = { ...POST, title: "Hidden", tags: ["hidden"] };
  inSection = await site.call(200, "member", "POST", "/posts", { ...post, section_id: section.id });
  inFolder = await site.call(200, "member", "POST", "/posts", { ...post, section_id: folder.id });
  await site.call(200, "member", "POST", "/comments", { postId: inFolder.id, text: "hidden words" });
  await site.call(200, "member", "POST", "/posts", { ...POST, title: "Open" });
});
after(() => site?.stop());

for (const user of [null, "guest"])
  test(`nothing private reaches ${user ?? "signed-out visitors"}`, async () => {
    assert.doesNotMatch(JSON.stringify(await site.call(200, user, "GET", "/sections")), /Secret/);
    assert.deepEqual((await site.call(200, user, "GET", "/posts")).map((p: any) => p.title), ["Open"]);
    for (const query of ["search=hidden", "tag=hidden", `section=${section.id}`, `section=${folder.id}`, `language=en&tag=hidden&section=${section.id}`])
      assert.deepEqual(await site.call(200, user, "GET", `/posts?${query}`), [], query);
    for (const { id } of [inSection, inFolder]) await site.call(404, user, "GET", `/posts/${id}`);
    assert.deepEqual(await site.call(200, user, "GET", `/comments/${inFolder.id}`), []);
    assert.deepEqual(await site.call(200, user, "GET", `/comments/${inFolder.id}?search=hidden&language=en`), []);
  });

test("members see private sections, folders, posts and comments", async () => {
  const sections = await site.call(200, "member", "GET", "/sections");
  assert.equal(sections.filter((s: any) => s.members_only).length, 2);
  assert.equal((await site.call(200, "member", "GET", `/posts?section=${section.id}`)).length, 2);
  await site.call(200, "member", "GET", `/posts/${inFolder.id}`);
  assert.equal((await site.call(200, "member", "GET", `/comments/${inFolder.id}`)).length, 1);
});

test("renaming keeps a section private, and folders have no setting of their own", async () => {
  assert.equal((await site.call(200, "admin", "PUT", `/sections/${section.id}`, { name_en: "Secret 2" })).members_only, true);
  const changed = await site.call(200, "admin", "PUT", `/sections/${folder.id}`, { name_en: "Secret folder", members_only: true });
  assert.equal(changed.members_only, false);
  await site.call(400, "admin", "PUT", `/sections/${section.id}`, { name_en: "x", members_only: "no" });
  await site.call(403, "member", "PUT", `/sections/${section.id}`, { name_en: "x", members_only: false });
});

test("someone made a guest again loses access at once", async () => {
  await site.call(200, "admin", "PUT", `/users/${member}/role`, { role: "guest" });
  await site.call(404, "member", "GET", `/posts/${inSection.id}`);
  await site.call(403, "member", "PUT", `/posts/${inSection.id}`, POST);
});

test("opening a section opens its folders too", async () => {
  await site.call(200, "admin", "PUT", `/sections/${section.id}`, { name_en: "Open now", members_only: false });
  assert.equal((await site.call(200, null, "GET", `/posts?section=${section.id}`)).length, 2);
});
