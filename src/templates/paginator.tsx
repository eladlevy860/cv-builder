"use client";

import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { getTemplateMeta } from "./meta";
import { getTemplate } from "./registry";
import { themeStyle } from "./theme-vars";
import type { Block, RenderContext, TemplateDefinition } from "./types";
import { letterAsCv } from "@/core/letter";
import type { CoverLetterDocument, CvDocument } from "@/core/model/schema";
import { letterBlocks } from "./letter";

export type PagePlan = { main: string[][]; side: string[][]; stats: LayoutStats };

export type LayoutStats = {
  pages: number;
  /** How full the last page is (0–1, the fuller column for two-column templates). */
  lastPageFill: number;
  /** A block is taller than a page and is cut off. */
  clipped: boolean;
};

/** Small tolerance for sub-pixel rounding. */
const EPS = 0.5;

/**
 * Packs blocks into pages. Headings (`keepWithNext`) move to the next page
 * when their first item would not fit after them. A block taller than a
 * whole page is placed on its own page (and clipped) rather than looping.
 */
export function packBlocks(
  blocks: Array<Pick<Block, "key" | "keepWithNext">>,
  heights: Map<string, number>,
  capFirst: number,
  capRest: number,
): string[][] {
  const pages: string[][] = [[]];
  let remaining = capFirst;
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i];
    const h = heights.get(b.key) ?? 0;
    let need = h;
    if (b.keepWithNext && i + 1 < blocks.length) need += heights.get(blocks[i + 1].key) ?? 0;
    const page = pages[pages.length - 1];
    if (need > remaining + EPS && page.length > 0) {
      pages.push([]);
      remaining = capRest;
    }
    pages[pages.length - 1].push(b.key);
    remaining -= h;
  }
  return pages;
}

/** Fill of the last page and whether any block is taller than a page. */
export function planStats(
  regions: Array<{ pages: string[][]; capFirst: number; capRest: number }>,
  heights: Map<string, number>,
): LayoutStats {
  const pages = Math.max(1, ...regions.map((r) => r.pages.length));
  let lastPageFill = 0;
  let clipped = false;
  for (const r of regions) {
    r.pages.forEach((keys, i) => {
      const cap = i === 0 ? r.capFirst : r.capRest;
      const used = keys.reduce((sum, k) => sum + (heights.get(k) ?? 0), 0);
      if (cap > 0 && used > cap + EPS) clipped = true;
      if (i === pages - 1 && cap > 0) lastPageFill = Math.max(lastPageFill, Math.min(1, used / cap));
    });
  }
  return { pages, lastPageFill: Math.round(lastPageFill * 100) / 100, clipped };
}

function samePlan(a: PagePlan | null, b: PagePlan): boolean {
  return !!a && JSON.stringify(a) === JSON.stringify(b);
}

function BlockWrap({ block }: { block: Block }) {
  return (
    <div className="cv-block" data-block-key={block.key} data-section-id={block.sectionId} data-item-id={block.itemId}>
      {block.node}
    </div>
  );
}

function PageShell({
  ctx,
  template,
  children,
  measure,
  pageIndex,
  extraClass = "",
}: {
  ctx: RenderContext;
  template: TemplateDefinition;
  children: ReactNode;
  measure?: string;
  pageIndex?: number;
  extraClass?: string;
}) {
  return (
    <div
      className={`cv-page ${template.className} cv-hs-${ctx.theme.headingStyle} ${ctx.theme.showIcons ? "" : "cv-no-icons"} ${extraClass}`}
      dir={ctx.dir}
      lang={ctx.lang}
      style={themeStyle(ctx.theme)}
      data-measure={measure}
      data-page={pageIndex}
    >
      {children}
    </div>
  );
}

function useFontsVersion(): number {
  const [v, setV] = useState(0);
  useEffect(() => {
    if (typeof document === "undefined" || !document.fonts) return;
    let alive = true;
    const bump = () => alive && setV((x) => x + 1);
    document.fonts.ready.then(bump);
    document.fonts.addEventListener("loadingdone", bump);
    return () => {
      alive = false;
      document.fonts.removeEventListener("loadingdone", bump);
    };
  }, []);
  return v;
}

export function makeContext(doc: CvDocument): RenderContext {
  return {
    doc,
    theme: doc.theme,
    lang: doc.language,
    dir: doc.language === "he" ? "rtl" : "ltr",
    meta: getTemplateMeta(doc.templateId),
  };
}

/**
 * Renders a CV as real, fixed-size pages. The same component is used by the
 * editor preview, the print view and the Chromium PDF renderer, so they
 * always agree on page breaks.
 */
