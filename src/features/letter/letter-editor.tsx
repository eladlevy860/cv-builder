"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import {
  ArrowLeftIcon,
  DownloadIcon,
  FileJsonIcon,
  FileTextIcon,
  FileTypeIcon,
  Link2Icon,
  MaximizeIcon,
  PrinterIcon,
  Redo2Icon,
  Undo2Icon,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { linkLetter, resolveLetter } from "@/core/letter";
import { richTextToPlain } from "@/core/model/richtext";
import type { CoverLetterDocument, CvDocument } from "@/core/model/schema";
import { applyTemplate } from "@/templates/apply";
import { TEMPLATES } from "@/templates/meta";
import { PagedDocument } from "@/templates/paginator";
import { PAGE_SIZES } from "@/templates/theme-vars";
import { docActions } from "@/features/dashboard/actions";
import { useExport } from "@/features/export/use-export";
import { ShareDialog } from "@/features/cloud/share-dialog";
import { useCloud } from "@/features/cloud/cloud-provider";
import { DocLangContext, TextField } from "@/features/editor/form/fields";
import { RichTextEditor } from "@/features/editor/form/rich-text-editor";
import { HistoryDialog } from "@/features/editor/history-dialog";
import { useLetterStore, type DocumentStore } from "@/features/editor/store";
import { SaveStatus } from "@/features/editor/topbar";
import { saveSnapshot, useAutosave } from "@/features/editor/use-autosave";
import { useDocuments } from "@/lib/use-documents";
import { cn } from "@/lib/utils";

const store = useLetterStore as unknown as DocumentStore;
const MM_TO_PX = 96 / 25.4;

type Letter = CoverLetterDocument["letter"];

function update(recipe: (d: CoverLetterDocument) => void, coalesce?: string) {
  useLetterStore.getState().update((d) => recipe(d as CoverLetterDocument), coalesce ? { coalesce } : undefined);
}
const setLetter = <K extends keyof Letter>(key: K, value: Letter[K]) => update((d) => void (d.letter[key] = value), `letter.${key}`);

/** All CVs, and the one this letter is linked to (live: CV edits show up in the letter). */
function useCvs(linkedCvId: string | null) {
  const { docs, status } = useDocuments();
  const cvs = useMemo(() => docs.filter((d): d is CvDocument => d.type === "cv"), [docs]);
  const linked = linkedCvId ? (cvs.find((c) => c.id === linkedCvId) ?? null) : null;
  return { cvs, linked, loading: status === "loading" };
}

function Card({ title, children, testId }: { title: string; children: React.ReactNode; testId?: string }) {
  return (
    <section className="grid gap-3 rounded-xl border bg-card p-4" data-testid={testId}>
      <h2 className="text-sm font-semibold">{title}</h2>
      {children}
    </section>
  );
}

