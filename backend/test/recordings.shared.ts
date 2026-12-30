import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { test } from "node:test";
import { POST, Site } from "./helpers";

const PART = 16 * 1024 * 1024;

/** What must hold wherever recordings are kept. `stored` counts files and unfinished uploads. */
export function recordingTests(getSite: () => Site, stored: () => number) {
  const call: Site["call"] = (...args) => getSite().call(...args);
  const newPost = async (section_id = 1) => (await call(200, "author", "POST", "/posts", { ...POST, section_id })).id as number;
  const start = (status: number, user: string | null, body: object) => call(status, user, "POST", "/recordings", body);

  async function sendPart(id: number, part: number, data: Buffer) {
    const { url } = await call(200, "author", "POST", `/recordings/${id}/parts/${part}`);
    const res = await fetch(url, { method: "PUT", body: new Uint8Array(data) });
    assert.equal(res.status, 200);
  }
  async function upload(post_id: number, file_name = "voice.mp3", data = Buffer.from("12345")) {
    const { id } = await start(200, "author", { post_id, file_name, size: data.length });
    await sendPart(id, 1, data);
    await call(200, "author", "POST", `/recordings/${id}/complete`);
    return id as number;
  }

  test("a large file arrives whole, with its parts sent out of order", async () => {
    const post_id = await newPost();
    const data = randomBytes(2 * PART + 12345);
    const { id, part_size } = await start(200, "author", { post_id, file_name: "class 1.MP4", size: data.length });
    assert.equal(part_size, PART);

    await sendPart(id, 3, data.subarray(2 * PART));
    await sendPart(id, 1, data.subarray(0, PART));
    await call(400, "author", "POST", `/recordings/${id}/complete`);
    const unfinished = await call(200, "author", "GET", `/posts/${post_id}`);
    assert.equal(unfinished.has_recording, false);
    assert.deepEqual(unfinished.recordings, []);

    await sendPart(id, 2, data.subarray(PART, 2 * PART));
    await call(200, "author", "POST", `/recordings/${id}/complete`);
    await call(200, "author", "POST", `/recordings/${id}/complete`); // a repeated request is fine
    await call(409, "author", "POST", `/recordings/${id}/parts/1`);

    const post = await call(200, "other", "GET", `/posts/${post_id}`);
    assert.equal(post.has_recording, true);
    const [{ url, ...recording }] = post.recordings;
    assert.deepEqual(recording, { id, file_name: "class 1.MP4", content_type: "video/mp4", size: data.length });
    const res = await fetch(url);
    assert.equal(res.headers.get("content-type"), "video/mp4");
    assert.ok(Buffer.from(await res.arrayBuffer()).equals(data));

    const list = await call(200, null, "GET", "/posts");
    assert.equal(list.find((p: any) => p.id === post_id).has_recording, true);
    assert.doesNotMatch(JSON.stringify([list, post]), /storage_key|upload_id/);
  });

  test("only the author, while a member, adds recordings to a post", async () => {
    const post_id = await newPost();
    const body = { post_id, file_name: "a.mp3", size: 5 };
    await start(401, null, body);
    await start(403, "guest", body);
    await start(403, "other", body);
    const { id } = await start(200, "author", body);
    await call(404, "other", "POST", `/recordings/${id}/parts/1`);
    await call(404, "other", "POST", `/recordings/${id}/complete`);
    await call(404, "other", "DELETE", `/recordings/${id}`);
    await call(404, "author", "POST", "/recordings/abc/parts/1");
    for (const part of ["0", "2", "x"]) await call(400, "author", "POST", `/recordings/${id}/parts/${part}`);
    await call(200, "author", "DELETE", `/recordings/${id}`);
  });

  test("other kinds of files and wrong sizes are refused", async () => {
    const post_id = await newPost();
    for (const file_name of ["page.html", "image.svg", "macro.docm", "archive.zip", "mp4", "", undefined, "a.mp3.exe"])
      await start(400, "author", { post_id, file_name, size: 5 });
    for (const size of [0, -1, 1.5, "5", undefined, 3 * 1024 ** 3 + 1])
      await start(400, "author", { post_id, file_name: "a.mp3", size });
    await start(400, "author", { file_name: "a.mp3", size: 5 });
  });

  test("images and documents are attached with their own type and name", async () => {
    const post_id = await newPost();
    const pdf = "application/pdf";
    const office = "application/vnd.openxmlformats-officedocument.";
    const expected: [string, string, "inline" | "attachment"][] = [
      ["photo.JPG", "image/jpeg", "inline"],
      ["جزوه (۱) 'a'.pdf", pdf, "inline"],
      ["notes.docx", `${office}wordprocessingml.document`, "attachment"],
      ["slides.pptx", `${office}presentationml.presentation`, "attachment"],
      ["متن.txt", "text/plain; charset=utf-8", "attachment"],
    ];
    for (const [name] of expected) await upload(post_id, name);
    const post = await call(200, null, "GET", `/posts/${post_id}`);
    assert.deepEqual([post.has_recording, post.has_attachment], [false, true]);
    assert.equal(post.recordings.length, expected.length);
    for (const [i, [name, type, how]] of expected.entries()) {
      const file = post.recordings[i];
      assert.deepEqual([file.file_name, file.content_type], [name, type]);
      const res = await fetch(file.url);
      assert.equal(res.headers.get("content-type"), type);
      const [shown, encoded] = res.headers.get("content-disposition")!.split("; filename*=UTF-8''");
      assert.equal(shown, how, name);
      assert.doesNotMatch(encoded, /['() ]/);
      assert.equal(decodeURIComponent(encoded), name);
      assert.equal(await res.text(), "12345");
    }
    const onlySound = await newPost();
    await upload(onlySound);
    const listed = (await call(200, null, "GET", "/posts")).find((p: any) => p.id === onlySound);
    assert.deepEqual([listed.has_recording, listed.has_attachment], [true, false]);
  });

  test("images and documents have lower size limits", async () => {
    const post_id = await newPost();
    for (const [file_name, max] of [["a.png", 20], ["a.pdf", 100]] as const) {
      await start(400, "author", { post_id, file_name, size: max * 1024 ** 2 + 1 });
      const { id } = await start(200, "author", { post_id, file_name, size: max * 1024 ** 2 });
      await call(200, "author", "DELETE", `/recordings/${id}`);
    }
  });

  test("recordings in a private section are hidden with their post", async () => {
    const section = await call(200, "admin", "POST", "/sections", { name_en: "Classes", members_only: true });
    const post_id = await newPost(section.id);
    await upload(post_id);
    assert.equal((await call(200, "other", "GET", `/posts/${post_id}`)).recordings.length, 1);
    for (const user of [null, "guest"]) await call(404, user, "GET", `/posts/${post_id}`);
  });

  test("files are removed with their recording and with their post", async () => {
    const before = stored();
    const post_id = await newPost();
    const first = await upload(post_id);
    await upload(post_id, "second.wav");
    await start(200, "author", { post_id, file_name: "unfinished.mp3", size: 5 });
    assert.equal(stored(), before + 3);

    await call(200, "author", "DELETE", `/recordings/${first}`);
    assert.equal(stored(), before + 2);
    const { recordings } = await call(200, "author", "GET", `/posts/${post_id}`);
    assert.deepEqual(recordings.map((r: any) => r.file_name), ["second.wav"]);

    await call(403, "other", "DELETE", `/posts/${post_id}`);
    assert.equal((await fetch(recordings[0].url)).status, 200);
    await call(200, "author", "DELETE", `/posts/${post_id}`);
    assert.equal((await fetch(recordings[0].url)).status, 404);
    assert.equal(stored(), before);
  });

  test("uploads abandoned for a day are cleared", async () => {
    const post_id = await newPost();
    const body = { post_id, file_name: "a.mp3", size: 5 };
    const { id: old } = await start(200, "author", body);
    await getSite().db.query("UPDATE recordings SET created_at = created_at - INTERVAL '2 days' WHERE id = $1", [old]);
    const before = stored();
    await start(200, "author", body);
    assert.equal(stored(), before); // one gone, one new
    await call(404, "author", "POST", `/recordings/${old}/parts/1`);
  });
}

export async function addUsers(site: Site) {
  await site.addUser("admin", "admin");
  await site.addUser("author", "member");
  await site.addUser("other", "member");
  await site.addUser("guest", "guest");
}
