import { expect, newPost, person, signIn, test, unique } from "./fixtures";

test("an editor adds a private section with a folder, renames and deletes them", async ({ page }) => {
  const name = unique("Lessons");
  await signIn(page, await person("editor"));
  await page.goto("/manage");
  await expect(page.getByRole("heading", { name: "Members" })).toHaveCount(0); // admins only
  const form = page.locator("form").last();
  await form.getByLabel("English name").fill(name);
  await form.getByLabel("Class members only").check();
  await form.getByRole("button", { name: "Save" }).click();

  const main = page.locator("main");
  const row = (text: string) => main.locator(".MuiStack-root").filter({ hasText: text }).filter({ has: page.getByRole("button", { name: "Delete" }) }).first();
  await expect(row(name).getByText("Class members only")).toBeVisible();
  await row(name).getByRole("button", { name: "Add folder" }).click();
  await main.locator("form").first().getByLabel("English name").fill(`Folder of ${name}`);
  await main.locator("form").first().getByRole("button", { name: "Save" }).click();
  await expect(row(`Folder of ${name}`)).toBeVisible();

  const messages: string[] = [];
  page.on("dialog", (d) => {
    messages.push(d.message());
    d.accept();
  });
  await row(name).getByRole("button", { name: "Delete" }).click();
  await expect.poll(() => messages).toContain("Move or delete its posts and folders first");

  await row(`Folder of ${name}`).getByRole("button", { name: "Rename" }).click();
  await main.locator("form").first().getByLabel("English name").fill(`Renamed ${name}`);
  await main.locator("form").first().getByRole("button", { name: "Save" }).click();
  await expect(row(`Renamed ${name}`)).toBeVisible();
  await row(`Renamed ${name}`).getByRole("button", { name: "Delete" }).click();
  await expect(main.getByText(`Renamed ${name}`)).toHaveCount(0);
  await row(name).getByRole("button", { name: "Delete" }).click();
  await expect(main.getByText(name)).toHaveCount(0);
});

test("members cannot open the Manage page", async ({ page }) => {
  await signIn(page, await person("member"));
  await page.goto("/manage");
  await expect(page.getByText("You do not have access to this page")).toBeVisible();
  await expect(page.getByRole("link", { name: "Manage" })).toHaveCount(0);
});

test("a section page lists the posts in its folders", async ({ page }) => {
  const editor = await person("editor");
  const section = await editor.api("POST", "/sections", { name_en: unique("Year") });
  const folder = await editor.api("POST", "/sections", { name_en: unique("Term"), parent_id: section.id });
  const { title } = await newPost(editor, { section_id: folder.id });
  await page.goto(`/sections/${section.id}`);
  await expect(page.getByRole("heading", { level: 1, name: section.name_en })).toBeVisible();
  await expect(page.getByRole("link", { name: title })).toBeVisible();
});
