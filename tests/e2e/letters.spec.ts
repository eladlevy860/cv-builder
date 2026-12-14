import fs from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import { pdfLogicalLines } from "./pdf-text";

const OUT = path.resolve("test-output/e2e-exports");

async function setup(page: Page, ui: "he" | "en" = "en") {
  await page.context().addCookies([{ name: "ui-locale", value: ui, url: "http://localhost:3100" }]);
}

async function createSampleCv(page: Page, language: "he" | "en", template = "classic") {
  await page.goto("/dashboard?new=1");
  await page.getByTestId(`create-lang-${language}`).click();
  await page.getByTestId("create-next").click();
  await page.getByTestId(`create-template-${template}`).click();
  await page.getByTestId("create-next").click();
  await page.getByTestId("create-start-sample").click();
  await expect(page.getByTestId("doc-card")).toHaveCount(1);
}

const pages = (page: Page) => page.getByTestId("preview").locator(".cv-pages");

async function download(page: Page, testId: string, file: string) {
  await page.getByTestId("download-menu").click();
  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByTestId(testId).click()]);
  fs.mkdirSync(OUT, { recursive: true });
  const target = path.join(OUT, file);
  await dl.saveAs(target);
  return { name: dl.suggestedFilename(), data: new Uint8Array(fs.readFileSync(target)) };
}

test.describe("cover letters", () => {
  test("a letter written from a CV uses its design and header, exports to PDF/Word, and follows CV edits", async ({ page }) => {
    await setup(page, "en");
    await createSampleCv(page, "he", "modern-sidebar");
    await page.getByTestId("doc-menu").click();
    await page.getByTestId("write-letter").click();
    await expect(page.getByTestId("letter-editor")).toBeVisible();
    await expect(page.getByTestId("letter-linked-cv").locator("option:checked")).toContainText("קורות חיים – דוגמה");

    const first = pages(page).locator(".cv-page").first();
    await expect(first).toHaveClass(/tpl-modern-sidebar/);
    await expect(first).toHaveClass(/cv-letter/);
    await expect(first).toHaveAttribute("dir", "rtl");
    await expect(first.locator(".cv-name")).toHaveText("נועם כהן");
    await expect(first.locator(".cv-contacts")).toContainText("elad@example.com");

    await page.getByTestId("letter-recipient").fill("מחלקת גיוס");
    await page.getByTestId("letter-company").fill("מכניקה מתקדמת בע״מ");
    await page.getByTestId("letter-subject").fill("מועמדות למשרת מהנדס/ת תכן (משרה 4821)");
    await page.getByTestId("letter-date").fill("2026-12-14");
    await page.getByTestId("letter-body").click();
    await page.keyboard.insertText("מתמחה בתעשייה הביטחונית (05/2025 – היום), מתכנן ב-SolidWorks 2024 לפי GD&T.");
    await expect(first.locator(".cv-letter-subject")).toContainText("הנדון:");
    await expect(first).toContainText("14 בדצמבר 2026");
    await expect(page.getByTestId("letter-words")).toContainText("10 words");

    const pdf = await download(page, "download-pdf", "letter-he.pdf");
    expect(pdf.name).toBe("מכתב מקדים.pdf");
    const text = (await pdfLogicalLines(pdf.data, true)).join("\n");
    for (const s of ["נועם כהן", "הנדון: מועמדות למשרת מהנדס/ת תכן (משרה 4821)", "(05/2025 – היום)", "SolidWorks 2024", "GD&T", "elad@example.com", "בברכה,"]) {
      expect(text, `missing "${s}"`).toContain(s);
    }
    const docx = await download(page, "download-docx", "letter-he.docx");
    expect(docx.name).toBe("מכתב מקדים.docx");
    expect(Buffer.from(docx.data.slice(0, 2)).toString()).toBe("PK");

    // Persisted, and listed on the dashboard with its CV.
    await expect(page.getByTestId("save-status")).toHaveAttribute("data-status", "saved");
    const letterUrl = page.url();
    await page.goto("/dashboard?tab=letters");
    await expect(page.getByTestId("letter-grid").getByTestId("doc-card")).toHaveCount(1);
    await expect(page.getByTestId("letter-grid")).toContainText("For קורות חיים – דוגמה");

    // Edit the CV: the letter follows.
    await page.getByTestId("tab-cvs").click();
    await page.getByTestId("doc-title").first().click();
    await page.getByTestId("field-name").fill("נועה כהן");
    await expect(page.getByTestId("save-status")).toHaveAttribute("data-status", "saved");
    await page.goto(letterUrl);
    await expect(pages(page).locator(".cv-name").first()).toHaveText("נועה כהן");
    await expect(page.getByTestId("letter-body")).toContainText("SolidWorks 2024");
  });

  test("an unlinked letter: own template and header, undo, version history", async ({ page }) => {
    await setup(page, "en");
    await page.goto("/dashboard?tab=letters");
    await page.getByTestId("new-letter-empty").click();
    await page.getByTestId("new-letter-lang").selectOption("en");
    await page.getByTestId("new-letter-create").click();
    await expect(page.getByTestId("letter-editor")).toBeVisible();
    await expect(page.getByTestId("letter-linked-cv")).toHaveValue("");

    await page.getByTestId("letter-template").selectOption("bold");
    const first = pages(page).locator(".cv-page").first();
    await expect(first).toHaveClass(/tpl-bold/);
    // Bold's side column has nothing to show in a letter: the text uses the full width.
    await expect(first).toHaveClass(/cv-no-side/);
    await page.getByTestId("letter-name").fill("Dana Levi");
    await expect(first.locator(".cv-name")).toHaveText("Dana Levi");
    await expect(first.locator(".cv-letter-opening")).toHaveText("Dear Hiring Manager,");
    await page.getByTestId("letter-opening").fill("Dear Ms. Cohen,");
    await expect(first.locator(".cv-letter-opening")).toHaveText("Dear Ms. Cohen,");
    await page.keyboard.press("Control+z");
    await expect(first.locator(".cv-letter-opening")).toHaveText("Dear Hiring Manager,");
    await page.keyboard.press("Control+s");
    await expect(page.getByText("Version saved")).toBeVisible();
    await page.getByTestId("history-btn").click();
    await expect(page.getByRole("dialog").getByRole("listitem")).not.toHaveCount(0);
  });
});

