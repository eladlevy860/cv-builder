import JSZip from "jszip";
import { describe, expect, it } from "vitest";
import { cvToPlainText } from "@/core/ats/plain-text";
import { docxToBuffer } from "@/core/export/docx";
import { docxXmlLines } from "@/core/import/docx-lines";
import { findRange, parseCvLines, parseDate } from "@/core/import/parse-cv";
import { pageLines, type PdfItem } from "@/core/import/pdf-lines";
import { richTextToPlain } from "@/core/model/richtext";
import type { CvDocument, Section } from "@/core/model/schema";
import { createSampleCv } from "@/core/samples";

function summary(doc: CvDocument) {
  const items = (s: Section) => (s.type === "summary" ? [] : (s.items as unknown[]));
  return {
    language: doc.language,
    name: doc.basics.name,
    email: doc.basics.email,
    phone: doc.basics.phone,
    links: doc.basics.links.map((l) => l.url),
    sections: doc.sections.map((s) => `${s.type}:${items(s).length}`),
  };
}

async function docxLines(doc: CvDocument) {
  const zip = await JSZip.loadAsync(await docxToBuffer(doc));
  return docxXmlLines(await zip.file("word/document.xml")!.async("string"));
}

describe("dates", () => {
  it("parses numeric, month-name and Hebrew dates and ranges", () => {
    expect(parseDate("05/2025")).toEqual({ year: 2025, month: 5 });
    expect(parseDate("Sep 2021")).toEqual({ year: 2021, month: 9 });
    expect(parseDate("ספטמבר 2021")).toEqual({ year: 2021, month: 9 });
    expect(parseDate("2019")).toEqual({ year: 2019 });
    expect(findRange("05/2025 – היום")!.range).toEqual({ start: { year: 2025, month: 5 }, end: null, present: true });
    expect(findRange("Jan 2020 - Mar 2022")!.range.end).toEqual({ year: 2022, month: 3 });
    // A range in parentheses is a detail inside a sentence, not an item's dates.
    expect(findRange("Taught groups of 20 students (2023–2025)")).toBeNull();
  });
});

describe("import: round trips of our own exports", () => {
  for (const lang of ["he", "en"] as const) {
    it(`${lang}: ATS plain text`, () => {
      const sample = createSampleCv(lang);
      const { doc, report } = parseCvLines(cvToPlainText(sample).split("\n"));
      expect(summary(doc)).toEqual(summary(sample));
      expect(report.unplaced).toBe(0);
      const exp = doc.sections.find((s) => s.type === "experience")!;
      const orig = sample.sections.find((s) => s.type === "experience")!;
      if (exp.type !== "experience" || orig.type !== "experience") throw new Error();
      expect(exp.items[0]).toMatchObject({ role: orig.items[0].role, organization: orig.items[0].organization, location: orig.items[0].location, dates: orig.items[0].dates });
      expect(richTextToPlain(exp.items[0].description)).toBe(richTextToPlain(orig.items[0].description));
      const edu = doc.sections.find((s) => s.type === "education")!;
      if (edu.type !== "education") throw new Error();
      expect(edu.items[0].grade).toBe("88");
      expect(edu.items[0].degree).toBe("B.Sc.");
    });

    it(`${lang}: Word file`, async () => {
      const sample = createSampleCv(lang);
      const { doc, report } = parseCvLines(await docxLines(sample));
      expect(summary(doc)).toEqual(summary(sample));
      expect(report.unplaced).toBe(0);
      const mil = doc.sections.find((s) => s.type === "military")!;
      if (mil.type !== "military") throw new Error();
      expect(mil.items[0].rank).toBeTruthy();
      const skills = doc.sections.find((s) => s.type === "skills")!;
      if (skills.type !== "skills") throw new Error();
      expect(skills.items[0].skills.map((s) => s.name)).toContain("SolidWorks 2024");
    });
  }
});