function LinkedCvCard({ doc, cvs, linked, loading }: { doc: CoverLetterDocument; cvs: CvDocument[]; linked: CvDocument | null; loading: boolean }) {
  const t = useTranslations("letter");
  const tc = useTranslations("common");
  const ui = useLocale() === "he" ? "he" : "en";
  const missing = !!doc.linkedCvId && !linked && !loading;
  const b = doc.basics;
  const setBasics = (key: "name" | "headline" | "email" | "phone" | "city", value: string) => update((d) => void (d.basics[key] = value), `basics.${key}`);

  return (
    <Card title={t("linkedCv")} testId="letter-link-card">
      <div className="grid gap-1.5">
        <Label htmlFor="linked-cv">{t("linkedCvLabel")}</Label>
        <NativeSelect
          id="linked-cv"
          value={doc.linkedCvId ?? ""}
          onChange={(e) => {
            const cv = cvs.find((c) => c.id === e.target.value) ?? null;
            const next = linkLetter(useLetterStore.getState().doc!, cv);
            update((d) => {
              d.linkedCvId = next.linkedCvId;
              d.templateId = next.templateId;
              d.theme = next.theme;
              d.basics = next.basics;
              d.letter.signature = next.letter.signature;
            });
          }}
          data-testid="letter-linked-cv"
        >
          <option value="">{t("notLinked")}</option>
          {cvs.map((cv) => (
            <option key={cv.id} value={cv.id}>
              {cv.title} · {cv.language === "he" ? tc("langBadgeHe") : tc("langBadgeEn")}
            </option>
          ))}
        </NativeSelect>
      </div>
      {linked && (
        <div className="flex items-start gap-2 rounded-lg bg-muted/60 p-2.5 text-sm">
          <Link2Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
          <p className="flex-1">{t("linkedNote")}</p>
          <Button asChild variant="outline" size="sm" className="h-7 shrink-0 px-2">
            <Link href={`/editor/${linked.id}`}>{t("openCv")}</Link>
          </Button>
        </div>
      )}
      {missing && <p className="rounded-lg bg-amber-50 p-2.5 text-sm text-amber-800 dark:bg-amber-950/40 dark:text-amber-300">{t("linkedMissing")}</p>}
      {!linked && (
        <div className="grid gap-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="letter-template">{t("template")}</Label>
              <NativeSelect
                id="letter-template"
                value={doc.templateId}
                onChange={(e) => update((d) => applyTemplate(d, e.target.value))}
                data-testid="letter-template"
              >
                {TEMPLATES.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name[ui]}
                  </option>
                ))}
              </NativeSelect>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="letter-accent">{t("accent")}</Label>
              <Input
                id="letter-accent"
                type="color"
                value={doc.theme.accentColor}
                onChange={(e) => update((d) => void (d.theme.accentColor = e.target.value), "theme.accentColor")}
                className="h-9 w-20 cursor-pointer p-1"
              />
            </div>
          </div>
          <p className="text-xs text-muted-foreground">{t("headerHint")}</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <TextField label={t("name")} value={b.name} onChange={(v) => setBasics("name", v)} testId="letter-name" />
            <TextField label={t("headline")} value={b.headline} onChange={(v) => setBasics("headline", v)} />
            <TextField label={t("email")} value={b.email} onChange={(v) => setBasics("email", v)} ltr type="email" />
            <TextField label={t("phone")} value={b.phone} onChange={(v) => setBasics("phone", v)} ltr type="tel" />
            <TextField label={t("city")} value={b.city} onChange={(v) => setBasics("city", v)} />
          </div>
        </div>
      )}
    </Card>
  );
}

function LetterForm({ doc, cvs, linked, loading }: { doc: CoverLetterDocument; cvs: CvDocument[]; linked: CvDocument | null; loading: boolean }) {
  const t = useTranslations("letter");
  const l = doc.letter;
  const words = useMemo(() => richTextToPlain(l.body, "").split(/\s+/).filter((w) => /[\p{L}\d]/u.test(w)).length, [l.body]);

  return (
    <div className="grid gap-4 p-4">
      <LinkedCvCard doc={doc} cvs={cvs} linked={linked} loading={loading} />
      <Card title={t("recipient")}>
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField label={t("recipientName")} value={l.recipientName} onChange={(v) => setLetter("recipientName", v)} testId="letter-recipient" />
          <TextField label={t("recipientRole")} value={l.recipientRole} onChange={(v) => setLetter("recipientRole", v)} />
          <TextField label={t("company")} value={l.company} onChange={(v) => setLetter("company", v)} testId="letter-company" />
          <TextField label={t("companyAddress")} value={l.companyAddress} onChange={(v) => setLetter("companyAddress", v)} />
        </div>
      </Card>
      <Card title={t("letter")}>
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField label={t("date")} hint={t("dateHint")} value={l.date} onChange={(v) => setLetter("date", v)} type="date" ltr testId="letter-date" />
          <TextField label={t("subject")} hint={t("subjectHint")} value={l.subject} onChange={(v) => setLetter("subject", v)} testId="letter-subject" />
        </div>
        <TextField label={t("opening")} value={l.opening} onChange={(v) => setLetter("opening", v)} testId="letter-opening" />
        <RichTextEditor
          label={t("body")}
          value={l.body}
          onChange={(v) => setLetter("body", v)}
          minHeight="14rem"
          testId="letter-body"
          footer={
            <p className={cn("text-xs", words > 450 ? "text-amber-700 dark:text-amber-400" : "text-muted-foreground")} data-testid="letter-words">
              {t("words", { count: words })}
            </p>
          }
        />
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField label={t("closing")} value={l.closing} onChange={(v) => setLetter("closing", v)} testId="letter-closing" />
          <TextField label={t("signature")} value={l.signature} onChange={(v) => setLetter("signature", v)} testId="letter-signature" />
        </div>
      </Card>
      <Card title={t("tipsTitle")}>
        <ul className="grid list-disc gap-1 ps-5 text-sm text-muted-foreground">
          {[0, 1, 2, 3].map((i) => (
            <li key={i}>{t(`tips.${i}` as "tips.0")}</li>
          ))}
        </ul>
      </Card>
    </div>
  );
}

