import { execFileSync } from "node:child_process";
import { expect, test, type APIRequestContext } from "@playwright/test";
import { createSampleCv } from "@/core/samples";
import { TEMPLATES } from "@/templates/meta";

/**
 * What ATS systems read from our PDFs.
 *
 * Many extractors (PDFBox/Apache Tika, used by many ATS systems, and pdf.js) read
 * text in the order it is written into the PDF, not by position. Chromium writes
 * positioned elements after everything else, and flex items in source order, so a
 * layout change can quietly move every bullet to the end of the text, or swap words
 * in Hebrew rows. These tests read the text in written order.
 */

async function pdfFor(request: APIRequestContext, language: "he" | "en", templateId: string) {
  const doc = createSampleCv(language);
  doc.templateId = templateId;
  const res = await request.post("/api/pdf", { data: { document: doc } });
  expect(res.ok()).toBe(true);
  return new Uint8Array(await res.body());
}

/** Text in the order it is written into the PDF, and the PDF's Title. */
async function streamText(data: Uint8Array): Promise<{ text: string; title: string }> {
  const { getDocument } = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const pdf = await getDocument({ data: data.slice(), disableFontFace: true, useSystemFonts: false }).promise;
  let text = "";
  for (let p = 1; p <= pdf.numPages; p++) {
    const content = await (await pdf.getPage(p)).getTextContent();
    for (const it of content.items) if ("str" in it) text += it.str + (it.hasEOL ? "\n" : " ");
  }
  const info = (await pdf.getMetadata()).info as { Title?: string };
  return { text, title: info.Title ?? "" };
}

/** Each string must be found after the previous one. */
function expectInOrder(text: string, parts: string[]) {
  let at = 0;
  for (const p of parts) {
    const i = text.indexOf(p, at);
    expect(i, `"${p}" should come after "${text.slice(Math.max(0, at - 30), at)}"`).toBeGreaterThanOrEqual(0);
    at = i + p.length;
  }
}

const hasPoppler = (() => {
  try {
    execFileSync("pdftotext", ["-v"], { stdio: "ignore" });
    return true;
  } catch {
    return false;
  }
})();

test.describe("ATS: text as extractors read it", () => {
  for (const t of TEMPLATES) {
    test(`bullets stay with their job, title is the person's name (${t.id})`, async ({ request }) => {
      const en = await streamText(await pdfFor(request, "en", t.id));
      expect(en.title).toBe("Noam Cohen – CV");
      expectInOrder(en.text, [
        "Mechanical Engineering Intern",
        "Designed test-equipment carts",
        "Ran ANSYS strength analyses",
        "Lab Instructor",
        "Taught groups of 20 students",
        "Wrote C++ and MATLAB exercises",
      ]);
      expectInOrder(en.text, ["Aircraft Mechanic", "Preventive maintenance"]);

      const he = await streamText(await pdfFor(request, "he", t.id));
      expect(he.title).toBe("נועם כהן – קורות חיים");
      // Hebrew lines are written in visual order, but whole words stay intact.
      expectInOrder(he.text, ["תעסוקתי", "עגלות", "ANSYS", "מדריך", "הדרכת", "לבקרת", "השכלה"]);
    });
  }

  test("contact details and Hebrew rows are separate words (poppler / pdftotext)", async ({ request }) => {
    test.skip(!hasPoppler, "pdftotext (poppler-utils) is not installed");
    for (const id of ["classic", "bold", "executive"]) {
      const data = await pdfFor(request, "he", id);
      const text = execFileSync("pdftotext", ["-", "-"], { input: Buffer.from(data) })
        .toString()
        .replace(/[‎‏‪-‮⁦-⁩]/g, "");
      expect(text, id).toMatch(/052-1234567\s/);
      expect(text, id).toMatch(/elad@example\.com\s/);
      expect(text, id).not.toMatch(/1234567elad|example\.comחיפה/);
    }
  });
});
