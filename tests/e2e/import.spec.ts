import fs from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";

const OUT = path.resolve("test-output/e2e-import");

async function sampleExport(page: Page, lang: "he" | "en", template: string, kind: "pdf" | "docx") {
  await page.context().addCookies([{ name: "ui-locale", value: "en", url: "http://localhost:3100" }]);
  await page.goto("/dashboard?new=1");
  await page.getByTestId(`create-lang-${lang}`).click();
  await page.getByTestId("create-next").click();
  await page.getByTestId(`create-template-${template}`).click();
  await page.getByTestId("create-next").click();
  await page.getByTestId("create-start-sample").click();
  await page.getByTestId("doc-title").first().click();
  await expect(page.getByTestId("preview-page").first()).toBeVisible();
  await page.getByTestId("download-menu").click();
  const [dl] = await Promise.all([page.waitForEvent("download"), page.getByTestId(kind === "pdf" ? "download-pdf" : "download-docx").click()]);
  fs.mkdirSync(OUT, { recursive: true });
  const file = path.join(OUT, `sample-${lang}-${template}.${kind}`);
  await dl.saveAs(file);
  return file;
}

async function importFile(page: Page, file: string) {
  await page.goto("/dashboard");
  await page.getByTestId("import-cv-file").setInputFiles(file);
  await expect(page.getByTestId("import-cv-review")).toBeVisible({ timeout: 20_000 });
}

const cases = [
  { lang: "he", template: "classic", kind: "pdf", name: "נועם כהן", job: "מהנדס מכונות – משרת סטודנט" },
  { lang: "en", template: "classic", kind: "pdf", name: "Noam Cohen", job: "Mechanical Engineering Intern" },
  { lang: "he", template: "modern-sidebar", kind: "pdf", name: "נועם כהן", job: "מהנדס מכונות – משרת סטודנט" },
  { lang: "en", template: "classic", kind: "docx", name: "Noam Cohen", job: "Mechanical Engineering Intern" },
  { lang: "he", template: "classic", kind: "docx", name: "נועם כהן", job: "מהנדס מכונות – משרת סטודנט" },
] as const;

test.describe("import a CV from PDF / Word", () => {
  for (const c of cases) {
    test(`${c.lang} ${c.template} ${c.kind}`, async ({ page }) => {
      const file = await sampleExport(page, c.lang, c.template, c.kind);
      await importFile(page, file);
      await expect(page.getByTestId("import-cv-name")).toHaveText(c.name);
      const sections = page.getByTestId("import-cv-sections");
      for (const s of ["Summary", "Work experience", "Education", "Military service", "Skills", "Languages"]) await expect(sections).toContainText(s);
      await page.getByTestId("import-cv-create").click();
      await expect(page.getByTestId("editor")).toBeVisible();
      const preview = page.getByTestId("preview").locator(".cv-pages");
      await expect(preview.locator(".cv-name").first()).toHaveText(c.name);
      await expect(preview).toContainText("elad@example.com");
      await expect(preview).toContainText(c.job);
      await expect(preview).toContainText(c.lang === "he" ? "05/2025 – היום" : "05/2025 – Present");
      await expect(preview.locator(".cv-page").first()).toHaveAttribute("dir", c.lang === "he" ? "rtl" : "ltr");
    });
  }

  test("a file with no text is explained", async ({ page }) => {
    fs.mkdirSync(OUT, { recursive: true });
    const file = path.join(OUT, "empty.docx");
    const JSZip = (await import("jszip")).default;
    const zip = new JSZip();
    zip.file("word/document.xml", '<w:document><w:body><w:p></w:p></w:body></w:document>');
    fs.writeFileSync(file, await zip.generateAsync({ type: "nodebuffer" }));
    await page.goto("/dashboard");
    await page.getByTestId("import-cv-file").setInputFiles(file);
    await expect(page.getByTestId("import-cv-error")).toContainText("No text was found");
  });
});
