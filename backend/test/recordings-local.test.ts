import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { after, before, test } from "node:test";
import { POST, Site, startSite } from "./helpers";
import { addUsers, recordingTests } from "./recordings.shared";

let site: Site;
before(async () => {
  site = await startSite("recordings_local");
  await addUsers(site);
});
after(() => site?.stop());

const count = (dir: string) => {
  const full = path.join(site.uploads, dir);
  return fs.existsSync(full) ? fs.readdirSync(full).length : 0;
};
recordingTests(() => site, () => count("files") + count("parts"));

test("file addresses cannot be changed, and allow seeking", async () => {
  const post = await site.call(200, "author", "POST", "/posts", POST);
  const { id } = await site.call(200, "author", "POST", "/recordings", { post_id: post.id, file_name: "a.mp4", size: 10 });
  const put = (await site.call(200, "author", "POST", `/recordings/${id}/parts/1`)).url;
  assert.equal((await fetch(put.replace("/1?", "/2?"), { method: "PUT", body: "x" })).status, 403);
  await fetch(put, { method: "PUT", body: "0123456789" });
  await site.call(200, "author", "POST", `/recordings/${id}/complete`);

  const { url } = (await site.call(200, null, "GET", `/posts/${post.id}`)).recordings[0];
  const part = await fetch(url, { headers: { range: "bytes=2-4" } });
  assert.equal(part.status, 206);
  assert.equal(await part.text(), "234");
  for (const changed of [url.split("?")[0], url.replace("video%2Fmp4", "text%2Fhtml"), url.replace(/expires=\d/, "expires=9")]) {
    assert.notEqual(changed, url);
    assert.equal((await fetch(changed)).status, 403);
  }
});