function LetterPreview({ doc }: { doc: CoverLetterDocument }) {
  const t = useTranslations("editor");
  const [pages, setPages] = useState(1);
  const [fit, setFit] = useState(0.75);
  const ref = useRef<HTMLDivElement>(null);
  const pageWidthPx = PAGE_SIZES[doc.theme.pageSize].width * MM_TO_PX;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setFit(Math.max(0.3, Math.min(1.25, (el.clientWidth - 48) / pageWidthPx))));
    ro.observe(el);
    return () => ro.disconnect();
  }, [pageWidthPx]);
  const onPageCount = useCallback((n: number) => setPages(n), []);
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center gap-2 border-b px-3 py-2 text-sm">
        <span className="font-medium" data-testid="page-count">
          {t("pages", { count: pages })}
        </span>
        <span className="ms-auto flex items-center gap-1 text-muted-foreground">
          <MaximizeIcon className="size-4" aria-hidden />
          {Math.round(fit * 100)}%
        </span>
      </div>
      <div ref={ref} className="min-h-0 flex-1 overflow-auto bg-muted/60 px-6 py-6" data-testid="preview">
        <div className="mx-auto w-fit">
          <PagedDocument
            doc={doc}
            onPageCount={onPageCount}
            renderPage={(page, i, count) => (
              <div data-testid="preview-page">
                <div className="overflow-hidden rounded-[2px] shadow-paper" style={{ zoom: fit }}>
                  {page}
                </div>
                <div className="mt-2 text-center text-xs text-muted-foreground">{t("pageLabel", { n: i + 1, count })}</div>
              </div>
            )}
          />
        </div>
      </div>
    </div>
  );
}

