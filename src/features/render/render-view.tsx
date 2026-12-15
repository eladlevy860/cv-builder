"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { migrateDocument } from "@/core/migrations";
import { createSampleLetter, resolveLetter } from "@/core/letter";
import type { AnyDocument, CoverLetterDocument, CvDocument } from "@/core/model/schema";
import { createSampleCv } from "@/core/samples";
import { documentTitle } from "@/core/export/title";
import { getStorage } from "@/core/storage";
import { applyTemplate } from "@/templates/apply";
import { PagedDocument } from "@/templates/paginator";
import { PAGE_SIZES } from "@/templates/theme-vars";

declare global {
  interface Window {
    __CV_DOC__?: unknown;
    __RENDER_DONE__?: boolean;
    __RENDER_PAGES__?: number;
  }
}

/**
 * Where the document comes from:
 * - `window.__CV_DOC__` — injected by the Chromium PDF renderer;
 * - `?id=<docId>` — read from this browser's storage (print fallback);
 * - `?sample=he|en&template=<id>` — sample data (visual tests);
 *   add `&letter=1` for the sample cover letter in that template.
 *
 * Letters are shown with their linked CV's design and header.
 */
type RenderDoc = CvDocument | CoverLetterDocument;

async function withLinkedCv(doc: AnyDocument): Promise<RenderDoc> {
  if (doc.type !== "coverLetter" || !doc.linkedCvId) return doc;
  const cv = await getStorage().getDocument(doc.linkedCvId);
  return resolveLetter(doc, cv?.type === "cv" ? cv : null);
}

async function loadDoc(): Promise<RenderDoc | null> {
  // Injected by the PDF renderer, already resolved by the client.
  if (window.__CV_DOC__) return migrateDocument(window.__CV_DOC__);
  const params = new URLSearchParams(window.location.search);
  const id = params.get("id");
  if (id) {
    const doc = await getStorage().getDocument(id);
    return doc ? withLinkedCv(doc) : null;
  }
  const sample = params.get("sample");
  if (sample === "he" || sample === "en") {
    const cv = createSampleCv(sample);
    applyTemplate(cv, params.get("template") ?? "classic", true);
    return params.get("letter") === "1" ? resolveLetter(createSampleLetter(sample, cv), cv) : cv;
  }
  return null;
}

export function RenderView() {
  const [state, setState] = useState<{ doc: RenderDoc | null } | null>(null);
  const [pages, setPages] = useState(0);

  useEffect(() => {
    loadDoc().then(
      (doc) => setState({ doc }),
      () => setState({ doc: null }),
    );
  }, []);

  const title = useRef("");
  useEffect(() => {
    if (state?.doc) document.title = title.current = documentTitle(state.doc);
  }, [state]);

  const onReady = useCallback(() => {
    if (window.__RENDER_DONE__) return;
    // Again here: Next.js may set the app's own title after the effect above.
    if (title.current) document.title = title.current;
    window.__RENDER_DONE__ = true;
    if (new URLSearchParams(window.location.search).get("print") === "1") {
      // Let the browser paint the final layout before opening the dialog.
      requestAnimationFrame(() => setTimeout(() => window.print(), 50));
    }
  }, []);
  const onPageCount = useCallback((n: number) => {
    window.__RENDER_PAGES__ = n;
    setPages(n);
  }, []);

  if (!state) return null;
  if (!state.doc) return <p style={{ padding: 24 }}>Document not found.</p>;
  const size = PAGE_SIZES[state.doc.theme.pageSize];
  return (
    <div className="render-root" data-pages={pages}>
      {/* @page must match the document's page size so printing is 1:1. */}
      <style>{`@page { size: ${size.width}mm ${size.height}mm; margin: 0; }
html, body { background: #fff !important; margin: 0; }
.render-root .cv-pages { gap: 0; }
@media screen { .render-root { background: #e5e7eb; min-height: 100vh; padding: 16px 0; } .render-root .cv-pages { gap: 16px; } }`}</style>
      <PagedDocument doc={state.doc} onPageCount={onPageCount} onReady={onReady} />
    </div>
  );
}