export function PagedDocument({
  doc: input,
  onPageCount,
  onStats,
  onReady,
  pageGap,
  renderPage,
}: {
  /** A CV, or a cover letter (rendered in its template's frame with the letter as content). */
  doc: CvDocument | CoverLetterDocument;
  onPageCount?: (n: number) => void;
  /** Called whenever the measured layout changes. */
  onStats?: (stats: LayoutStats) => void;
  /** Called after the first pagination with loaded fonts. */
  onReady?: () => void;
  pageGap?: string;
  /** Optional wrapper around each page (e.g. page labels in the preview). */
  renderPage?: (page: ReactNode, index: number, count: number) => ReactNode;
}) {
  const doc = useMemo(() => (input.type === "coverLetter" ? letterAsCv(input) : input), [input]);
  const template = getTemplate(doc.templateId);
  const ctx = useMemo(() => makeContext(doc), [doc]);
  const layout = useMemo(() => {
    const base = template.build(ctx);
    return input.type === "coverLetter" ? { ...base, main: letterBlocks(input, ctx) } : base;
  }, [template, ctx, input]);
  const extraClass = `${input.type === "coverLetter" ? "cv-letter" : ""} ${layout.side.length === 0 ? "cv-no-side" : ""}`;
  const fontsVersion = useFontsVersion();
  const measureRef = useRef<HTMLDivElement>(null);
  const [plan, setPlan] = useState<PagePlan | null>(null);

  useLayoutEffect(() => {
    const root = measureRef.current;
    if (!root) return;
    const capacity = (variant: string, region: string) =>
      root.querySelector<HTMLElement>(`[data-measure="${variant}"] [data-region="${region}"]`)?.getBoundingClientRect().height ?? 0;
    const heights = new Map<string, number>();
    root.querySelectorAll<HTMLElement>('[data-measure="blocks"] [data-block-key]').forEach((el) => {
      heights.set(el.dataset.blockKey!, el.getBoundingClientRect().height);
    });
    const caps = {
      main: [capacity("first", "main"), capacity("rest", "main")] as const,
      side: [capacity("first", "side"), capacity("rest", "side")] as const,
    };
    const main = packBlocks(layout.main, heights, ...caps.main);
    const side = layout.side.length ? packBlocks(layout.side, heights, ...caps.side) : [];
    const stats = planStats(
      [
        { pages: main, capFirst: caps.main[0], capRest: caps.main[1] },
        { pages: side, capFirst: caps.side[0], capRest: caps.side[1] },
      ],
      heights,
    );
    const next: PagePlan = { main, side, stats };
    setPlan((prev) => (samePlan(prev, next) ? prev : next));
  }, [layout, fontsVersion]);

  const pageCount = Math.max(plan?.main.length ?? 1, plan?.side.length ?? 0, 1);

  useEffect(() => {
    onPageCount?.(pageCount);
  }, [pageCount, onPageCount]);

  useEffect(() => {
    if (plan) onStats?.(plan.stats);
  }, [plan, onStats]);

  useEffect(() => {
    if (plan && fontsVersion > 0) onReady?.();
  }, [plan, fontsVersion, onReady]);

  // Map planned keys back to blocks. Blocks that are new since the last
  // measurement go on the last page until the layout effect re-packs
  // (which happens before paint).
  const pagesFor = (blocks: Block[], planned: string[][] | undefined): Block[][] => {
    const byKey = new Map(blocks.map((b) => [b.key, b]));
    const pages: Block[][] = (planned ?? [blocks.map((b) => b.key)]).map((keys) =>
      keys.map((k) => byKey.get(k)).filter((b): b is Block => !!b),
    );
    const placed = new Set(pages.flat().map((b) => b.key));
    const extra = blocks.filter((b) => !placed.has(b.key));
    if (extra.length) pages[pages.length - 1] = [...(pages[pages.length - 1] ?? []), ...extra];
    return pages;
  };
  const mainPages = pagesFor(layout.main, plan?.main);
  const sidePages = layout.side.length ? pagesFor(layout.side, plan?.side) : [];
  const count = Math.max(mainPages.length, sidePages.length, 1);
  const { Frame } = template;

  return (
    <>
      <div ref={measureRef} className="cv-measure" aria-hidden inert>
        <PageShell ctx={ctx} template={template} measure="first" extraClass={extraClass}>
          <Frame ctx={ctx} pageIndex={0} header={layout.header} main={null} side={null} />
        </PageShell>
        <PageShell ctx={ctx} template={template} measure="rest" extraClass={extraClass}>
          <Frame ctx={ctx} pageIndex={1} header={null} main={null} side={null} />
        </PageShell>
        <PageShell ctx={ctx} template={template} measure="blocks" extraClass={extraClass}>
          <Frame
            ctx={ctx}
            pageIndex={0}
            header={layout.header}
            main={layout.main.map((b) => (
              <BlockWrap key={b.key} block={b} />
            ))}
            side={layout.side.map((b) => (
              <BlockWrap key={b.key} block={b} />
            ))}
          />
        </PageShell>
      </div>
      <div className="cv-pages" style={pageGap ? { gap: pageGap } : undefined}>
        {Array.from({ length: count }, (_, i) => {
          const page = (
            <PageShell key={i} ctx={ctx} template={template} pageIndex={i} extraClass={extraClass}>
              <Frame
                ctx={ctx}
                pageIndex={i}
                header={i === 0 ? layout.header : null}
                main={(mainPages[i] ?? []).map((b) => (
                  <BlockWrap key={b.key} block={b} />
                ))}
                side={(sidePages[i] ?? []).map((b) => (
                  <BlockWrap key={b.key} block={b} />
                ))}
              />
            </PageShell>
          );
          return <Fragment key={i}>{renderPage ? renderPage(page, i, count) : page}</Fragment>;
        })}
      </div>
    </>
  );
}
