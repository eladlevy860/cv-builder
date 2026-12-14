"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { DownloadIcon, LoaderIcon, PrinterIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { migrateDocument } from "@/core/migrations";
import type { CoverLetterDocument, CvDocument } from "@/core/model/schema";
import { downloadPdf, PdfServerUnavailable } from "@/features/export/export";
import { fetchShare } from "@/features/cloud/supabase-remote";
import { getSupabase } from "@/lib/cloud";
import { PagedDocument } from "@/templates/paginator";
import { PAGE_SIZES } from "@/templates/theme-vars";

const MM_TO_PX = 96 / 25.4;
type State = { status: "loading" } | { status: "missing" } | { status: "ready"; doc: CvDocument | CoverLetterDocument };

export function ShareView({ token }: { token: string }) {
  const t = useTranslations("share");
  const [state, setState] = useState<State>({ status: "loading" });
  const [zoom, setZoom] = useState(1);
  const [busy, setBusy] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const sb = getSupabase();
    if (!sb) {
      queueMicrotask(() => setState({ status: "missing" }));
      return;
    }
    let alive = true;
    fetchShare(sb, token)
      .then((raw) => {
        if (!alive) return;
        if (!raw) return setState({ status: "missing" });
        setState({ status: "ready", doc: migrateDocument(raw) });
      })
      .catch(() => alive && setState({ status: "missing" }));
    return () => {
      alive = false;
    };
  }, [token]);

  const doc = state.status === "ready" ? state.doc : null;
  const pageWidth = doc ? PAGE_SIZES[doc.theme.pageSize].width * MM_TO_PX : 794;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setZoom(Math.min(1, (el.clientWidth - 32) / pageWidth)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [pageWidth, doc]);

  useEffect(() => {
    if (doc) document.title = doc.basics.name.trim() || doc.title;
  }, [doc]);

  const pdf = useCallback(async () => {
    if (!doc) return;
    setBusy(true);
    try {
      await downloadPdf(doc);
    } catch (e) {
      if (e instanceof PdfServerUnavailable) window.print();
      else toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }, [doc]);

  if (state.status === "loading") {
    return (
      <p className="flex items-center justify-center gap-2 p-16 text-muted-foreground">
        <LoaderIcon className="size-4 animate-spin" aria-hidden />
        {t("loading")}
      </p>
    );
  }
  if (state.status === "missing" || !doc) {
    return (
      <div className="mx-auto max-w-md p-16 text-center" data-testid="share-missing">
        <h1 className="text-lg font-semibold">{t("missingTitle")}</h1>
        <p className="mt-2 text-muted-foreground">{t("missingBody")}</p>
      </div>
    );
  }
  const size = PAGE_SIZES[doc.theme.pageSize];
  return (
    <div className="min-h-dvh bg-muted/60" data-testid="share-view">
      <style>{`@page { size: ${size.width}mm ${size.height}mm; margin: 0; }
@media print { html, body { background: #fff !important; } .share-bar { display: none !important; } .share-pages { padding: 0 !important; } .share-pages .cv-pages { gap: 0 !important; } .share-page { zoom: 1 !important; box-shadow: none !important; } }`}</style>
      <div className="share-bar sticky top-0 z-10 flex flex-wrap items-center gap-2 border-b bg-background/90 px-4 py-2 backdrop-blur">
        <span className="me-auto truncate font-medium">
          <bdi>{doc.basics.name || doc.title}</bdi>
        </span>
        <Button size="sm" onClick={() => void pdf()} disabled={busy} data-testid="share-download">
          {busy ? <LoaderIcon className="animate-spin" /> : <DownloadIcon />}
          {t("download")}
        </Button>
        <Button size="sm" variant="outline" onClick={() => window.print()}>
          <PrinterIcon />
          {t("print")}
        </Button>
      </div>
      <div ref={ref} className="share-pages mx-auto w-full max-w-5xl px-4 py-6">
        <div className="mx-auto w-fit">
          <PagedDocument
            doc={doc}
            renderPage={(page) => (
              <div className="share-page overflow-hidden rounded-[2px] shadow-paper" style={{ zoom }}>
                {page}
              </div>
            )}
          />
        </div>
      </div>
    </div>
  );
}
