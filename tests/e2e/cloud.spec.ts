import { expect, test, type Browser, type Page } from "@playwright/test";
import { CLOUD_PORT, MOCK_SUPABASE_PORT } from "../../playwright.config";

/**
 * Accounts, sync and share links, against a local Supabase stand-in
 * (tests/e2e/mock-supabase.mjs) and an app server with cloud settings.
 */
const APP = `http://localhost:${CLOUD_PORT}`;
const MOCK = `http://localhost:${MOCK_SUPABASE_PORT}`;

test.beforeEach(async ({ request }) => {
  await request.post(`${MOCK}/__reset`);
});

async function device(browser: Browser, ui: "he" | "en" = "en") {
  const context = await browser.newContext();
  await context.addCookies([{ name: "ui-locale", value: ui, url: APP }]);
  const page = await context.newPage();
  return { context, page };
}

async function signUp(page: Page, email: string, mode: "signUp" | "signIn" = "signUp") {
  await page.goto(`${APP}/dashboard`);
  await page.getByTestId("sign-in").click();
  const dialog = page.getByTestId("auth-dialog");
  if (mode === "signUp") await dialog.getByRole("tab", { name: "Create account" }).click();
  await page.getByTestId("auth-email").fill(email);
  await page.getByTestId("auth-password").fill("correct-horse-battery");
  await page.getByTestId("auth-submit").click();
  await expect(page.getByTestId("account-menu")).toBeVisible();
}

async function syncNow(page: Page) {
  await page.getByTestId("account-menu").click();
  await page.getByTestId("sync-now").click();
  await expect(page.getByTestId("account-menu")).toHaveAttribute("data-sync-status", "idle");
}

async function createSample(page: Page, lang: "he" | "en") {
  await page.goto(`${APP}/dashboard?new=1`);
  await page.getByTestId(`create-lang-${lang}`).click();
  await page.getByTestId("create-next").click();
  await page.getByTestId("create-next").click();
  await page.getByTestId("create-start-sample").click();
  await expect(page.getByTestId("doc-card")).toHaveCount(1);
}

test("sign up, sync between two devices: create, edit, delete, job tracker", async ({ browser, request }) => {
  const a = await device(browser);
  const b = await device(browser);
  // Device A had a CV before signing up: it is uploaded.
  await createSample(a.page, "he");
  await signUp(a.page, "dana@example.com");
  await expect.poll(async () => (await (await request.get(`${MOCK}/__dump`)).json()).documents.length).toBe(1);

  // Device B signs in and gets it.
  await signUp(b.page, "dana@example.com", "signIn");
  await expect(b.page.getByTestId("doc-card")).toHaveCount(1);
  await expect(b.page.getByTestId("doc-card")).toContainText("קורות חיים – דוגמה");

  // Edit on B (rename) → A
  await b.page.getByTestId("doc-menu").click();
  await b.page.getByRole("menuitem", { name: "Rename" }).click();
  await b.page.getByTestId("rename-input").fill("Synced CV");
  await b.page.keyboard.press("Enter");
  await syncNow(b.page);
  await syncNow(a.page);
  await expect(a.page.getByTestId("doc-card")).toContainText("Synced CV");

  // Job tracker on A → B
  await a.page.getByTestId("tab-tracker").click();
  await a.page.getByTestId("new-application").click();
  await a.page.getByTestId("app-company-input").fill("Acme Robotics");
  await a.page.getByTestId("app-save").click();
  await syncNow(a.page);
  await syncNow(b.page);
  await b.page.getByTestId("tab-tracker").click();
  await expect(b.page.getByTestId("column-saved")).toContainText("Acme Robotics");

  // Delete on A → gone on B
  await a.page.getByTestId("tab-cvs").click();
  await a.page.getByTestId("doc-menu").click();
  await a.page.getByRole("menuitem", { name: "Delete" }).click();
  await a.page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await expect(a.page.getByTestId("doc-card")).toHaveCount(0);
  await syncNow(a.page);
  await syncNow(b.page);
  await b.page.getByTestId("tab-cvs").click();
  await expect(b.page.getByTestId("doc-card")).toHaveCount(0);

  // Another user sees nothing of Dana's.
  const c = await device(browser);
  await signUp(c.page, "noam@example.com");
  await c.page.getByTestId("tab-tracker").click();
  await expect(c.page.getByTestId("app-card")).toHaveCount(0);
  await expect.poll(async () => (await (await request.get(`${MOCK}/__dump`)).json()).applications.length).toBe(1);

  // Sign out and remove from this browser: local copy gone, account keeps it.
  await b.page.getByTestId("account-menu").click();
  await b.page.getByRole("menuitem", { name: "Sign out and remove from this browser" }).click();
  await expect(b.page.getByTestId("sign-in")).toBeVisible();
  await b.page.getByTestId("tab-tracker").click();
  await expect(b.page.getByTestId("app-card")).toHaveCount(0);
  await signUp(b.page, "dana@example.com", "signIn");
  await b.page.getByTestId("tab-tracker").click();
  await expect(b.page.getByTestId("column-saved")).toContainText("Acme Robotics");
});

