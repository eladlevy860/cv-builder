"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { AlertTriangleIcon, CheckIcon, LoaderIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { DEFAULT_SECTION_TITLES } from "@/core/i18n-doc/labels";
import { parseCvLines, type ImportReport } from "@/core/import/parse-cv";
import type { CvDocument, Language } from "@/core/model/schema";
import { getStorage } from "@/core/storage";
import { applyTemplate } from "@/templates/apply";
import { TEMPLATES } from "@/templates/meta";
import { extractLines, NoTextError, UnsupportedFileError } from "./extract";

export const CV_FILE_ACCEPT = ".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document";

export function isCvFile(file: File): boolean {
  return /\.(pdf|docx)$/i.test(file.name);
}

type State = { status: "reading" } | { status: "ready"; doc: CvDocument; report: ImportReport } | { status: "error"; message: string };

/**
 * Imports a CV from a PDF or Word file: reads the text in the browser,
 * shows what was recognized, and creates a new CV in the chosen template.
 */
export function ImportCvDialog({ file, onClose, defaultTemplate = "classic" }: { file: File | null; onClose: () => void; defaultTemplate?: string }) {
  const t = useTranslations("importCv");
  const tc = useTranslations("common");
  const ts = useTranslations("sections");
  const ui = useLocale() === "he" ? "he" : "en";
  const router = useRouter();
  const [state, setState] = useState<State>({ status: "reading" });
  const [template, setTemplate] = useState(defaultTemplate);
  const [language, setLanguage] = useState<Language | null>(null);
  const [lastFile, setLastFile] = useState<File | null>(null);
  if (file !== lastFile) {
    setLastFile(file);
    setState({ status: "reading" });
    setLanguage(null);
    setTemplate(defaultTemplate);
  }

  useEffect(() => {
    if (!file) return;
    let alive = true;
    extractLines(file)
      .then((lines) => {
        const title = file.name.replace(/\.(pdf|docx)$/i, "");
        const result = parseCvLines(lines, { title });
        if (alive) setState({ status: "ready", ...result });
      })
      .catch((e: unknown) => {
        if (!alive) return;
        const message = e instanceof UnsupportedFileError ? t("unsupported") : e instanceof NoTextError ? t("noText") : t("failed", { message: (e as Error).message });
        setState({ status: "error", message });
      });
    return () => {
      alive = false;
    };
  }, [file, t]);

  async function create() {
    if (state.status !== "ready") return;
    const doc = structuredClone(state.doc);
    if (language && language !== doc.language) doc.language = language;
    applyTemplate(doc, template, true);
    await getStorage().putDocument(doc);
    toast.success(t("created"));
    onClose();
    router.push(`/editor/${doc.id}`);
  }

  const lang = state.status === "ready" ? (language ?? state.report.language) : ui;

  return (
    <Dialog open={!!file} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg" data-testid="import-cv-dialog">
        <DialogHeader>
          <DialogTitle>{t("title")}</DialogTitle>
          <DialogDescription>
            <bdi>{file?.name}</bdi>
          </DialogDescription>
        </DialogHeader>

        {state.status === "reading" && (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <LoaderIcon className="size-4 animate-spin" aria-hidden />
            {t("reading")}
          </p>
        )}
        {state.status === "error" && (
          <p role="alert" className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive" data-testid="import-cv-error">
            {state.message}
          </p>
        )}
        {state.status === "ready" && (
          <div className="grid gap-4" data-testid="import-cv-review">
            <p className="text-sm">{t("found")}</p>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 rounded-lg border bg-card p-3 text-sm">
              <dt className="text-muted-foreground">{t("name")}</dt>
              <dd data-testid="import-cv-name">
                <bdi>{state.doc.basics.name || "—"}</bdi>
              </dd>
              <dt className="text-muted-foreground">{t("contacts")}</dt>
              <dd className="min-w-0 truncate" dir="ltr">
                {[state.doc.basics.email, state.doc.basics.phone].filter(Boolean).join(" · ") || "—"}
              </dd>
            </dl>
            <ul className="grid gap-1 text-sm" aria-label={t("sections")} data-testid="import-cv-sections">
              {state.report.sections.map((s, i) => (
                <li key={i} className="flex items-center gap-2">
                  <CheckIcon className="size-4 shrink-0 text-emerald-600" aria-hidden />
                  <bdi className="flex-1 truncate">{s.type === "custom" ? s.title : ts(`types.${s.type}`)}</bdi>
                  {s.type !== "summary" && <span className="text-xs text-muted-foreground">{t("items", { count: s.items })}</span>}
                </li>
              ))}
            </ul>
            {state.report.unplaced > 0 && (
              <p className="flex items-start gap-2 rounded-lg bg-amber-50 p-2.5 text-sm text-amber-800 dark:bg-amber-950/40 dark:text-amber-300" data-testid="import-cv-unplaced">
                <AlertTriangleIcon className="mt-0.5 size-4 shrink-0" aria-hidden />
                {t("unplaced", { count: state.report.unplaced, title: DEFAULT_SECTION_TITLES[lang].custom })}
              </p>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label htmlFor="import-lang">{t("language")}</Label>
                <NativeSelect id="import-lang" value={lang} onChange={(e) => setLanguage(e.target.value as Language)}>
                  <option value="he">{tc("hebrew")}</option>
                  <option value="en">{tc("english")}</option>
                </NativeSelect>
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="import-template">{t("template")}</Label>
                <NativeSelect id="import-template" value={template} onChange={(e) => setTemplate(e.target.value)} data-testid="import-cv-template">
                  {TEMPLATES.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name[ui]}
                    </option>
                  ))}
                </NativeSelect>
              </div>
            </div>
            <p className="text-xs text-muted-foreground">{t("checkHint")}</p>
          </div>
        )}

        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            {tc("cancel")}
          </Button>
          <Button onClick={() => void create()} disabled={state.status !== "ready"} data-testid="import-cv-create">
            {t("create")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
