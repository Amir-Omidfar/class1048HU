import { expect, newPost, person, setLanguage, signIn, test } from "./fixtures";

for (const language of ["en", "fa"] as const)
  test(`every page fits a phone, in ${language}`, async ({ page }) => {
    const admin = await person("admin");
    const post = await newPost(admin, { title: "x".repeat(80), tags: ["one", "two"] });
    await page.setViewportSize({ width: 390, height: 800 });
    await signIn(page, admin);
    await setLanguage(page, language);
    for (const path of ["/", "/sections/1", `/posts/${post.id}`, "/create-post", `/edit-post/${post.id}`, "/manage"]) {
      await page.goto(path);
      await expect(page.locator("html")).toHaveAttribute("dir", language === "fa" ? "rtl" : "ltr");
      await page.waitForLoadState("networkidle");
      const tooWide = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(tooWide, path).toBeLessThanOrEqual(0);
    }
  });

test("the chosen language is remembered", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "فارسی" }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "fa");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await page.getByRole("button", { name: "English" }).click();
  await expect(page.locator("html")).toHaveAttribute("dir", "ltr");
});

test("the server and the browser use the same style names", async ({ page }) => {
  const html = await (await page.request.get("/")).text();
  expect(html).toMatch(/class="[^"]*\bmui-/);
  expect(html).not.toMatch(/class="([^"]* )?css-/);
});
