import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { close } from "../lib/db.js";
import { startApp, visitor, mailTo, email, studio, login, owner, PASSWORD } from "./helpers.mjs";
// Playwright is the main app's.
const { chromium } = createRequire(new URL("../../../package.json", import.meta.url))("@playwright/test");

let app, browser;
before(async () => { [app, browser] = await Promise.all([startApp(3202), chromium.launch()]); });
after(async () => { await browser?.close(); app?.stop(); await close(); await login.end(); await owner.end(); });

test("a person signs in on the page and sees only their students", async () => {
  const v = visitor(app.url); const address = email("web");
  const { json } = await v.call("/api/auth/sign-up/email", { name: "web", email: address, password: PASSWORD });
  await studio("Pagina", json.user.id, { count: 3 });
  await v.call((await mailTo(address)).link.replace(app.url, ""));
  const page = await browser.newPage();
  await page.goto(app.url);
  await page.getByLabel("email").fill(address);
  await page.getByLabel("password").fill(PASSWORD);
  await page.getByRole("button", { name: "Entrar" }).click();
  await page.getByRole("listitem").first().waitFor();
  assert.deepEqual(await page.getByRole("listitem").allTextContents(), ["Pagina Student 0", "Pagina Student 1", "Pagina Student 2"]);
  assert.equal(await page.evaluate(() => document.cookie.includes("session")), false, "scripts can't read the session");
});
