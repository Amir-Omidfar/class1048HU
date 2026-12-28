import { randomUUID } from "node:crypto";
import { expect, Page, test as base } from "@playwright/test";

const API = "http://localhost:55103";
type Role = "guest" | "member" | "editor" | "admin";

export interface Person {
  user: string;
  id: number;
  token: string;
  name: string;
  /** Sends a request to the backend as this person, to prepare a test. */
  api: (method: string, route: string, body?: object) => Promise<any>;
}

/** A name nothing else in this run uses. All tests share one site. */
export const unique = (text: string) => `${text} ${randomUUID().slice(0, 8)}`;

export async function person(role: Role): Promise<Person> {
  const user = `user_${randomUUID().slice(0, 8)}`;
  const res = await fetch(`http://localhost:55104/?user=${user}&role=${role}&name=${user.slice(5)}`);
  if (!res.ok) throw new Error(await res.text());
  const signedIn = await res.json();
  return {
    ...signedIn,
    name: `${user.slice(5)} Test`,
    async api(method, route, body) {
      const answer = await fetch(API + route, {
        method,
        headers: { "content-type": "application/json", authorization: `Bearer ${signedIn.token}` },
        body: body && JSON.stringify(body),
      });
      if (!answer.ok) throw new Error(`${method} ${route}: ${answer.status} ${await answer.text()}`);
      return answer.json();
    },
  };
}

export const newPost = (who: Person, post: object = {}) =>
  who.api("POST", "/posts", { title: unique("Post"), content_html: "<p>words</p>", tags: [], language: "en", section_id: 1, ...post });

/** Signs in, signs out (null) or changes person, also on a page that is already open. */
export async function signIn(page: Page, who: Person | null) {
  const value = who && JSON.stringify({ user: who.user, token: who.token });
  const apply = (v: string | null) => {
    if (v) localStorage.setItem("e2e-user", v);
    else localStorage.removeItem("e2e-user");
    window.dispatchEvent(new Event("e2e-user"));
  };
  if (page.url() === "about:blank") await page.goto("/sign-in");
  await page.evaluate(apply, value);
}

export const setLanguage = async (page: Page, language: "en" | "fa") => {
  if (page.url() === "about:blank") await page.goto("/sign-in");
  await page.evaluate((l) => localStorage.setItem("lang", l), language);
};

export const editor = (page: Page) => page.locator(".tiptap");
export const card = (page: Page, title: string) => page.locator("article").filter({ has: page.getByRole("link", { name: title, exact: true }) });

/** Fails a test when a page throws an error, even if everything the test looked at was fine. */
export const test = base.extend<{ noPageErrors: void }>({
  noPageErrors: [
    async ({ page }, use) => {
      const errors: string[] = [];
      page.on("pageerror", (err) => errors.push(err.message));
      await use();
      expect(errors).toEqual([]);
    },
    { auto: true },
  ],
});
export { expect };
