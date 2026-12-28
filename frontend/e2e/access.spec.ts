import { expect, newPost, person, signIn, test, unique } from "./fixtures";

const WAITING = /waiting for approval/;

async function privatePost() {
  const name = unique("Classes");
  const section = await (await person("editor")).api("POST", "/sections", { name_en: name, members_only: true });
  const author = await person("member");
  return { name, author, post: await newPost(author, { section_id: section.id, content_html: "<p>private words</p>" }) };
}

test("private sections stay hidden from visitors and guests", async ({ page }) => {
  const { name, author, post } = await privatePost();
  const open = await newPost(author);
  for (const who of [null, await person("guest")]) {
    await signIn(page, who);
    await page.goto("/");
    await expect(page.getByRole("link", { name: open.title })).toBeVisible();
    await expect(page.getByText(name)).toHaveCount(0);
    await expect(page.getByText(post.title)).toHaveCount(0);
    await expect(page.getByText(author.name)).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Create Post" })).toHaveCount(0);
    await page.goto(`/posts/${post.id}`);
    await expect(page.getByText("Post not found")).toBeVisible();
  }
});

test("a guest is told to wait, and can take part once approved", async ({ page }) => {
  const { name, post } = await privatePost();
  const guest = await person("guest");
  await signIn(page, guest);
  await page.goto("/create-post");
  await expect(page.getByText(WAITING)).toBeVisible();
  await expect(page.locator(".tiptap")).toHaveCount(0);

  await signIn(page, await person("admin"));
  await page.goto("/manage");
  const row = page.locator(".MuiStack-root").filter({ hasText: guest.name }).last();
  await row.getByRole("button", { name: "Approve" }).click();
  await expect(row.getByRole("button", { name: "Approve" })).toHaveCount(0);

  await signIn(page, guest);
  await page.goto("/");
  await expect(page.getByRole("link", { name: post.title })).toBeVisible();
  await expect(page.getByRole("link", { name })).not.toHaveCount(0);
  await expect(page.getByRole("link", { name: "Create Post" })).toBeVisible();
  await expect(page.getByText(WAITING)).toHaveCount(0);
});

test("signing out hides a private post that is open", async ({ page }) => {
  const { author, post } = await privatePost();
  await signIn(page, author);
  await page.goto(`/posts/${post.id}`);
  await expect(page.getByText("private words")).toBeVisible();
  await signIn(page, null);
  await expect(page.getByText("Post not found")).toBeVisible();
  await expect(page.getByText("private words")).toHaveCount(0);
});
