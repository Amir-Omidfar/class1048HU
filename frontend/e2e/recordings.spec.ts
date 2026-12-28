import { Page, Route } from "@playwright/test";
import { card, editor, expect, newPost, person, Person, signIn, test, unique } from "./fixtures";

/** A real, silent WAV file, so no large files are kept in the repository. */
function wav(name: string, seconds: number) {
  const rate = 8000;
  const data = seconds * rate * 2;
  const header = Buffer.alloc(44);
  header.write("RIFF", 0);
  header.writeUInt32LE(36 + data, 4);
  header.write("WAVEfmt ", 8);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20); // uncompressed
  header.writeUInt16LE(1, 22); // mono
  header.writeUInt32LE(rate, 24);
  header.writeUInt32LE(rate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write("data", 36);
  header.writeUInt32LE(data, 40);
  return { name, mimeType: "audio/wav", buffer: Buffer.concat([header, Buffer.alloc(data)]) };
}

/** Handles the uploads of file parts; everything else goes through as usual. */
const onParts = (page: Page, handle: (route: Route) => unknown) =>
  page.route("**/files/**", (route) => (route.request().method() === "PUT" ? handle(route) : route.fallback()));

async function writePost(page: Page, who: Person) {
  const title = unique("Session");
  await signIn(page, who);
  await page.goto("/create-post");
  await page.getByLabel("Post Title").fill(title);
  await editor(page).click();
  await page.keyboard.type("notes");
  return title;
}
const choose = (page: Page, ...files: ReturnType<typeof wav>[]) => page.locator("input[type=file]").setInputFiles(files);
const save = (page: Page) => page.getByRole("button", { name: "Create Post" }).click();

async function uploadByApi(who: Person, postId: number, name: string) {
  const { buffer } = wav(name, 30);
  const { id } = await who.api("POST", "/recordings", { post_id: postId, file_name: name, size: buffer.length });
  const { url } = await who.api("POST", `/recordings/${id}/parts/1`);
  await fetch(url, { method: "PUT", body: new Uint8Array(buffer) });
  await who.api("POST", `/recordings/${id}/complete`);
}

test("upload recordings with a post and play them", async ({ page }) => {
  const title = await writePost(page, await person("member"));
  await choose(page, wav("long lesson.wav", 1100), wav("short.wav", 5)); // the first is sent in two parts
  await save(page);
  await expect(page).toHaveURL(/\/posts\/\d+$/, { timeout: 30_000 });
  await expect(page.locator("audio")).toHaveCount(2);
  const audio = page.locator("audio").first();
  await expect.poll(() => audio.evaluate((a: HTMLAudioElement) => Math.round(a.duration))).toBe(1100);
  await audio.evaluate((a: HTMLAudioElement) => {
    a.muted = true;
    a.currentTime = 900;
    return a.play();
  });
  await expect.poll(() => audio.evaluate((a: HTMLAudioElement) => a.currentTime)).toBeGreaterThan(900.3);
  await page.goto("/");
  await expect(card(page, title).getByText("Recording", { exact: true })).toBeVisible();
});

test("a post with a recording can be deleted after it was opened", async ({ page }) => {
  const who = await person("member");
  const post = await newPost(who);
  await uploadByApi(who, post.id, "class.wav");
  await signIn(page, who);
  await page.goto("/");
  await page.getByRole("link", { name: post.title }).click();
  await expect(page.locator("audio")).toBeVisible();
  await page.goBack();
  page.once("dialog", (d) => d.accept());
  await card(page, post.title).getByRole("button", { name: "Delete" }).click();
  await expect(card(page, post.title)).toHaveCount(0);
});

