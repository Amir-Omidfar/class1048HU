import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { startFakeS3 } from "./fakeS3";
import { Site, startSite } from "./helpers";
import { addUsers, recordingTests } from "./recordings.shared";

let site: Site;
let s3: Awaited<ReturnType<typeof startFakeS3>>;
before(async () => {
  s3 = await startFakeS3();
  site = await startSite("recordings_r2", { env: s3.env });
  await addUsers(site);
});
after(async () => {
  await site?.stop();
  s3?.stop();
});

recordingTests(() => site, () => s3.stored());

test("every request to storage was signed and can be sent by a browser", () => {
  assert.deepEqual(s3.unsigned, []);
  assert.deepEqual(s3.checksums, []);
});
