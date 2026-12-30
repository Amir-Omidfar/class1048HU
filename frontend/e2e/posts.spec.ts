import { card, editor, expect, newPost, person, setLanguage, signIn, test, unique } from "./fixtures";

test("write a formatted post, edit it, then delete it", async ({ page }) => {
  const title = unique("Trip");
  await signIn(page, await person("member"));
  await page.goto("/create-post");
  await page.getByLabel("Post Title").fill(title);
  await expect(page.getByRole("button", { name: "Create Post" })).toBeDisabled(); // no text yet
  await editor(page).click();
  await page.getByRole("button", { name: "Heading", exact: true }).click();
  await page.keyboard.type("Day one");
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Bold" }).click();
  await page.keyboard.type("strong words");
  await page.getByLabel("Tags").fill("travel, class");
  await page.getByRole("button", { name: "Create Post" }).click();
  await expect(page).toHaveURL(/\/sections\/\d+$/);

  await page.getByRole("link", { name: title }).click();
  await expect(page).toHaveURL(/\/posts\/\d+$/); // the list has articles too
  const article = page.locator("article");
  await expect(article.locator("h2")).toHaveText("Day one");
  await expect(article.locator("strong")).toHaveText("strong words");
  await expect(article.getByText("travel", { exact: true })).toBeVisible();

  await page.goBack();
  await card(page, title).getByRole("link", { name: "Edit" }).click();
  await expect(editor(page).locator("h2")).toHaveText("Day one");
  await page.getByLabel("Post Title").fill(`${title} 2`);
  await page.getByRole("button", { name: "Update Post" }).click();

  const changed = card(page, `${title} 2`);
  await expect(changed).toBeVisible();
  page.once("dialog", (d) => d.dismiss());
  await changed.getByRole("button", { name: "Delete" }).click();
  await expect(changed).toBeVisible(); // answering "no" keeps it
  page.once("dialog", (d) => d.accept());
  await changed.getByRole("button", { name: "Delete" }).click();
  await expect(changed).toBeHidden();
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(changed).toBeHidden();
});

test("only the author sees Edit and Delete", async ({ page }) => {
  const { title } = await newPost(await person("member"));
  await signIn(page, await person("admin"));
  await page.goto("/");
  await expect(card(page, title)).toBeVisible();
  await expect(card(page, title).getByRole("button", { name: "Delete" })).toHaveCount(0);
  await expect(card(page, title).getByRole("link", { name: "Edit" })).toHaveCount(0);
});

test("cancel asks first, but only when something was written", async ({ page }) => {
  await signIn(page, await person("member"));
  const questions: string[] = [];
  page.on("dialog", (d) => {
    questions.push(d.message());
    d.accept();
  });
  await page.goto("/create-post");
  await expect(editor(page)).toBeVisible();
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page).toHaveURL("/");
  expect(questions).toEqual([]);

  await page.goto("/create-post");
  await editor(page).click();
  await page.keyboard.type("x");
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page).toHaveURL("/");
  expect(questions).toEqual(["Discard your changes?"]);
});

test("search and tags narrow the list", async ({ page }) => {
  const author = await person("member");
  const tag = unique("tag");
  const wanted = await newPost(author, { tags: [tag] });
  const other = await newPost(author);
  await page.goto("/");
  await expect(card(page, other.title)).toBeVisible();
  await page.getByLabel("Search").fill(wanted.title);
  await expect(card(page, other.title)).toBeHidden();
  await expect(card(page, wanted.title)).toBeVisible();
  await page.getByLabel("Search").fill("");
  await expect(card(page, other.title)).toBeVisible();
  await card(page, wanted.title).getByText(tag).click();
  await expect(card(page, other.title)).toBeHidden();
  await expect(card(page, wanted.title)).toBeVisible();
});

for (const language of ["en", "fa"] as const)
  test(`Persian lists have their bullets on the right, with the site in ${language}`, async ({ page }) => {
    const { id } = await newPost(await person("member"), {
      language: "fa",
      content_html: "<ul><li><p>React یک کتابخانه است</p></li></ul><ol><li><p>گام اول</p></li></ol><ul><li><p>English item</p></li></ul>",
    });
    await setLanguage(page, language);
    await page.goto(`/posts/${id}`);
    await expect(page.locator("article ol")).toBeVisible();
    const sides = await page.locator("article :is(ul, ol)").evaluateAll((lists) =>
      lists.map((list) => {
        const style = getComputedStyle(list);
        return [style.direction, parseFloat(style.paddingRight) > parseFloat(style.paddingLeft) ? "right" : "left"].join(" ");
      })
    );
    expect(sides).toEqual(["rtl right", "rtl right", "ltr left"]);
    expect(await page.locator("article ol").evaluate((e) => getComputedStyle(e).listStyleType)).toBe("persian");
  });
