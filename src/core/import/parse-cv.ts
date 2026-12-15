import { DEFAULT_SECTION_TITLES, EXTRA_FIELD_LABELS } from "../i18n-doc/labels";
import { createCv, createItem, createSection, createSkill, newId } from "../model/factory";
import { appendBullet, richTextFromBullets, richTextFromPlain, type RichText } from "../model/richtext";
import type { CvDocument, DateRange, ExtraField, Language, Section, SectionItem, SectionType, YearMonth } from "../model/schema";
import { DOC_LABELS } from "../render/entries";

/**
 * Turns the text of a CV (lines from a PDF or Word file) into a CV document.
 *
 * Heuristic and conservative: section headings are recognized from a list
 * of common Hebrew and English titles, items start at lines with a date
 * range, and contact details are found by pattern. Nothing is dropped: text
 * that can't be placed goes to an "Imported text – check" section, so the
 * user can move it by hand.
 */

export type ImportReport = {
  language: Language;
  name: string;
  sections: Array<{ type: SectionType; title: string; items: number }>;
  /** Lines that went to the "check" section. */
  unplaced: number;
};

// ---------------------------------------------------------------------------
// Section headings
// ---------------------------------------------------------------------------

const HEADINGS: Record<Exclude<SectionType, "custom">, string[]> = {
  summary: ["תמצית מקצועית", "תמצית", "תקציר", "פרופיל", "פרופיל מקצועי", "על עצמי", "קצת עליי", "summary", "professional summary", "profile", "professional profile", "about me", "about", "objective", "career objective"],
  experience: ["ניסיון תעסוקתי", "ניסיון מקצועי", "ניסיון", "ניסיון בעבודה", "ניסיון תעסוקתי רלוונטי", "experience", "work experience", "professional experience", "employment", "employment history", "work history", "relevant experience"],
  education: ["השכלה", "השכלה אקדמית", "לימודים", "השכלה והכשרה", "education", "academic background", "education and training"],
  military: ["שירות צבאי", "שירות לאומי", "שירות צבאי / לאומי", "צבא", "military service", "military", "army service", "national service", "idf service"],
  projects: ["פרויקטים", "פרויקטים נבחרים", "פרויקטים אקדמיים", "projects", "selected projects", "academic projects", "personal projects"],
  skills: ["כישורים", "מיומנויות", "כישורים ויישומי מחשב", "יישומי מחשב", "כישורים טכניים", "כלים וטכנולוגיות", "ידע טכני", "skills", "technical skills", "skills and software", "software", "computer skills", "tools", "tools and technologies", "core skills"],
  languages: ["שפות", "languages", "language skills"],
  courses: ["קורסים", "קורסים והסמכות", "הסמכות", "השתלמויות", "courses", "certifications", "courses and certifications", "licenses and certifications", "training"],
  awards: ["פרסים", "הצטיינויות", "פרסים והצטיינויות", "הישגים", "awards", "honors", "awards and honors", "honors and awards", "achievements"],
  volunteering: ["התנדבות", "פעילות התנדבותית", "פעילות חברתית", "volunteering", "volunteer experience", "volunteer work", "community service"],
  references: ["ממליצים", "המלצות", "references"],
};