test("the error from Safari's own video controls is ignored, other errors are not", async ({ page }) => {
  const who = await person("member");
  const post = await newPost(who);
  await uploadByApi(who, post.id, "class.wav");
  await page.goto(`/posts/${post.id}`);
  await expect(page.locator("audio")).toBeVisible();
  const reported = await page.evaluate(() => {
    const seen: string[] = [];
    window.addEventListener("error", (e) => seen.push(e.message));
    for (const message of ["ReferenceError: Can't find variable: EmptyRanges", "ReferenceError: Can't find variable: other"])
      window.dispatchEvent(new ErrorEvent("error", { message, cancelable: true }));
    return seen;
  });
  expect(reported).toEqual(["ReferenceError: Can't find variable: other"]);
});

test("a comment does not interrupt a recording that is playing", async ({ page }) => {
  const who = await person("member");
  const post = await newPost(who);
  await uploadByApi(who, post.id, "class.wav");
  await signIn(page, who);
  await page.goto(`/posts/${post.id}`);
  const audio = page.locator("audio");
  await audio.evaluate((a: HTMLAudioElement) => {
    a.muted = true;
    a.dataset.same = "yes";
    return a.play();
  });
  await page.getByRole("textbox").fill("while listening");
  await page.getByRole("button", { name: "Post Comment" }).click();
  await expect(page.getByRole("heading", { name: "Comments (1)" })).toBeVisible();
  await expect(audio).toHaveAttribute("data-same", "yes");
  expect(await audio.evaluate((a: HTMLAudioElement) => a.paused)).toBe(false);
});

test("an upload recovers from one lost connection", async ({ page }) => {
  let sent = 0;
  await onParts(page, (route) => (sent++ === 0 ? route.abort() : route.fallback()));
  await writePost(page, await person("member"));
  await choose(page, wav("a.wav", 5));
  await save(page);
  await expect(page.locator("audio")).toBeVisible();
  expect(sent).toBe(2);
});

test("after a failed upload, saving again does not make a second post", async ({ page }) => {
  let online = false;
  await onParts(page, (route) => (online ? route.fallback() : route.abort()));
  const title = await writePost(page, await person("member"));
  await choose(page, wav("a.wav", 5));
  await save(page);
  await expect(page.getByText(/Your post is saved/)).toBeVisible({ timeout: 25_000 }); // it retries for 15 seconds first
  online = true;
  await page.getByRole("button", { name: "Update Post" }).click();
  await expect(page.locator("audio")).toBeVisible();
  await page.goto("/");
  await expect(card(page, title)).toHaveCount(1);
});

test("an upload can be cancelled, which keeps the post", async ({ page }) => {
  await onParts(page, () => {}); // never finishes
  await writePost(page, await person("member"));
  await choose(page, wav("a.wav", 5));
  await save(page);
  await expect(page.getByText(/keep this page open/)).toBeVisible();
  await page.getByRole("button", { name: "Cancel upload" }).click();
  await page.getByRole("button", { name: "Go to post" }).click();
  await expect(page.locator("article").getByText("notes")).toBeVisible();
  await expect(page.locator("audio")).toHaveCount(0);
});

test("other files are skipped, and a recording can be deleted while editing", async ({ page }) => {
  const who = await person("member");
  const post = await newPost(who);
  await uploadByApi(who, post.id, "old.wav");
  await signIn(page, who);
  await page.goto(`/edit-post/${post.id}`);
  const messages: string[] = [];
  page.on("dialog", (d) => {
    messages.push(d.message());
    d.accept();
  });
  await expect(page.getByText("old.wav")).toBeVisible();
  await choose(page, { ...wav("page.html", 1), mimeType: "text/html" }, wav("new.wav", 1));
  await expect(page.getByText("new.wav")).toBeVisible();
  await expect(page.getByText("page.html")).toHaveCount(0);
  expect(messages[0]).toContain("Some files were skipped");
  await page.getByRole("button", { name: "Delete" }).first().click();
  await expect(page.getByText("old.wav")).toHaveCount(0);
  await page.goto(`/posts/${post.id}`);
  await expect(page.locator("article")).toBeVisible();
  await expect(page.locator("audio")).toHaveCount(0);
});