test("wrong password is explained", async ({ browser }) => {
  const a = await device(browser);
  await signUp(a.page, "dana@example.com");
  await a.page.getByTestId("account-menu").click();
  await a.page.getByTestId("sign-out").click();
  await a.page.getByTestId("sign-in").click();
  await a.page.getByTestId("auth-email").fill("dana@example.com");
  await a.page.getByTestId("auth-password").fill("wrong-password");
  await a.page.getByTestId("auth-submit").click();
  await expect(a.page.getByRole("alert")).toHaveText("Wrong email or password.");
});

test("share link: anyone with it sees the CV; it follows edits; stop sharing ends it", async ({ browser }) => {
  const a = await device(browser);
  await signUp(a.page, "dana@example.com");
  await createSample(a.page, "he");
  await a.page.getByTestId("doc-menu").click();
  await a.page.getByTestId("share-link").click();
  await a.page.getByTestId("share-create").click();
  const url = await a.page.getByTestId("share-url").inputValue();
  expect(url).toMatch(new RegExp(`^${APP}/share/[A-Za-z0-9_-]{22}$`));
  await a.page.keyboard.press("Escape");

  // A visitor (not signed in, other browser) opens it.
  const visitor = await device(browser);
  await visitor.page.goto(url);
  const view = visitor.page.getByTestId("share-view");
  await expect(view.locator(".cv-pages .cv-page").first()).toHaveAttribute("dir", "rtl");
  await expect(view.locator(".cv-pages .cv-name")).toHaveText("נועם כהן");
  await expect(view).toContainText("elad@example.com");
  expect(await visitor.page.locator('meta[name="robots"]').getAttribute("content")).toContain("noindex");

  // The owner edits the CV: the link shows it after the next sync.
  await a.page.getByTestId("doc-title").first().click();
  await a.page.getByTestId("field-name").fill("נועה כהן");
  await expect(a.page.getByTestId("save-status")).toHaveAttribute("data-status", "saved");
  await syncNow(a.page);
  await visitor.page.reload();
  await expect(view.locator(".cv-pages .cv-name")).toHaveText("נועה כהן");

  // Stop sharing
  await a.page.goto(`${APP}/dashboard`);
  await a.page.getByTestId("doc-menu").click();
  await a.page.getByTestId("share-link").click();
  await a.page.getByTestId("share-stop").click();
  await expect(a.page.getByTestId("share-create")).toBeVisible();
  await visitor.page.reload();
  await expect(visitor.page.getByTestId("share-missing")).toBeVisible();
});

test("without cloud settings there is no sign-in and no share link", async ({ page }) => {
  await page.goto("/dashboard?new=1");
  await page.getByTestId("create-lang-en").click();
  await page.getByTestId("create-next").click();
  await page.getByTestId("create-next").click();
  await page.getByTestId("create-start-sample").click();
  await expect(page.getByTestId("doc-card")).toHaveCount(1);
  await expect(page.getByTestId("sign-in")).toHaveCount(0);
  await page.getByTestId("doc-menu").click();
  await expect(page.getByTestId("share-link")).toHaveCount(0);
});
