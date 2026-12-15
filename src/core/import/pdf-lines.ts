/**
 * Rebuilds reading-order text lines from positioned PDF text items (as
 * returned by pdf.js). Pure: no pdf.js import, so it is unit-testable.
 *
 * - Items are grouped into rows by baseline, then into segments split at
 *   wide gaps (a title and its date column become "title\tdate").
 * - Rows with Hebrew are put back into logical order: pdf.js gives each
 *   item's text in logical order, but items are laid out right to left, so
 *   the item order is reversed, except for runs of left-to-right items
 *   (English, numbers), which keep their order. Mirrored brackets are
 *   swapped back.
 * - Two-column pages (a side column next to the main one) are detected by a
 *   vertical gutter that most rows share, and each column is read on its
 *   own: the wider column first.
 */
export type PdfItem = { str: string; x: number; y: number; w: number; h: number };

const HEBREW = /[֐-׿]/;
const STRONG_LTR = /[A-Za-z0-9]/;
const MIRROR: Record<string, string> = { "(": ")", ")": "(", "[": "]", "]": "[" };
/** A list separator between items ("·"): it splits left-to-right runs, so each item is read in right-to-left order. */
const LIST_SEP = /^\s*[·•|]\s*$/;

/** The text between two items: nothing, a space, or a wide gap ("   ", read as a separator). */
function gapText(a: PdfItem, b: PdfItem): string {
  const gap = b.x - (a.x + a.w);
  const h = Math.max(a.h, b.h, 6);
  if (gap > h * 0.8) return "   ";
  if (/\s$/.test(a.str) || /^\s/.test(b.str)) return "";
  if (gap > h * 0.12) return " ";
  return "";
}

/** Joins items in visual order (left to right). */
function joinLtr(items: PdfItem[]): string {
  return items.map((it, i) => (i ? gapText(items[i - 1], it) : "") + it.str).join("");
}

function logicalRtl(items: PdfItem[]): string {
  // Units in visual order: runs of left-to-right items, or single right-to-left items.
  const units: Array<{ items: PdfItem[]; ltr: boolean }> = [];
  let i = 0;
  while (i < items.length) {
    if (STRONG_LTR.test(items[i].str) && !HEBREW.test(items[i].str)) {
      let j = i;
      let lastStrong = i;
      // A wide gap also ends the run: a date column beside an English token ("10/2022 – 07/2026   B.Sc.")
      // are two units, read right to left.
      while (j + 1 < items.length && !HEBREW.test(items[j + 1].str) && !LIST_SEP.test(items[j + 1].str) && gapText(items[j], items[j + 1]) !== "   ") {
        j++;
        if (STRONG_LTR.test(items[j].str)) lastStrong = j;
      }
      units.push({ items: items.slice(i, lastStrong + 1), ltr: true });
      i = lastStrong + 1;
    } else {
      units.push({ items: [items[i]], ltr: false });
      i++;
    }
  }
  // Read right to left: the separator between two units is the visual gap between them.
  let out = "";
  for (let k = units.length - 1; k >= 0; k--) {
    const u = units[k];
    const text = u.ltr ? joinLtr(u.items) : Array.from(u.items[0].str).map((c) => MIRROR[c] ?? c).join("");
    const right = units[k + 1];
    out += (right ? gapText(u.items[u.items.length - 1], right.items[0]) : "") + text;
  }
  return out;
}

function rows(items: PdfItem[]): PdfItem[][] {
  const out: PdfItem[][] = [];
  for (const it of [...items].sort((a, b) => b.y - a.y || a.x - b.x)) {
    const row = out.find((r) => Math.abs(r[0].y - it.y) < Math.max(2, it.h * 0.3));
    if (row) row.push(it);
    else out.push([it]);
  }
  for (const r of out) r.sort((a, b) => a.x - b.x);
  return out;
}

function rowToLine(row: PdfItem[]): string {
  const segments: PdfItem[][] = [[]];
  row.forEach((it, idx) => {
    const prev = row[idx - 1];
    if (prev && it.x - (prev.x + prev.w) > Math.max(prev.h, 6) * 2) segments.push([]);
    segments[segments.length - 1].push(it);
  });
  const rtl = row.some((it) => HEBREW.test(it.str));
  const texts = segments.map((s) => (rtl ? logicalRtl(s) : joinLtr(s)).replace(/ {3,}/g, "   ").replace(/(?<! ) (?! )/g, " ").trim()).filter(Boolean);
  return (rtl ? texts.reverse() : texts).join("\t");
}

/** An x position that most text rows leave empty, with text on both sides: the gap between two columns. */
function findGutter(rs: PdfItem[][], pageWidth: number): number | null {
  if (rs.length < 8) return null;
  const step = pageWidth / 100;
  let best: { x: number; score: number } | null = null;
  for (let x = pageWidth * 0.2; x <= pageWidth * 0.8; x += step) {
    let free = 0;
    let left = 0;
    let right = 0;
    for (const r of rs) {
      const crosses = r.some((it) => it.x < x && it.x + it.w > x);
      if (!crosses) free++;
      if (r.some((it) => it.x + it.w <= x)) left++;
      if (r.some((it) => it.x >= x)) right++;
    }
    const score = free / rs.length;
    if (score > 0.9 && left > rs.length * 0.25 && right > rs.length * 0.25 && (!best || score > best.score)) best = { x, score };
  }
  return best?.x ?? null;
}

export function pageLines(items: PdfItem[], pageWidth: number): string[] {
  const clean = items.filter((it) => it.str.trim() !== "" || it.str === " ");
  const rs = rows(clean);
  const gutter = findGutter(rs, pageWidth);
  if (gutter === null) return rs.map(rowToLine).filter(Boolean);
  const left = rs.map((r) => r.filter((it) => it.x + it.w <= gutter)).filter((r) => r.length);
  const right = rs.map((r) => r.filter((it) => it.x >= gutter)).filter((r) => r.length);
  // Items that span the gutter (a full-width header) are read first.
  const spanning = rs.map((r) => r.filter((it) => it.x < gutter && it.x + it.w > gutter)).filter((r) => r.length);
  const width = (col: PdfItem[][]) => col.reduce((n, r) => n + r.reduce((m, it) => m + it.str.length, 0), 0);
  const columns = width(left) >= width(right) ? [left, right] : [right, left];
  return [...spanning, ...columns[0], ...columns[1]].map(rowToLine).filter(Boolean);
}

export function pdfLines(pages: Array<{ items: PdfItem[]; width: number }>): string[] {
  return pages.flatMap((p) => pageLines(p.items, p.width));
}
