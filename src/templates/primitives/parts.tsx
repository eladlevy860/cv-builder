import type { ReactNode } from "react";
import {
  AwardIcon,
  BadgeCheckIcon,
  BriefcaseIcon,
  CalendarIcon,
  CarIcon,
  FolderGitIcon,
  GlobeIcon,
  GraduationCapIcon,
  HandHeartIcon,
  IdCardIcon,
  LanguagesIcon,
  Link2Icon,
  MailIcon,
  MapPinIcon,
  PhoneIcon,
  ShieldIcon,
  SparklesIcon,
  UserIcon,
  UsersIcon,
  WrenchIcon,
} from "lucide-react";
import { classifyContact, formatIsraeliPhone } from "@/core/bidi";
import type { FormattedRange } from "@/core/i18n-doc/dates";
import { PERSONAL_DETAILS_TITLE, sectionTitle } from "@/core/i18n-doc/labels";
import type { Section, SectionOf, SectionType } from "@/core/model/schema";
import { extraLabel, levelLabel, type Entry } from "@/core/render/entries";
import type { RenderContext } from "../types";
import { Field, Ltr, RichTextView, runs } from "./text";

// ---------------------------------------------------------------------------
// Headings and dates
// ---------------------------------------------------------------------------

const SECTION_ICONS: Record<SectionType, typeof MailIcon> = {
  summary: UserIcon,
  experience: BriefcaseIcon,
  education: GraduationCapIcon,
  military: ShieldIcon,
  projects: FolderGitIcon,
  skills: WrenchIcon,
  languages: LanguagesIcon,
  courses: BadgeCheckIcon,
  awards: AwardIcon,
  volunteering: HandHeartIcon,
  references: UsersIcon,
  custom: SparklesIcon,
};

/** Section heading; templates that ask for it get an icon per section type (when icons are on). */
export function SectionHeading({ ctx, section, icon = false }: { ctx: RenderContext; section: Section; icon?: boolean }) {
  const Icon = SECTION_ICONS[section.type];
  return (
    <h2 className="cv-heading" data-section-id={section.id}>
      {icon && ctx.theme.showIcons && (
        <span className="cv-heading-icon" aria-hidden>
          <Icon />
        </span>
      )}
      <span className="cv-heading-text">{runs(sectionTitle(section, ctx.lang), ctx.dir)}</span>
    </h2>
  );
}

/** Initials for a monogram: first letters of the first and last words ("נועם כהן" → "נכ"). */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return "";
  const first = [...words[0]][0] ?? "";
  const last = words.length > 1 ? ([...words[words.length - 1]][0] ?? "") : "";
  return (first + last).toUpperCase();
}

/** A level as a bar (1–5), for templates that show skill and language levels as bars. */
export function LevelBar({ level, max = 5 }: { level: number; max?: number }) {
  return (
    <span className="cv-bar" role="img" aria-label={`${level}/${max}`}>
      <span className="cv-bar-fill" style={{ inlineSize: `${(Math.max(0, Math.min(level, max)) / max) * 100}%` }} />
    </span>
  );
}

/** A heading that is not tied to a section (e.g. "פרטים אישיים" above the contacts in a side column). */
export function PlainHeading({ ctx, title }: { ctx: RenderContext; title: string }) {
  return (
    <h2 className="cv-heading">
      <span className="cv-heading-text">{runs(title, ctx.dir)}</span>
    </h2>
  );
}

/** "פרטים אישיים" / "Personal Details". */
export function PersonalDetailsHeading({ ctx }: { ctx: RenderContext }) {
  return <PlainHeading ctx={ctx} title={PERSONAL_DETAILS_TITLE[ctx.lang]} />;
}

/**
 * Date or date range. Purely numeric ranges ("05/2023 – 02/2025") are
 * isolated as one LTR run so the dash and slashes never flip in Hebrew.
 * Ranges ending in "היום" keep document order: start (isolated) – היום.
 */