describe("import: other CV layouts", () => {
  it("a date column at the start of the line, with or without a tab", () => {
    const { doc } = parseCvLines(["נועה לוי", "ניסיון תעסוקתי", "05/2025 – היום\tמהנדסת תכן, חברת רובוטיקה", "• תכנון מכלולים", "2019 – 2022 טכנאית, מפעל מתכת", "• אחזקה"]);
    const exp = doc.sections.find((s) => s.type === "experience")!;
    if (exp.type !== "experience") throw new Error();
    expect(exp.items.map((i) => `${i.role}|${i.organization}|${i.dates.start?.year}|${i.dates.present}`)).toEqual([
      "מהנדסת תכן|חברת רובוטיקה|2025|true",
      "טכנאית|מפעל מתכת|2019|false",
    ]);
  });

  it("an English CV with bullets, month names, a custom section and a two-line header", () => {
    const text = [
      "Dana Levi",
      "Mechanical Design Engineer",
      "dana.levi@example.com | +972 52 765 4321 | Tel Aviv | github.com/dana",
      "PROFESSIONAL EXPERIENCE",
      "Design Engineer, Acme Robotics\tJan 2022 - Present",
      "• Designed sheet-metal enclosures for 5 product lines",
      "• Reduced BOM cost by 12% through supplier consolidation and design",
      "  changes made with the purchasing team",
      "Intern, Beta Motors, Haifa\tJun 2021 - Dec 2021",
      "• Ran FEA on brackets",
      "EDUCATION",
      "B.Sc. – Mechanical Engineering, Tel Aviv University\t2017 – 2021",
      "SKILLS",
      "CAD: SolidWorks, Creo, AutoCAD",
      "Analysis: ANSYS, MATLAB",
      "HOBBIES",
      "Marathon running and woodworking",
    ];
    const { doc, report } = parseCvLines(text);
    expect(doc.language).toBe("en");
    expect(doc.basics).toMatchObject({ name: "Dana Levi", headline: "Mechanical Design Engineer", email: "dana.levi@example.com", phone: "+972 52 765 4321", city: "Tel Aviv" });
    expect(doc.basics.links.map((l) => l.url)).toEqual(["github.com/dana"]);
    expect(report.sections.map((s) => `${s.type}:${s.items}`)).toEqual(["experience:2", "education:1", "skills:2", "custom:1"]);
    const exp = doc.sections[0];
    if (exp.type !== "experience") throw new Error();
    expect(exp.items[0]).toMatchObject({ role: "Design Engineer", organization: "Acme Robotics", dates: { start: { year: 2022, month: 1 }, end: null, present: true } });
    expect(richTextToPlain(exp.items[0].description, "- ").split("\n")).toEqual([
      "- Designed sheet-metal enclosures for 5 product lines",
      "- Reduced BOM cost by 12% through supplier consolidation and design changes made with the purchasing team",
    ]);
    expect(exp.items[1]).toMatchObject({ role: "Intern", organization: "Beta Motors, Haifa" });
    expect(doc.sections[3].title).toBe("HOBBIES");
  });

  it("a Hebrew CV with a summary in the header and a languages line", () => {
    const text = [
      "יעל אברהם",
      "054-9876543 · yael@example.com · באר שבע",
      "מהנדסת תעשייה וניהול עם שלוש שנות ניסיון בתכנון תהליכי ייצור ושיפור יעילות בקווי הרכבה, מחפשת תפקיד מהנדסת תהליך.",
      "ניסיון מקצועי",
      "מהנדסת תהליך, מפעל מתכת בע״מ\t03/2022 – היום",
      "• הובלת פרויקט Lean שקיצר את זמן המחזור ב-18%",
      "השכלה",
      "B.Sc. – הנדסת תעשייה וניהול, אוניברסיטת בן-גוריון\t2017 – 2021",
      "שפות",
      "עברית – שפת אם · אנגלית – רמה גבוהה",
    ];
    const { doc, report } = parseCvLines(text);
    expect(doc.language).toBe("he");
    expect(doc.basics).toMatchObject({ name: "יעל אברהם", phone: "054-9876543", email: "yael@example.com", city: "באר שבע" });
    expect(report.sections.map((s) => s.type)).toEqual(["summary", "experience", "education", "languages"]);
    const langs = doc.sections[3];
    if (langs.type !== "languages") throw new Error();
    expect(langs.items.map((l) => `${l.language}=${l.fluency}`)).toEqual(["עברית=שפת אם", "אנגלית=רמה גבוהה"]);
    // Section titles that differ from ours are kept as written.
    expect(doc.sections[1].title).toBe("ניסיון מקצועי");
  });

  it("languages on one line without separators, and contact details found in a side column", () => {
    const { doc } = parseCvLines([
      "Noam Cohen",
      "Design engineer",
      "EXPERIENCE",
      "Engineer, Acme\t2020 – 2023",
      "• Built test rigs",
      "+972-52-123-4567",
      "noam@example.com",
      "Haifa",
      "linkedin.com/in/noam",
      "LANGUAGES",
      "Hebrew – Native English – Full professional proficiency",
    ]);
    expect(doc.basics).toMatchObject({ phone: "+972-52-123-4567", email: "noam@example.com", city: "Haifa" });
    expect(doc.basics.links.map((l) => l.url)).toEqual(["linkedin.com/in/noam"]);
    const langs = doc.sections.find((s) => s.type === "languages")!;
    if (langs.type !== "languages") throw new Error();
    expect(langs.items.map((l) => `${l.language}=${l.fluency}`)).toEqual(["Hebrew=Native", "English=Full professional proficiency"]);
    const exp = doc.sections.find((s) => s.type === "experience")!;
    if (exp.type !== "experience") throw new Error();
    expect(richTextToPlain(exp.items[0].description, "- ")).toBe("- Built test rigs");
  });

  it("text that fits nowhere is kept in a section to check", () => {
    const { doc, report } = parseCvLines(["Noam Cohen", "Design engineer", "Some unrelated note about my hobbies", "EXPERIENCE", "Engineer, Acme\t2020 – 2023"]);
    expect(report.unplaced).toBe(1);
    expect(doc.sections.at(-1)!.title).toBe("Imported text – please check");
  });
});

describe("PDF lines", () => {
  const item = (str: string, x: number, y: number, w = str.length * 5): PdfItem => ({ str, x, y, w, h: 10 });
  it("puts a Hebrew row back into logical order and keeps the date column apart", () => {
    // Visual order, right to left: "מהנדס" at the right, then "SolidWorks 2024", date column at the left.
    const lines = pageLines([item("05/2025 – 10/2023", 40, 700), item("SolidWorks 2024", 300, 700, 80), item(" ", 385, 700, 3), item("מהנדס ב-", 390, 700, 50)], 600);
    expect(lines).toEqual(["מהנדס ב- SolidWorks 2024\t05/2025 – 10/2023"]);
  });
});
