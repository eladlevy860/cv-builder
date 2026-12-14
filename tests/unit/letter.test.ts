import { describe, expect, it } from "vitest";
import { createSampleLetter, formatLetterDate, letterAsCv, letterParts, linkLetter, resolveLetter } from "@/core/letter";
import { createCoverLetter } from "@/core/model/factory";
import { richTextFromPlain } from "@/core/model/richtext";
import { createSampleCv } from "@/core/samples";
import { applyTemplate } from "@/templates/apply";
import { makeContext } from "@/templates/paginator";
import { getTemplate } from "@/templates/registry";
import { letterBlocks } from "@/templates/letter";

describe("cover letters", () => {
  it("a linked letter follows its CV's template, theme and header; an unlinked one keeps its own", () => {
    const cv = createSampleCv("en");
    applyTemplate(cv, "bold", true);
    const letter = linkLetter(createCoverLetter({ language: "en" }), cv);
    expect(letter.linkedCvId).toBe(cv.id);
    expect(letter.letter.signature).toBe("Noam Cohen");
    // Later CV edits show up at render time.
    cv.basics.name = "Noam K. Cohen";
    cv.theme.accentColor = "#123456";
    const r = resolveLetter(letter, cv);
    expect(r.basics.name).toBe("Noam K. Cohen");
    expect(r.theme.accentColor).toBe("#123456");
    expect(r.templateId).toBe("bold");
    // Another CV, or none, does not change it.
    expect(resolveLetter(letter, createSampleCv("he"))).toBe(letter);
    expect(resolveLetter(letter, null)).toBe(letter);
    // Unlinking keeps the copied design.
    const un = linkLetter(letter, null);
    expect(un.linkedCvId).toBeNull();
    expect(un.templateId).toBe("bold");
  });

  it("formats the letter date in the letter's language, defaulting to today", () => {
    expect(formatLetterDate("2026-12-14", "he")).toBe("14 בדצמבר 2026");
    expect(formatLetterDate("2026-12-14", "en")).toBe("December 14, 2026");
    expect(formatLetterDate("", "en", new Date(2025, 0, 5))).toBe("January 5, 2025");
  });

  it("parts and blocks: empty fields are left out, body paragraphs are separate blocks", () => {
    const cv = createSampleCv("he");
    const letter = createSampleLetter("he", cv);
    letter.letter.recipientRole = "";
    letter.letter.subject = "";
    letter.letter.body = richTextFromPlain("פסקה ראשונה\nפסקה שנייה\nפסקה שלישית");
    const p = letterParts(letter);
    expect(p.recipient).toEqual(["מחלקת משאבי אנוש", "מכניקה מתקדמת בע״מ – אגף תכן", "חיפה"]);
    const ctx = makeContext(letterAsCv(resolveLetter(letter, cv)));
    const keys = letterBlocks(letter, ctx).map((b) => b.key);
    expect(keys).toEqual(["letter:date", "letter:to", "letter:opening", "letter:body:0", "letter:body:1", "letter:body:2", "letter:closing"]);
  });

  it("every template builds a letter header from the CV (with an empty side column where it has nothing to show)", () => {
    const cv = createSampleCv("en");
    for (const id of ["classic", "modern-sidebar", "bold", "engineer"]) {
      applyTemplate(cv, id, true);
      const layout = getTemplate(id).build(makeContext(letterAsCv(resolveLetter(createSampleLetter("en", cv), cv))));
      expect(layout.header).toBeTruthy();
      // Only Modern Sidebar keeps contact details in its side column.
      expect(layout.side.length > 0, id).toBe(id === "modern-sidebar");
    }
  });
});