function headingKey(s: string): string {
  return s
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[׳״'"`:.]/g, "")
    .replace(/[^\p{L}\p{N}/ ]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const HEADING_LOOKUP = new Map<string, SectionType>();
for (const [type, titles] of Object.entries(HEADINGS) as Array<[SectionType, string[]]>) {
  for (const t of titles) HEADING_LOOKUP.set(headingKey(t), type);
}

function knownHeading(line: string): SectionType | null {
  if (line.includes("\t") || line.split(/\s+/).length > 6) return null;
  return HEADING_LOOKUP.get(headingKey(line)) ?? null;
}

/** A short line that looks like a heading we don't know (ALL CAPS, or ending with a colon). */
function unknownHeading(line: string): boolean {
  if (line.includes("\t") || /\d/.test(line)) return false;
  const words = line.split(/\s+/);
  if (words.length > 4 || line.length < 3) return false;
  const latin = line.replace(/[^A-Za-z]/g, "");
  return (latin.length >= 3 && latin === latin.toUpperCase() && !/[֐-׿]/.test(line)) || /[^:]:$/.test(line);
}

// ---------------------------------------------------------------------------
// Dates
// ---------------------------------------------------------------------------

const MONTHS: Array<[RegExp, number]> = [
  ["jan(uary)?|ינואר", 1], ["feb(ruary)?|פברואר", 2], ["mar(ch)?|מרץ|מרס", 3], ["apr(il)?|אפריל", 4], ["may|מאי", 5], ["jun(e)?|יוני", 6],
  ["jul(y)?|יולי", 7], ["aug(ust)?|אוגוסט", 8], ["sep(t|tember)?|ספטמבר", 9], ["oct(ober)?|אוקטובר", 10], ["nov(ember)?|נובמבר", 11], ["dec(ember)?|דצמבר", 12],
].map(([r, m]) => [new RegExp(`^(?:${r})\\.?$`, "i"), m as number]);
const MONTH_WORD = "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?|ינואר|פברואר|מרץ|מרס|אפריל|מאי|יוני|יולי|אוגוסט|ספטמבר|אוקטובר|נובמבר|דצמבר)\\.?";
const DATE = `(?:\\d{1,2}[/.]\\d{4}|${MONTH_WORD}\\s+\\d{4}|(?:19|20)\\d{2})`;
const PRESENT = "(?:present|current|now|today|ongoing|עד היום|היום|כיום|עכשיו|הווה)";
const RANGE_RE = new RegExp(`(${DATE})\\s*(?:[–—-]|עד|to|until)\\s*(${DATE}|${PRESENT})`, "i");
const SINGLE_RE = new RegExp(`^(${DATE})$`, "i");
const PRESENT_RE = new RegExp(`^${PRESENT}$`, "i");

export function parseDate(s: string): YearMonth | null {
  const t = s.trim();
  let m = /^(\d{1,2})[/.](\d{4})$/.exec(t);
  if (m && +m[1] >= 1 && +m[1] <= 12) return { year: +m[2], month: +m[1] };
  m = /^(\S+)\s+(\d{4})$/.exec(t);
  if (m) {
    const month = MONTHS.find(([r]) => r.test(m![1]))?.[1];
    if (month) return { year: +m[2], month };
  }
  m = /^((?:19|20)\d{2})$/.exec(t);
  if (m) return { year: +m[1] };
  return null;
}

/** A date range in the text, unless it sits inside parentheses (a detail in a sentence). */
export function findRange(text: string): { range: DateRange; index: number; length: number } | null {
  const m = RANGE_RE.exec(text);
  if (!m) return null;
  if (text.slice(0, m.index).trimEnd().endsWith("(")) return null;
  const start = parseDate(m[1]);
  const present = PRESENT_RE.test(m[2].trim());
  const end = present ? null : parseDate(m[2]);
  if (!start) return null;
  return { range: { start, end, present }, index: m.index, length: m[0].length };
}

// ---------------------------------------------------------------------------
// Lines
// ---------------------------------------------------------------------------

type Line = { text: string; bullet: boolean };

const BULLET_RE = /^[•●▪◦‣∙·*–-]\s+/;

function toLine(raw: string): Line {
  const t = raw.replace(/[‎‏⁠]/g, "").replace(/ /g, " ").trim();
  const bullet = BULLET_RE.test(t);
  return { text: bullet ? t.replace(BULLET_RE, "").trim() : t, bullet };
}

/** Splits a line into fields: tabs, " | " and wide gaps. */
function segments(text: string): string[] {
  return text
    .split(/\t| \| | {3,}/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/**
 * Joins lines that wrap in the source (a line that fills most of the width
 * continues on the next one). Bullet lines start a new entry; lines in a
 * file with bullet characters continue the previous bullet.
 */
function joinWrapped(lines: Line[]): Line[] {
  const max = Math.max(0, ...lines.map((l) => l.text.length));
  const anyBullets = lines.some((l) => l.bullet);
  const out: Line[] = [];
  for (const l of lines) {
    const prev = out[out.length - 1];
    const continues = prev && !l.bullet && (anyBullets ? true : prev.text.length >= max * 0.85 && max > 40) && !/[.!?:]$/.test(prev.text);
    if (continues) prev.text = `${prev.text} ${l.text}`;
    else out.push({ ...l });
  }
  return out;
}

function toRichText(lines: Line[], forceBullets = false): RichText {
  const joined = joinWrapped(lines).map((l) => l.text).filter(Boolean);
  if (!joined.length) return richTextFromPlain("");
  if (forceBullets || joined.length > 1 || lines.some((l) => l.bullet)) return richTextFromBullets(joined);
  return richTextFromPlain(joined[0]);
}

// ---------------------------------------------------------------------------
// Items
// ---------------------------------------------------------------------------

type Head = { title: string; subtitle: string; location: string; dates: DateRange };

/** "Title, Subtitle · Location\t05/2025 – Present" → parts. */
function parseHead(text: string): Head | null {
  const segs = segments(text);
  let dates: DateRange | null = null;
  const rest: string[] = [];
  for (const s of segs) {
    const r = findRange(s);
    if (!dates && r && s.length - r.length < 4) dates = r.range;
    else rest.push(s);
  }
  if (!dates) {
    const r = findRange(text);
    if (!r) return null;
    if (r.index + r.length >= text.length - 2) {
      // A range at the end of the line: "Engineer, Acme, 2020 – 2023"
      rest.splice(0, rest.length, text.slice(0, r.index).replace(/[,·|\-–\s]+$/, ""));
    } else if (r.index <= 1) {
      // A range at the start (a date column): "2020 – 2023 Engineer, Acme"
      rest.splice(0, rest.length, text.slice(r.index + r.length).replace(/^[,·|\-–\s]+/, ""));
    } else return null;
    dates = r.range;
  }
  const what = rest[0] ?? "";
  let location = rest.slice(1).join(", ");
  const dotParts = what.split(" · ");
  let main = what;
  if (dotParts.length > 1 && dotParts[dotParts.length - 1].split(/\s+/).length <= 3) {
    location = location || dotParts.pop()!;
    main = dotParts.join(" · ");
  }
  const comma = main.indexOf(", ");
  return {
    title: (comma >= 0 ? main.slice(0, comma) : main).trim(),
    subtitle: comma >= 0 ? main.slice(comma + 2).trim() : "",
    location: location.trim(),
    dates,
  };
}

type MetaKey = "grade" | "rank" | "distinctions" | "link" | "email" | "phone";
const META_LABELS = new Map<string, MetaKey>();
for (const lang of ["he", "en"] as const) {
  for (const k of ["grade", "rank", "distinctions", "link", "email", "phone"] as const) META_LABELS.set(DOC_LABELS[lang][k].toLowerCase(), k);
}
for (const [label, k] of [["grade", "grade"], ["average", "grade"], ["ציון", "grade"], ["ממוצע ציונים", "grade"], ["דוא\"ל", "email"], ["מייל", "email"], ["url", "link"]] as const) META_LABELS.set(label, k);

const escapeRe = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const META_RE = new RegExp(`(?:^|\\s)(${[...META_LABELS.keys()].sort((a, b) => b.length - a.length).map(escapeRe).join("|")})\\s*:`, "gi");

/** "GPA: 88   Rank: …" → pairs, when the line starts with a known label. */
function parseMeta(text: string): Array<[MetaKey, string]> | null {
  const t = text.replace(/\t/g, "   ");
  const matches = [...t.matchAll(META_RE)];
  if (!matches.length || t.slice(0, matches[0].index).trim()) return null;
  return matches.map((m, i) => {
    const valueStart = m.index! + m[0].length;
    const valueEnd = i + 1 < matches.length ? matches[i + 1].index! : t.length;
    return [META_LABELS.get(m[1].toLowerCase())!, t.slice(valueStart, valueEnd).trim()];
  });
}

type EntryType = "experience" | "education" | "military" | "projects" | "volunteering" | "custom";

function buildEntry(type: EntryType, head: Head, body: Line[]): SectionItem {
  const meta: Partial<Record<MetaKey, string>> = {};
  const desc: Line[] = [];
  for (const l of body) {
    const m = !l.bullet && parseMeta(l.text);
    if (m) for (const [k, v] of m) meta[k] = v;
    else desc.push(l);
  }
  const description = toRichText(desc);
  switch (type) {
    case "experience":
    case "volunteering":
      return { ...createItem(type), role: head.title, organization: head.subtitle, location: head.location, dates: head.dates, description };
    case "education": {
      const [degree, ...field] = head.title.split(" – ");
      return {
        ...createItem("education"),
        degree: degree.trim(),
        field: field.join(" – ").trim(),
        institution: head.subtitle,
        location: head.location,
        dates: head.dates,
        grade: meta.grade ?? "",
        description,
      };
    }
    case "military":
      return { ...createItem("military"), role: head.title, unit: head.subtitle, rank: meta.rank ?? "", distinctions: meta.distinctions ?? "", dates: head.dates, description };
    case "projects":
      return { ...createItem("projects"), name: head.title, role: head.subtitle, link: meta.link ?? "", dates: head.dates, description };
    default:
      return { ...createItem("custom"), title: head.title, subtitle: head.subtitle, location: head.location, link: meta.link ?? "", dates: head.dates, description };
  }
}

const EMPTY_RANGE: DateRange = { start: null, end: null, present: false };

/** Items of a dated section: each starts at a line with a date range. */
function parseEntries(type: EntryType, lines: Line[]): SectionItem[] {
  const items: SectionItem[] = [];
  let head: Head | null = null;
  let body: Line[] = [];
  const flush = () => {
    if (head) items.push(buildEntry(type, head, body));
    else if (body.length) items.push(buildEntry(type, { title: "", subtitle: "", location: "", dates: EMPTY_RANGE }, body));
    head = null;
    body = [];
  };
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    const h = !l.bullet ? parseHead(l.text) : null;
    if (h) {
      flush();
      head = h;
      // Date on its own line (Timeline): the title is on the next line.
      if (!h.title && lines[i + 1] && !lines[i + 1].bullet) {
        const next = parseHead(`${lines[i + 1].text}\t2000 – 2000`);
        if (next) Object.assign(head, { title: next.title, subtitle: next.subtitle, location: next.location });
        i++;
      }
      // Subtitle on its own line ("Organization · City").
      const nl = lines[i + 1];
      if (head.title && !head.subtitle && nl && !nl.bullet && !parseMeta(nl.text) && (nl.text.includes(" · ") || nl.text.split(/\s+/).length <= 5) && !/[.:]$/.test(nl.text)) {
        const parts = nl.text.split(" · ");
        head.subtitle = parts[0].trim();
        if (parts[1] && !head.location) head.location = parts[1].trim();
        i++;
      }
      continue;
    }
    body.push(l);
  }
  flush();
  return items;
}

function splitList(text: string): string[] {
  return text
    .split(/\t| \| |\s+[·•|]\s+|\s*;\s*|,\s+| {3,}/)
    .map((s) => s.replace(/^[·•]\s*|\s*[·•]$/g, "").trim())
    .filter(Boolean);
}

function parseSkills(lines: Line[]): Section {
  const section = createSection("skills");
  let group: (typeof section.items)[number] | null = null;
  const newGroup = (name: string) => {
    group = { ...createItem("skills"), name };
    section.items.push(group);
    return group;
  };
  lines.forEach((l, i) => {
    // "Group: a, b" (a colon inside a token, as in "ISO 9001:2015", is not a group).
    const m = /^([^:]{1,40}):(?:\s+(.*))?$/.exec(l.text);
    if (m && !/^https?$/i.test(m[1])) {
      const g = newGroup(m[1].trim());
      g.skills.push(...splitList(m[2] ?? "").map((s) => createSkill(s)));
      return;
    }
    const tokens = splitList(l.text);
    const next = lines[i + 1];
    if (tokens.length === 1 && next && splitList(next.text).length > 1 && !/:/.test(next.text)) {
      newGroup(tokens[0]);
      return;
    }
    const g = group ?? newGroup("");
    g.skills.push(...tokens.map((s) => createSkill(s)));
  });
  return section;
}

function parseLanguages(lines: Line[]): Section {
  const section = createSection("languages");
  for (const l of lines) {
    // "Hebrew – Native English – Fluent" (no separator survived): split before each later "X – ".
    const tokens = splitList(l.text.replace(/\s+[–-]\s+/g, " – ")).flatMap((t) => t.split(/\s+(?=[^\s–]+\s–\s)/).filter((x, i, a) => i === 0 || a.length > 1));
    const last = section.items[section.items.length - 1];
    // A level on its own line, under its language (side-column layouts).
    if (tokens.length === 1 && last && !last.fluency && !/\s–\s|:|\(/.test(tokens[0]) && tokens[0].split(/\s+/).length > 1) {
      last.fluency = tokens[0];
      continue;
    }
    for (const token of tokens) {
      const m = /^(.+?)\s*(?:\s–\s|:|\()\s*(.+?)\)?$/.exec(token);
      section.items.push({ ...createItem("languages"), language: (m ? m[1] : token).trim(), fluency: m ? m[2].trim() : "" });
    }
  }
  return section;
}

/** Courses and awards: one item per line, with an optional date. */
function parseSimple(type: "courses" | "awards" | "references", lines: Line[]): SectionItem[] {
  const items: SectionItem[] = [];
  // A date on its own line (above the title) belongs to the next item.
  let pending: YearMonth | null = null;
  for (const l of joinWrapped(lines)) {
    if (!l.bullet && type !== "references" && SINGLE_RE.test(l.text.trim())) {
      pending = parseDate(l.text.trim());
      continue;
    }
    if (l.bullet && items.length && type !== "references") {
      const last = items[items.length - 1] as SectionItem & { description: RichText };
      last.description = appendBullet(last.description, l.text);
      continue;
    }
    const segs = segments(l.text);
    let date: YearMonth | null = pending;
    pending = null;
    const rest: string[] = [];
    for (const s of segs) {
      if (!date && SINGLE_RE.test(s)) date = parseDate(s);
      else rest.push(s);
    }
    let text = rest.join(" ");
    const tail = new RegExp(`[,\\s]+(${DATE})$`, "i").exec(text);
    if (!date && tail) {
      date = parseDate(tail[1]);
      text = text.slice(0, tail.index);
    }
    const comma = text.indexOf(", ");
    const title = comma >= 0 ? text.slice(0, comma) : text;
    const sub = comma >= 0 ? text.slice(comma + 2) : "";
    if (type === "courses") items.push({ ...createItem("courses"), name: title.trim(), issuer: sub.trim(), date });
    else if (type === "awards") items.push({ ...createItem("awards"), title: title.trim(), issuer: sub.trim(), date });
    else items.push({ ...createItem("references"), name: title.trim(), role: sub.trim() });
  }
  return items;
}

// ---------------------------------------------------------------------------
// Header (name and contact details)
// ---------------------------------------------------------------------------

const EXTRA_LOOKUP = new Map<string, ExtraField["kind"]>();
for (const lang of ["he", "en"] as const) {
  for (const [kind, label] of Object.entries(EXTRA_FIELD_LABELS[lang])) EXTRA_LOOKUP.set(label.toLowerCase().replace(/[.:]/g, ""), kind as ExtraField["kind"]);
}

const CONTACT_PATTERNS = [
  /[^\s|·•@]+@[^\s|·•@]+\.[A-Za-z]{2,}/g,
  /(?:https?:\/\/)?(?:www\.)?(?:[\w-]+\.)+(?:com|net|org|io|dev|me|co|il|co\.il|org\.il|ac\.il|app|ai|info)(?:\/[^\s|·•]*)?/gi,
  /(?:\+\d{1,3}[\s-]?)?\(?0?\d{1,3}\)?[\s-]?\d{3}[\s-]?\d{3,4}(?:[\s-]?\d{1,4})?/g,
];

/** A line that is only contact details (email, link, phone) and separators. */
function isContactLine(text: string): boolean {
  let rest = text;
  let found = 0;
  for (const re of CONTACT_PATTERNS) rest = rest.replace(re, (m) => (m.replace(/\D/g, "").length >= 9 || /[@.]/.test(m) ? (found++, " ") : m));
  return found > 0 && rest.replace(/[\s|·•,;]/g, "").length === 0;
}

// ---------------------------------------------------------------------------
// Main
// ---------------------------------------------------------------------------

export const UNPLACED_TITLE: Record<Language, string> = { he: "טקסט שיובא – לבדיקה", en: "Imported text – please check" };

export function detectLanguage(lines: string[]): Language {
  const text = lines.join(" ");
  const he = (text.match(/[א-ת]/g) ?? []).length;
  const en = (text.match(/[A-Za-z]/g) ?? []).length;
  return he >= Math.max(20, en * 0.3) ? "he" : "en";
}

export function parseCvLines(rawLines: string[], opts: { title?: string } = {}): { doc: CvDocument; report: ImportReport } {
  const language = detectLanguage(rawLines);
  const doc = createCv({ language, title: opts.title });
  doc.sections = [];
  const lines = rawLines.map(toLine).filter((l) => l.text);

  // Split into the header and sections.
  type Block = { type: SectionType; title: string; lines: Line[] };
  const header: Line[] = [];
  const blocks: Block[] = [];
  // Contact details can sit anywhere (a side column read after the main one, a footer):
  // lines made only of them, and a short city line next to them, go to the header.
  const contactOnly = lines.map((l) => !l.bullet && isContactLine(l.text));
  const toHeader = lines.map((l, i) => contactOnly[i] || (!l.bullet && contactOnly[i - 1] && contactOnly[i + 1] && l.text.split(/\s+/).length <= 3 && !/\d/.test(l.text) && !knownHeading(l.text)));
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (toHeader[i] && blocks.length) {
      header.push(l);
      continue;
    }
    const known = !l.bullet ? knownHeading(l.text) : null;
    if (known) {
      blocks.push({ type: known, title: l.text.replace(/:$/, "").trim(), lines: [] });
      continue;
    }
    const current = blocks[blocks.length - 1];
    // Inside lists (skills, languages, courses), a short capitalized line after a single entry is
    // itself an entry ("ANSYS" in a one-skill-per-line column); after a full "Group: a, b" line it is a heading.
    const prev = current?.lines[current.lines.length - 1];
    const listBlock = current && ["skills", "languages", "courses", "awards"].includes(current.type);
    const afterEntry = listBlock && (!prev || !(prev.text.includes(":") || splitList(prev.text).length > 1));
    if (!l.bullet && current && !afterEntry && unknownHeading(l.text) && i + 1 < lines.length) {
      blocks.push({ type: "custom", title: l.text.replace(/:$/, "").trim(), lines: [] });
      continue;
    }
    if (blocks.length) blocks[blocks.length - 1].lines.push(l);
    else header.push(l);
  }

  // Header: name, headline, contacts, extras; long text is a summary.
  const b = doc.basics;
  const unplaced: Line[] = [];
  const summaryFromHeader: Line[] = [];
  for (const l of header) {
    // Contact details are found anywhere in the line, whatever separates them.
    let rest = l.text;
    let contacts = 0;
    const take = (re: RegExp, fn: (v: string) => void) => {
      rest = rest.replace(re, (m) => {
        contacts++;
        fn(m.trim());
        return "   ";
      });
    };
    const [EMAIL_G, URL_G, PHONE_G] = CONTACT_PATTERNS;
    take(EMAIL_G, (v) => void (b.email ||= v));
    take(URL_G, (v) => b.links.push({ id: newId(), label: "", url: v.replace(/^https?:\/\//, "") }));
    take(PHONE_G, (v) => {
      if (v.replace(/\D/g, "").length >= 9) b.phone ||= v;
      else contacts--;
    });
    const parts = segments(rest.replace(/[|·•]/g, "   ")).map((p) => p.replace(/^(email|e-mail|mail|phone|tel|mobile|דוא"ל|דוא״ל|טלפון|נייד|מייל)\s*:?\s*$/i, "").trim()).filter(Boolean);
    const leftover: string[] = [];
    for (const p of parts) {
      const m = /^([^:]{2,20}):\s*(.+)$/.exec(p);
      const extra = m && EXTRA_LOOKUP.get(m[1].trim().toLowerCase().replace(/[.:]/g, ""));
      if (m && extra) {
        contacts++;
        b.extras.push({ id: newId(), kind: extra, label: "", value: m[2].trim(), visible: true });
      } else leftover.push(p);
    }
    if (contacts > 0) {
      // A contact line: what's left is the city (or text to check).
      for (const p of leftover) {
        if (!b.city && p.split(/\s+/).length <= 4 && !/\d/.test(p)) b.city = p;
        else unplaced.push({ text: p, bullet: false });
      }
      continue;
    }
    // Not a contact line: keep it whole ("Student | SolidWorks 2024, GD&T" is one headline).
    const whole = l.text.replace(/\t+/g, " | ").trim();
    const words = whole.split(/\s+/).length;
    if (!b.name && words <= 5 && !/\d/.test(whole)) b.name = whole;
    else if (b.name && !b.headline && words <= 14 && whole.length < 110) b.headline = whole;
    else if (b.name && !b.city && words <= 3) b.city = whole;
    else if (whole.length > 60) summaryFromHeader.push({ text: whole, bullet: false });
    else unplaced.push({ text: whole, bullet: false });
  }

  // Sections
  const report: ImportReport = { language, name: b.name, sections: [], unplaced: 0 };
  const titleFor = (type: SectionType, title: string) => (title && headingKey(title) !== headingKey(DEFAULT_SECTION_TITLES[language][type]) ? title : null);
  const add = (s: Section, title: string) => {
    s.title = titleFor(s.type, title);
    doc.sections.push(s);
    report.sections.push({ type: s.type, title: title || DEFAULT_SECTION_TITLES[language][s.type], items: s.type === "summary" ? 1 : (s.items as SectionItem[]).length });
  };
  if (summaryFromHeader.length && !blocks.some((x) => x.type === "summary")) blocks.unshift({ type: "summary", title: "", lines: summaryFromHeader });
  else unplaced.push(...summaryFromHeader);

  for (const block of blocks) {
    if (!block.lines.length) continue;
    switch (block.type) {
      case "summary": {
        const s = createSection("summary");
        const joined = joinWrapped(block.lines.map((l) => ({ ...l, bullet: false })));
        s.content = richTextFromPlain(joined.map((l) => l.text).join("\n"));
        add(s, block.title);
        break;
      }
      case "skills":
        add(parseSkills(block.lines), block.title);
        break;
      case "languages":
        add(parseLanguages(block.lines), block.title);
        break;
      case "courses":
      case "awards":
      case "references": {
        const s = createSection(block.type);
        (s.items as SectionItem[]).push(...parseSimple(block.type, block.lines));
        add(s, block.title);
        break;
      }
      default: {
        const type = block.type as EntryType;
        const s = createSection(type);
        (s.items as SectionItem[]).push(...parseEntries(type, block.lines));
        add(s, block.title);
      }
    }
  }

  if (unplaced.length) {
    const s = createSection("custom");
    const item = createItem("custom");
    item.description = richTextFromBullets(unplaced.map((l) => l.text));
    s.items.push(item);
    s.title = UNPLACED_TITLE[language];
    doc.sections.push(s);
    report.unplaced = unplaced.length;
  }
  if (opts.title) doc.title = opts.title;
  return { doc, report };
}
