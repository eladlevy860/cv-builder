import { isRichTextEmpty, richTextFromPlain, type RichText } from "../model/richtext";
import type { CoverLetterDocument, CvDocument, Language } from "../model/schema";
import { createCoverLetter } from "../model/factory";

/**
 * Cover letters. A letter linked to a CV takes that CV's template, theme and
 * header (name, contact details) at render and export time, so changes to
 * the CV show up in its letters. The letter keeps its own copy (taken when
 * it was linked) for when the CV is gone.
 */
export function resolveLetter(letter: CoverLetterDocument, cv: CvDocument | null | undefined): CoverLetterDocument {
  if (!cv || letter.linkedCvId !== cv.id) return letter;
  return { ...letter, templateId: cv.templateId, theme: cv.theme, basics: cv.basics };
}

/** Links a letter to a CV (or unlinks with null), copying the CV's design and header. */
export function linkLetter(letter: CoverLetterDocument, cv: CvDocument | null): CoverLetterDocument {
  if (!cv) return { ...letter, linkedCvId: null };
  return {
    ...letter,
    linkedCvId: cv.id,
    templateId: cv.templateId,
    theme: structuredClone(cv.theme),
    basics: structuredClone(cv.basics),
    letter: { ...letter.letter, signature: letter.letter.signature || cv.basics.name },
  };
}

/** A CV-shaped view of a letter, so templates can build its header and frame. */
export function letterAsCv(letter: CoverLetterDocument): CvDocument {
  return {
    schemaVersion: letter.schemaVersion,
    id: letter.id,
    type: "cv",
    title: letter.title,
    language: letter.language,
    templateId: letter.templateId,
    theme: letter.theme,
    basics: letter.basics,
    sections: [],
    createdAt: letter.createdAt,
    updatedAt: letter.updatedAt,
  };
}

/** Letter date: the stored ISO date, or today when empty. "14 בדצמבר 2026" / "December 14, 2026". */
export function formatLetterDate(iso: string, lang: Language, today: Date = new Date()): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  const date = m ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3])) : new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()));
  return new Intl.DateTimeFormat(lang === "he" ? "he-IL" : "en-US", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(date);
}

export const LETTER_LABELS: Record<Language, { subject: string }> = {
  he: { subject: "הנדון:" },
  en: { subject: "Re:" },
};

/** Everything a letter shows, in reading order. Shared by the page renderer and the Word export. */
export type LetterParts = {
  date: string;
  recipient: string[];
  subject: string;
  opening: string;
  body: RichText | null;
  closing: string;
  signature: string;
};

export function letterParts(doc: CoverLetterDocument, today?: Date): LetterParts {
  const l = doc.letter;
  return {
    date: formatLetterDate(l.date, doc.language, today),
    recipient: [l.recipientName, l.recipientRole, l.company, l.companyAddress].map((s) => s.trim()).filter(Boolean),
    subject: l.subject.trim(),
    opening: l.opening.trim(),
    body: isRichTextEmpty(l.body) ? null : l.body,
    closing: l.closing.trim(),
    signature: l.signature.trim(),
  };
}

/** Sample letters (linked to the sample CV); the Hebrew one carries mixed-direction text. */
export function createSampleLetter(language: Language, cv: CvDocument): CoverLetterDocument {
  const doc = createCoverLetter({ language, linkedCv: cv });
  const he = language === "he";
  doc.title = he ? "מכתב מקדים – דוגמה" : "Cover letter – sample";
  doc.letter = {
    ...doc.letter,
    recipientName: he ? "מחלקת משאבי אנוש" : "Hiring team",
    recipientRole: "",
    company: he ? "מכניקה מתקדמת בע״מ – אגף תכן" : "Acme Robotics – Mechanical Design",
    companyAddress: he ? "חיפה" : "Haifa, Israel",
    date: "2026-12-14",
    subject: he ? "מועמדות למשרת מהנדס/ת תכן מכני (משרה 4821)" : "Application for Mechanical Design Engineer (job 4821)",
    body: richTextFromPlain(
      he
        ? "אני סטודנט שנה ד' להנדסת מכונות בטכניון, ובשנה האחרונה אני עובד כמהנדס מתמחה בתעשייה הביטחונית (05/2025 – היום). בתפקידי אני מתכנן מכלולים ב-SolidWorks 2024, מכין שרטוטי ייצור לפי GD&T ומלווה את המעבר לייצור.\n" +
            "בפרויקט הגמר (2023–2025) תכננתי ובניתי תפסנית רובוטית לקו ייצור, כולל בקר Arduino וקוד C++. אשמח להביא את הניסיון הזה לצוות התכן שלכם.\n" +
            "אשמח להיפגש ולספר עוד. מצורפים קורות החיים שלי."
        : "I am a final-year mechanical engineering student at the Technion and have spent the past year as an engineering intern in the defense industry (05/2025 – present), designing assemblies in SolidWorks 2024, preparing GD&T production drawings and supporting the transfer to production.\n" +
            "In my capstone project (2023–2025) I designed and built a robotic gripper for a production line, including an Arduino controller and C++ firmware. I would be glad to bring this experience to your design team.\n" +
            "I would welcome the chance to talk. My CV is attached.",
    ),
  };
  return doc;
}
