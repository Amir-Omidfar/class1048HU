import { expect, newPost, person, signIn, test } from "./fixtures";

test("add a comment and delete it", async ({ page }) => {
  const { id } = await newPost(await person("member"));
  await signIn(page, await person("member"));
  await page.goto(`/posts/${id}`);
  await page.getByRole("textbox").fill("Well written");
  await page.getByRole("button", { name: "Post Comment" }).click();
  await expect(page.getByRole("heading", { name: "Comments (1)" })).toBeVisible();
  await expect(page.getByText("Well written")).toBeVisible();
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Delete" }).click();
  await expect(page.getByRole("heading", { name: "Comments (0)" })).toBeVisible();
});

test("other people's comments show their name and cannot be deleted", async ({ page }) => {
  const author = await person("member");
  const { id } = await newPost(author);
  await author.api("POST", "/comments", { postId: id, text: "My own words" });
  await signIn(page, await person("member"));
  await page.goto(`/posts/${id}`);
  await expect(page.getByText("My own words")).toBeVisible();
  await expect(page.getByText(author.name)).toHaveCount(2); // the post and the comment
  await expect(page.getByRole("button", { name: "Delete" })).toHaveCount(0);
});
