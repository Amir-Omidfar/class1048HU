import { card, expect, newPost, person, setLanguage, signIn, test, unique } from "./fixtures";

test("like a post in the list, take it back on its page", async ({ page }) => {
  const post = await newPost(await person("member"));
  await signIn(page, await person("member"));
  await page.goto("/");
  const like = card(page, post.title).getByRole("button", { name: /^Like/ });
  await expect(like).toHaveText("0");
  await like.click();
  await expect(like).toHaveText("1");
  await expect(like).toHaveAttribute("aria-pressed", "true");

  await page.goto(`/posts/${post.id}`);
  const same = page.getByRole("button", { name: /^Like/ });
  await expect(same).toHaveText("1");
  await expect(same).toHaveAttribute("aria-pressed", "true");
  await same.click();
  await expect(same).toHaveText("0");
  await page.reload();
  await expect(same).toHaveText("0");
});

test("a like that cannot be saved is taken back", async ({ page }) => {
  const post = await newPost(await person("member"));
  await signIn(page, await person("member"));
  await page.route("**/like", (route) => route.abort());
  await page.goto(`/posts/${post.id}`);
  const like = page.getByRole("button", { name: /^Like/ });
  await like.click();
  await expect(page.getByText("Could not save your like")).toBeVisible();
  await expect(like).toHaveText("0");
});

test("visitors are asked to log in to like, guests have to wait", async ({ page }) => {
  const author = await person("member");
  const post = await newPost(author);
  await author.api("PUT", `/posts/${post.id}/like`);
  await page.goto(`/posts/${post.id}`);
  const link = page.getByRole("link", { name: "Log in to like (1)" });
  await expect(link).toHaveAttribute("href", "/sign-in");
  await signIn(page, await person("guest"));
  const like = page.getByRole("button", { name: "Like (1)" });
  await expect(like).toBeDisabled();
});

test("the comment count on a card leads to the comments", async ({ page }) => {
  const author = await person("member");
  const post = await newPost(author, { content_html: "<p>long</p>".repeat(80) });
  await author.api("POST", "/comments", { postId: post.id, text: "First!" });
  await page.goto("/");
  await card(page, post.title).getByRole("link", { name: "Comments (1)" }).click();
  await expect(page.getByRole("heading", { name: "Comments (1)" })).toBeInViewport();
});

test("share copies the link, and says when only members can open it", async ({ page }) => {
  const admin = await person("admin");
  const section = await admin.api("POST", "/sections", { name_en: unique("Private"), members_only: true });
  const open = await newPost(admin);
  const hidden = await newPost(admin, { section_id: section.id });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "maxTouchPoints", { get: () => 0 });
    Object.defineProperty(navigator, "clipboard", { value: { writeText: async (text: string) => void ((window as any).copied = text) } });
  });
  await signIn(page, admin);
  for (const [post, message] of [[open, "Link copied."], [hidden, "Link copied. Only approved class members can open this post."]] as const) {
    await page.goto(`/posts/${post.id}`);
    await page.getByRole("button", { name: "Share" }).click();
    await expect(page.getByText(message, { exact: true })).toBeVisible();
    expect(await page.evaluate(() => (window as any).copied)).toBe(`http://localhost:3100/posts/${post.id}`);
  }
});

test("on a phone, share opens the phone's own menu", async ({ page }) => {
  const post = await newPost(await person("member"));
  await page.addInitScript(() => {
    Object.defineProperty(navigator, "maxTouchPoints", { get: () => 5 });
    Object.defineProperty(navigator, "share", {
      value: async (data: object) => {
        (window as any).shared = data;
        throw new DOMException("closed", "AbortError"); // closing the menu is not an error
      },
    });
  });
  await setLanguage(page, "fa");
  await page.goto(`/posts/${post.id}`);
  await page.getByRole("button", { name: "اشتراک‌گذاری" }).click();
  await expect.poll(() => page.evaluate(() => (window as any).shared)).toEqual({ title: post.title, url: `http://localhost:3100/posts/${post.id}` });
  await expect(page.getByText("پیوند کپی شد.")).toHaveCount(0);
});