export function DateText({ ctx, date, numeric }: { ctx: RenderContext; date: FormattedRange | null; numeric: boolean }) {
  if (!date) return null;
  if (ctx.lang === "en" || numeric) {
    return (
      <Ltr className="cv-date">
        {date.text}
      </Ltr>
    );
  }
  if (date.start && date.end && date.start !== date.end) {
    return (
      <bdi dir="rtl" className="cv-date">
        {runs(date.start, "rtl")} – {runs(date.end, "rtl")}
      </bdi>
    );
  }
  return (
    <bdi dir="rtl" className="cv-date">
      {runs(date.text, "rtl")}
    </bdi>
  );
}

// ---------------------------------------------------------------------------
// Entries (experience, education, military, …)
// ---------------------------------------------------------------------------

function displayUrl(url: string): string {
  return url.replace(/^https?:\/\//i, "").replace(/^www\./i, "").replace(/\/$/, "");
}

export function LinkText({ value }: { value: string }) {
  const kind = classifyContact(value);
  const href = kind === "email" ? `mailto:${value}` : kind === "phone" ? `tel:${value.replace(/[^\d+]/g, "")}` : /^https?:/i.test(value) ? value : `https://${value}`;
  return (
    <a href={href} className="cv-link">
      <Ltr>{kind === "url" ? displayUrl(value) : value}</Ltr>
    </a>
  );
}

/** A real space that takes no room (see `.cv-wsp`): keeps words apart in the PDF's text. */
export function WordGap() {
  return <span className="cv-wsp"> </span>;
}

export type DatePlacement = "start" | "end" | "above";

/** Where an entry's date goes: the template's choice, or the document's theme setting. */
export function entryDatePlacement(ctx: RenderContext, placement?: DatePlacement): DatePlacement {
  return placement ?? ctx.theme.datePosition ?? "end";
}

export function EntryView({
  ctx,
  entry,
  subtitleInline = true,
  showLocation = true,
  datePlacement,
}: {
  ctx: RenderContext;
  entry: Entry;
  /** Render "Title, Subtitle" on one line (true) or the subtitle on its own line. */
  subtitleInline?: boolean;
  showLocation?: boolean;
  /**
   * "start": a date column at the inline start (right in Hebrew), the entry beside it.
   * "end": on the title line, at the inline end. "above": its own line above the title (timelines).
   * Default: the document's `theme.datePosition`.
   */
  datePlacement?: DatePlacement;
}) {
  const placement = entryDatePlacement(ctx, datePlacement);
  const sep = ", ";
  const subLine = !subtitleInline && (entry.subtitle || (showLocation && entry.location));
  const content = (
    <>
      {placement === "above" && entry.date && (
        <div className="cv-entry-when">
          <DateText ctx={ctx} date={entry.date} numeric={entry.numericDate} />
        </div>
      )}
      <div className="cv-entry-head">
        <div className="cv-entry-what">
          <Field text={entry.title} ctx={ctx} className="cv-entry-title" />
          {subtitleInline && entry.subtitle && (
            <>
              {entry.title && <span className="cv-entry-sep">{sep}</span>}
              <Field text={entry.subtitle} ctx={ctx} className="cv-entry-sub" />
            </>
          )}
          {subtitleInline && showLocation && entry.location && (
            <>
              <span className="cv-entry-sep"> · </span>
              <Field text={entry.location} ctx={ctx} className="cv-entry-loc" />
            </>
          )}
        </div>
        {placement === "end" && entry.date && (
          <>
            <WordGap />
            <DateText ctx={ctx} date={entry.date} numeric={entry.numericDate} />
          </>
        )}
      </div>
      {subLine && (
        <div className="cv-entry-subline">
          <Field text={entry.subtitle} ctx={ctx} className="cv-entry-sub" />
          {showLocation && entry.location && (
            <>
              {entry.subtitle && <span className="cv-entry-sep"> · </span>}
              <Field text={entry.location} ctx={ctx} className="cv-entry-loc" />
            </>
          )}
        </div>
      )}
      {entry.meta.length > 0 && (
        <div className="cv-entry-meta">
          {entry.meta.map((m, i) => (
            <span key={i} className="cv-entry-meta-item">
              {m.label && <span className="cv-entry-meta-label">{m.label}: </span>}
              {m.kind === "link" ? <LinkText value={m.value} /> : <Field text={m.value} ctx={ctx} />}
            </span>
          ))}
        </div>
      )}
      {entry.description && <RichTextView value={entry.description} ctx={ctx} className="cv-entry-body" />}
    </>
  );
  if (placement === "start") {
    return (
      <div className="cv-entry cv-entry--date-start">
        <div className="cv-entry-datecol">{entry.date && <DateText ctx={ctx} date={entry.date} numeric={entry.numericDate} />}</div>
        <div className="cv-entry-main">{content}</div>
      </div>
    );
  }
  return <div className={`cv-entry cv-entry--date-${placement}`}>{content}</div>;
}

// ---------------------------------------------------------------------------
// Skills and languages
// ---------------------------------------------------------------------------

export function Dots({ level, max = 5 }: { level: number; max?: number }) {
  return (
    <span className="cv-dots" role="img" aria-label={`${level}/${max}`}>
      {Array.from({ length: max }, (_, i) => (
        <span key={i} className={i < level ? "cv-dot cv-dot--on" : "cv-dot"} />
      ))}
    </span>
  );
}

export function SkillGroupView({
  ctx,
  section,
  item,
  variant = "inline",
}: {
  ctx: RenderContext;
  section: SectionOf<"skills">;
  item: SectionOf<"skills">["items"][number];
  /** inline: "CAD: A · B · C"; list: one skill per line; chips: pill tags. */
  variant?: "inline" | "list" | "chips";
}) {
  const skills = item.skills.filter((s) => s.name.trim());
  const display = section.levelDisplay;
  const useList = variant === "list" || (display === "dots" && variant !== "chips");
  return (
    <div className={`cv-skills cv-skills--${useList ? "list" : variant}`}>
      {item.name.trim() && (
        <div className="cv-skills-name">
          <Field text={item.name} ctx={ctx} />
          {!useList && variant === "inline" && <span className="cv-skills-colon">: </span>}
        </div>
      )}
      {useList ? (
        <ul className="cv-skills-list">
          {skills.map((s) => (
            <li key={s.id}>
              <Field text={s.name} ctx={ctx} className="cv-skill" />
              {display === "dots" && s.level > 0 && <Dots level={s.level} />}
              {display === "text" && (s.levelText || s.level > 0) && (
                <span className="cv-skill-level">{runs(s.levelText || levelLabel(s.level, ctx.lang), ctx.dir)}</span>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <span className="cv-skills-items">
          {skills.map((s, i) => (
            <span key={s.id} className="cv-skill-wrap">
              {i > 0 && variant === "inline" && <span className="cv-skills-sep"> · </span>}
              <Field text={s.name} ctx={ctx} className="cv-skill" />
              {display === "text" && (s.levelText || s.level > 0) && (
                <span className="cv-skill-level"> ({runs(s.levelText || levelLabel(s.level, ctx.lang), ctx.dir)})</span>
              )}
              <WordGap />
            </span>
          ))}
        </span>
      )}
    </div>
  );
}

export function LanguageView({
  ctx,
  section,
  item,
  bars = false,
}: {
  ctx: RenderContext;
  section: SectionOf<"languages">;
  item: SectionOf<"languages">["items"][number];
  /** Name and level text on one row and a level bar below (side columns of some templates). */
  bars?: boolean;
}) {
  const fluency = item.fluency || (item.level ? levelLabel(item.level, ctx.lang) : "");
  if (bars && section.levelDisplay !== "none") {
    return (
      <div className="cv-lang cv-lang--bar">
        <div className="cv-lang-row">
          <Field text={item.language} ctx={ctx} className="cv-lang-name" />
          <WordGap />
          {section.levelDisplay === "text" && fluency && <Field text={fluency} ctx={ctx} className="cv-lang-level" />}
          <WordGap />
        </div>
        {item.level > 0 && <LevelBar level={item.level} />}
      </div>
    );
  }
  return (
    <div className="cv-lang">
      <Field text={item.language} ctx={ctx} className="cv-lang-name" />
      {section.levelDisplay === "dots" && item.level > 0 ? (
        <Dots level={item.level} />
      ) : (
        section.levelDisplay !== "none" &&
        fluency && (
          <>
            <span className="cv-entry-sep"> – </span>
            <Field text={fluency} ctx={ctx} className="cv-lang-level" />
          </>
        )
      )}
      <WordGap />
    </div>
  );
}

// ---------------------------------------------------------------------------
// Header pieces
// ---------------------------------------------------------------------------

export type ContactEntry = { key: string; icon: ReactNode; node: ReactNode };

export function contactEntries(ctx: RenderContext): ContactEntry[] {
  const b = ctx.doc.basics;
  const out: ContactEntry[] = [];
  const icon = (C: typeof MailIcon) => (ctx.theme.showIcons ? <C className="cv-icon" aria-hidden /> : null);
  if (b.phone.trim()) {
    const phone = formatIsraeliPhone(b.phone);
    out.push({ key: "phone", icon: icon(PhoneIcon), node: <LinkText value={phone} /> });
  }
  if (b.email.trim()) out.push({ key: "email", icon: icon(MailIcon), node: <LinkText value={b.email.trim()} /> });
  if (b.city.trim()) out.push({ key: "city", icon: icon(MapPinIcon), node: <Field text={b.city} ctx={ctx} /> });
  for (const l of b.links) {
    if (!l.url.trim()) continue;
    const isWeb = /linkedin|github|gitlab|behance|portfolio/i.test(l.url) ? Link2Icon : GlobeIcon;
    out.push({ key: `link-${l.id}`, icon: icon(isWeb), node: <LinkText value={l.url.trim()} /> });
  }
  const extraIcons: Record<string, typeof MailIcon> = { idNumber: IdCardIcon, birthDate: CalendarIcon, drivingLicense: CarIcon };
  for (const x of b.extras) {
    if (!x.visible || !x.value.trim()) continue;
    const label = extraLabel(x.kind, x.label, ctx.lang);
    out.push({
      key: `extra-${x.id}`,
      icon: icon(extraIcons[x.kind] ?? UserIcon),
      node: (
        <span>
          {label && <span className="cv-contact-label">{runs(label, ctx.dir)}: </span>}
          <Field text={x.value} ctx={ctx} />
        </span>
      ),
    });
  }
  return out;
}

export function Contacts({ ctx, layout = "inline" }: { ctx: RenderContext; layout?: "inline" | "stack" }) {
  const items = contactEntries(ctx);
  if (!items.length) return null;
  return (
    <ul className={`cv-contacts cv-contacts--${layout}`}>
      {items.map((c) => (
        <li key={c.key} className="cv-contact">
          {c.icon}
          {c.node}
          <WordGap />
        </li>
      ))}
    </ul>
  );
}

export function Photo({ ctx, className }: { ctx: RenderContext; className?: string }) {
  const p = ctx.doc.basics.photo;
  if (!p || !ctx.theme.showPhoto || !ctx.meta.supportsPhoto) return null;
  return (
    <div className={`cv-photo cv-photo--${p.shape} ${className ?? ""}`}>
      {/* eslint-disable-next-line @next/next/no-img-element -- data URL, rendered identically in the PDF */}
      <img
        src={p.dataUrl}
        alt=""
        style={{
          transform: `translate(${p.crop.x}%, ${p.crop.y}%) scale(${p.crop.zoom})`,
        }}
      />
    </div>
  );
}

export function NameBlock({ ctx }: { ctx: RenderContext }) {
  const b = ctx.doc.basics;
  return (
    <>
      {b.name.trim() && (
        <h1 className="cv-name">
          <Field text={b.name} ctx={ctx} />
        </h1>
      )}
      {b.headline.trim() && (
        <p className="cv-headline">
          <Field text={b.headline} ctx={ctx} />
        </p>
      )}
    </>
  );
}
