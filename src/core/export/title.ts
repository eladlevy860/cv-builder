import type { AnyDocument } from "../model/schema";

/**
 * The title of a rendered document: it becomes the PDF's Title (which some ATS
 * systems read) and the file name the print dialog suggests, e.g.
 * "נועם כהן – קורות חיים" rather than the app's name.
 */
export function documentTitle(doc: Pick<AnyDocument, "type" | "language" | "title" | "basics">): string {
  const name = doc.basics.name.trim();
  if (!name) return doc.title;
  const kind = doc.type === "coverLetter" ? { he: "מכתב מקדים", en: "Cover Letter" } : { he: "קורות חיים", en: "CV" };
  return `${name} – ${kind[doc.language]}`;
}