export function LetterEditor() {
  const t = useTranslations("editor");
  const tl = useTranslations("letter");
  const tc = useTranslations("common");
  const doc = useLetterStore((s) => s.doc!);
  const cloud = useCloud();
  const [shareOpen, setShareOpen] = useState(false);
  const canUndo = useLetterStore((s) => s.past.length > 0);
  const canRedo = useLetterStore((s) => s.future.length > 0);
  const flush = useAutosave(store);
  const exporter = useExport();
  const { cvs, linked, loading } = useCvs(doc.linkedCvId);
  const resolved = useMemo(() => resolveLetter(doc, linked), [doc, linked]);
  const [tab, setTab] = useState<"edit" | "preview">("edit");

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (!(e.ctrlKey || e.metaKey)) return;
      const key = e.key.toLowerCase();
      const s = useLetterStore.getState();
      if (key === "z" && !e.shiftKey) {
        e.preventDefault();
        s.undo();
      } else if ((key === "z" && e.shiftKey) || key === "y") {
        e.preventDefault();
        s.redo();
      } else if (key === "p") {
        e.preventDefault();
        void exporter.print(s.doc!, flush);
      } else if (key === "s") {
        e.preventDefault();
        void flush().then(async () => {
          await saveSnapshot(null, false, store);
          toast.success(t("versionSaved"));
        });
      }
    }
    window.addEventListener("keydown", onKey, { capture: true });
    return () => window.removeEventListener("keydown", onKey, { capture: true });
  }, [exporter, flush, t]);

  return (
    <DocLangContext.Provider value={doc.language}>
      <div className="flex h-[calc(100dvh-3.5rem)] min-h-0 flex-col" data-testid="letter-editor">
        <div className="flex flex-wrap items-center gap-2 border-b bg-background px-3 py-2">
          <Button asChild variant="ghost" size="icon-sm" aria-label={t("back")} title={t("back")}>
            <Link href="/dashboard?tab=letters">
              <ArrowLeftIcon className="rtl:-scale-x-100" />
            </Link>
          </Button>
          <label className="sr-only" htmlFor="doc-title">
            {t("titleLabel")}
          </label>
          <Input
            id="doc-title"
            value={doc.title}
            onChange={(e) => update((d) => void (d.title = e.target.value), "title")}
            className="h-8 w-44 border-transparent bg-transparent font-medium shadow-none hover:border-input focus-visible:border-ring sm:w-64"
            data-testid="doc-title-input"
          />
          <Badge variant={doc.language === "he" ? "secondary" : "outline"}>{doc.language === "he" ? tc("langBadgeHe") : tc("langBadgeEn")}</Badge>
          <SaveStatus store={store} />
          <div className="ms-auto flex items-center gap-1">
            <Button variant="ghost" size="icon-sm" onClick={() => useLetterStore.getState().undo()} disabled={!canUndo} aria-label={t("undo")} title={`${t("undo")} (Ctrl+Z)`} data-testid="undo">
              <Undo2Icon className="rtl:-scale-x-100" />
            </Button>
            <Button variant="ghost" size="icon-sm" onClick={() => useLetterStore.getState().redo()} disabled={!canRedo} aria-label={t("redo")} title={`${t("redo")} (Ctrl+Shift+Z)`} data-testid="redo">
              <Redo2Icon className="rtl:-scale-x-100" />
            </Button>
            <HistoryDialog store={store} />
            <span className="mx-1 h-5 w-px bg-border" aria-hidden />
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button size="sm" data-testid="download-menu">
                  <DownloadIcon />
                  <span className="hidden md:inline">{t("download")}</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
                <DropdownMenuItem onSelect={() => void flush().then(() => exporter.pdf(useLetterStore.getState().doc!))} data-testid="download-pdf">
                  <FileTextIcon />
                  {t("downloadPdf")}
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => void flush().then(() => exporter.docx(useLetterStore.getState().doc!))} data-testid="download-docx">
                  <FileTypeIcon />
                  {tl("downloadDocx")}
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => void exporter.print(useLetterStore.getState().doc!, flush)} data-testid="print">
                  <PrinterIcon />
                  <span className="flex-1">{t("print")}</span>
                  <span className="text-xs text-muted-foreground">Ctrl+P</span>
                </DropdownMenuItem>
                {cloud.configured && (
              <>
                <DropdownMenuSeparator />
                <DropdownMenuItem onSelect={() => void flush().then(() => setShareOpen(true))} data-testid="editor-share">
                  <Link2Icon />
                  {tc("shareLink")}
                </DropdownMenuItem>
              </>
            )}
            <DropdownMenuItem onSelect={() => void docActions.downloadJson(useLetterStore.getState().doc!)}>
                  <FileJsonIcon />
                  {t("downloadJson")}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
        <div role="tablist" aria-label={t("tabEdit")} className="flex border-b lg:hidden">
          {(["edit", "preview"] as const).map((k) => (
            <button
              key={k}
              role="tab"
              aria-selected={tab === k}
              onClick={() => setTab(k)}
              className={cn("flex-1 py-2 text-sm font-medium text-muted-foreground", tab === k && "border-b-2 border-primary text-foreground")}
            >
              {k === "edit" ? t("tabEdit") : t("tabPreview")}
            </button>
          ))}
        </div>
        <div className="grid min-h-0 flex-1 lg:grid-cols-[minmax(400px,540px)_minmax(0,1fr)]">
          <section aria-label={tl("formRegion")} className={cn("min-h-0 overflow-y-auto border-e bg-background", tab !== "edit" && "hidden lg:block")}>
            <LetterForm doc={doc} cvs={cvs} linked={linked} loading={loading} />
          </section>
          <section aria-label={t("previewRegion")} className={cn("min-h-0 min-w-0", tab !== "preview" && "hidden lg:block")}>
            <LetterPreview doc={resolved} />
          </section>
        </div>
      </div>
      {cloud.configured && <ShareDialog documentId={doc.id} title={doc.title} open={shareOpen} onOpenChange={setShareOpen} />}
    </DocLangContext.Provider>
  );
}
