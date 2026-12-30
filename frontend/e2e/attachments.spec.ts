import type { Page } from "@playwright/test";
import { card, editor, expect, person, signIn, test, unique } from "./fixtures";

const SECRET = "GPS 35.7N 51.4E";

/** A real photo of 3000 by 1000 with a hidden note, where phones keep the place it was taken. */
async function photo(page: Page, name: string) {
  const base64 = await page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 3000;
    canvas.height = 1000;
    const c = canvas.getContext("2d")!;
    c.fillStyle = "teal";
    c.fillRect(0, 0, 3000, 1000);
    return canvas.toDataURL("image/jpeg").split(",")[1];
  });
  const jpeg = Buffer.from(base64, "base64");
  const note = Buffer.from(SECRET);
  const size = Buffer.alloc(2);
  size.writeUInt16BE(note.length + 2);
  const buffer = Buffer.concat([jpeg.subarray(0, 2), Buffer.from([0xff, 0xe1]), size, note, jpeg.subarray(2)]);
  expect(buffer.includes(SECRET)).toBe(true);
  return { name, mimeType: "image/jpeg", buffer };
}

async function startPost(page: Page) {
  const title = unique("Files");
  await signIn(page, await person("member"));
  await page.goto("/create-post");
  await page.getByLabel("Post Title").fill(title);
  await editor(page).click();
  await page.keyboard.type("notes");
  return title;
}
const input = (page: Page) => page.locator("input[type=file]");

test("attach a photo and documents, and open them from the post", async ({ page }) => {
  const title = await startPost(page);
  await input(page).setInputFiles([
    await photo(page, "class trip.jpg"),
    { name: "جزوه.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4 test") },
    { name: "slides.pptx", mimeType: "", buffer: Buffer.from("slides") },
  ]);
  await expect(page.getByText("slides.pptx")).toBeVisible();
  await page.getByRole("button", { name: "Create Post" }).click();
  await expect(page).toHaveURL(/\/posts\/\d+$/, { timeout: 30_000 });

  const image = page.getByRole("img", { name: "class trip.jpg" });
  await image.scrollIntoViewIfNeeded();
  await expect.poll(() => image.evaluate((i: HTMLImageElement) => [i.naturalWidth, i.naturalHeight])).toEqual([2560, 853]);
  const sent = await (await page.request.get((await image.getAttribute("src"))!)).body();
  expect(sent.includes(SECRET)).toBe(false); // the place is gone

  const pdf = page.getByRole("link", { name: /جزوه\.pdf/ });
  await expect(pdf).toHaveAttribute("target", "_blank");
  expect(await (await page.request.get((await pdf.getAttribute("href"))!)).text()).toBe("%PDF-1.4 test");
  await expect(page.getByRole("link", { name: /slides\.pptx/ })).toBeVisible();
  await expect(page.locator("audio, video")).toHaveCount(0);

  await page.goto("/");
  await expect(card(page, title).getByText("Attachment", { exact: true })).toBeVisible();
  await expect(card(page, title).getByText("Recording", { exact: true })).toHaveCount(0);
});

test("a post cannot be saved before its photos are ready", async ({ page }) => {
  await page.addInitScript(() => {
    const original = window.createImageBitmap;
    const waiting = new Promise<void>((resolve) => ((window as any).letGo = resolve));
    (window as any).createImageBitmap = async (file: Blob) => (await waiting, original(file));
  });
  await startPost(page);
  const save = page.getByRole("button", { name: "Create Post" });
  await expect(save).toBeEnabled();
  await input(page).setInputFiles(await photo(page, "slow.jpg"));
  await expect(save).toBeDisabled();
  await page.evaluate(() => (window as any).letGo());
  await expect(page.getByText("slow.jpg")).toBeVisible();
  await expect(save).toBeEnabled();
});

test("broken photos and other files are skipped, the rest stays", async ({ page }) => {
  await startPost(page);
  const messages: string[] = [];
  page.on("dialog", (d) => {
    messages.push(d.message());
    d.accept();
  });
  await input(page).setInputFiles([
    { name: "broken.jpg", mimeType: "image/jpeg", buffer: Buffer.from("not a photo") },
    { name: "program.exe", mimeType: "", buffer: Buffer.from("x") },
    { name: "good.docx", mimeType: "", buffer: Buffer.from("x") },
  ]);
  await expect(page.getByText("good.docx")).toBeVisible();
  await expect.poll(() => messages.length).toBe(1);
  await expect(page.getByText(/broken\.jpg|program\.exe/)).toHaveCount(0);
});
