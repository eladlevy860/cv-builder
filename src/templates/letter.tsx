import type { CoverLetterDocument } from "@/core/model/schema";
import { LETTER_LABELS, letterParts } from "@/core/letter";
import { Field, RichTextView } from "./primitives/text";
import type { Block, RenderContext } from "./types";

/** Section id carried by every letter block (styles and click-to-edit use it). */
export const LETTER_SECTION = "letter";

/**
 * A cover letter as paginator blocks: date, recipient, subject, opening,
 * one block per body paragraph or list, and closing with signature. The
 * template supplies the header and page frame, exactly as for the CV.
 */
export function letterBlocks(doc: CoverLetterDocument, ctx: RenderContext, today?: Date): Block[] {
  const p = letterParts(doc, today);
  const blocks: Block[] = [];
  const add = (key: string, node: React.ReactNode, itemId: string) => blocks.push({ key: `letter:${key}`, sectionId: LETTER_SECTION, itemId, node });

  add("date", <p className="cv-letter-date"><Field text={p.date} ctx={ctx} /></p>, "date");
  if (p.recipient.length) {
    add(
      "to",
      <div className="cv-letter-to">
        {p.recipient.map((line, i) => (
          <p key={i}>
            <Field text={line} ctx={ctx} />
          </p>
        ))}
      </div>,
      "recipient",
    );
  }
  if (p.subject) {
    add(
      "subject",
      <p className="cv-letter-subject">
        <span className="cv-letter-subject-label">{LETTER_LABELS[ctx.lang].subject}</span> <Field text={p.subject} ctx={ctx} className="cv-letter-subject-text" />
      </p>,
      "subject",
    );
  }
  if (p.opening) add("opening", <p className="cv-letter-opening"><Field text={p.opening} ctx={ctx} /></p>, "opening");
  p.body?.content.forEach((b, i) => {
    add(`body:${i}`, <RichTextView value={{ type: "doc", content: [b] }} ctx={ctx} className="cv-letter-para" />, "body");
  });
  if (p.closing || p.signature) {
    add(
      "closing",
      <div className="cv-letter-closing">
        {p.closing && (
          <p>
            <Field text={p.closing} ctx={ctx} />
          </p>
        )}
        {p.signature && (
          <p className="cv-letter-signature">
            <Field text={p.signature} ctx={ctx} />
          </p>
        )}
      </div>,
      "closing",
    );
  }
  return blocks;
}
