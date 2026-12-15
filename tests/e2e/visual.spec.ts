import { expect, test } from "@playwright/test";
import { TEMPLATES as ALL } from "@/templates/meta";

/**
 * Visual snapshots of every template × {he, en} with the sample
 * data. Baselines live in tests/e2e/visual.spec.ts-snapshots/. Regenerate
 * after intentional design changes with:
 *   npx playwright test visual --update-snapshots
 */
const TEMPLATES = ALL.map((t) => t.id);

for (const template of TEMPLATES) {
  for (const lang of ["he", "en"] as const) {
    test(`${template} · ${lang}`, async ({ page }) => {
      await page.goto(`/render?sample=${lang}&template=${template}`);
      await page.waitForFunction(() => window.__RENDER_DONE__ === true);
      const pages = page.locator(".cv-pages > .cv-page");
      const count = await pages.count();
      expect(count).toBeGreaterThan(0);
      await expect(pages.first()).toHaveAttribute("dir", lang === "he" ? "rtl" : "ltr");
      for (let i = 0; i < count; i++) {
        await expect(pages.nth(i)).toHaveScreenshot(`${template}-${lang}-p${i + 1}.png`, { maxDiffPixelRatio: 0.01 });
      }
    });
  }
}

// Cover letters in a few representative templates (linked to the sample CV).
for (const template of ["classic", "modern-sidebar", "bold"]) {
  for (const lang of ["he", "en"] as const) {
    test(`letter · ${template} · ${lang}`, async ({ page }) => {
      await page.goto(`/render?sample=${lang}&template=${template}&letter=1`);
      await page.waitForFunction(() => window.__RENDER_DONE__ === true);
      const first = page.locator(".cv-pages > .cv-page").first();
      await expect(first).toHaveClass(/cv-letter/);
      await expect(first).toHaveScreenshot(`letter-${template}-${lang}.png`, { maxDiffPixelRatio: 0.01 });
    });
  }
}

// Owner's preference: in Hebrew the side column (skills, languages) is on the right in every
// two-column template, whichever side it takes in English.
for (const template of ALL.filter((t) => t.columns === 2).map((t) => t.id)) {
  test(`side column on the right in Hebrew · ${template}`, async ({ page }) => {
    await page.goto(`/render?sample=he&template=${template}`);
    await page.waitForFunction(() => window.__RENDER_DONE__ === true);
    const first = page.locator(".cv-pages > .cv-page").first();
    const side = await first.locator('[data-region="side"]').boundingBox();
    const main = await first.locator('[data-region="main"]').boundingBox();
    expect(side!.x).toBeGreaterThan(main!.x);
  });
}