test.describe("job tracker", () => {
  test("add, edit, move by keyboard and by menu, delete with undo, and persist", async ({ page }) => {
    await setup(page, "en");
    await createSampleCv(page, "en");
    await page.getByTestId("tab-tracker").click();
    const col = (s: string) => page.getByTestId(`column-${s}`);

    for (const [company, role] of [["Acme Robotics", "Design Engineer"], ["Beta Motors", "Mechanical Engineer"]]) {
      await page.getByTestId("new-application").click();
      await page.getByTestId("app-company-input").fill(company);
      await page.getByTestId("app-role-input").fill(role);
      await page.getByTestId("app-link-input").fill("https://jobs.example.com/4821");
      await page.getByTestId("app-cv-input").selectOption({ label: "Resume – sample" });
      await page.getByTestId("app-save").click();
      await expect(page.getByRole("dialog")).toHaveCount(0);
    }
    await expect(col("saved").getByTestId("app-card")).toHaveCount(2);
    await expect(col("saved").getByTestId("app-card").first()).toContainText("Resume – sample");

    // Keyboard drag: Space, arrow towards the next column, Space.
    const handle = col("saved").getByTestId("app-card").first().locator("button").first();
    await handle.focus();
    await page.keyboard.press("Space");
    await page.waitForTimeout(150);
    await page.keyboard.press("ArrowRight");
    await page.waitForTimeout(250);
    await page.keyboard.press("Space");
    await expect(col("applied").getByTestId("app-card")).toHaveCount(1);
    await expect(col("applied")).toContainText("Acme Robotics");

    // Menu move
    await col("saved").getByTestId("app-menu").click();
    await page.getByTestId("move-to-interview").click();
    await expect(col("interview")).toContainText("Beta Motors");

    // Edit: stage change in the dialog, notes kept
    await col("applied").getByTestId("app-card").locator("button").first().click();
    await page.getByTestId("app-notes-input").fill("Interview with the team lead on Sunday");
    await page.getByTestId("app-stage-input").selectOption("offer");
    await page.getByTestId("app-save").click();
    await expect(col("offer")).toContainText("Acme Robotics");

    await page.reload();
    await page.getByTestId("tab-tracker").click();
    await expect(col("offer").getByTestId("app-card")).toHaveCount(1);
    await expect(col("interview").getByTestId("app-card")).toHaveCount(1);
    await col("offer").getByTestId("app-card").locator("button").first().click();
    await expect(page.getByTestId("app-notes-input")).toHaveValue("Interview with the team lead on Sunday");
    await page.keyboard.press("Escape");

    // Delete, then undo from the toast
    await col("interview").getByTestId("app-menu").click();
    await page.getByTestId("app-delete").click();
    await expect(col("interview").getByTestId("app-card")).toHaveCount(0);
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(col("interview").getByTestId("app-card")).toHaveCount(1);
  });

  test("Hebrew: columns run right to left", async ({ page }) => {
    await setup(page, "he");
    await page.goto("/dashboard?tab=tracker");
    const saved = await page.getByTestId("column-saved").boundingBox();
    const rejected = await page.getByTestId("column-rejected").boundingBox();
    expect(saved!.x).toBeGreaterThan(rejected!.x);
  });
});
