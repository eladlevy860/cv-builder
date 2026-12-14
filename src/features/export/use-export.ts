"use client";

import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { resolveLetter } from "@/core/letter";
import type { AnyDocument, CoverLetterDocument, CvDocument } from "@/core/model/schema";
import { getStorage } from "@/core/storage";
import { downloadDocx, downloadPdf, openPrintView, PdfServerUnavailable } from "./export";

/** A letter takes its linked CV's design and header; a CV is exported as is. */
export async function exportable(doc: AnyDocument): Promise<CvDocument | CoverLetterDocument> {
  if (doc.type !== "coverLetter" || !doc.linkedCvId) return doc;
  const cv = await getStorage().getDocument(doc.linkedCvId);
  return resolveLetter(doc, cv?.type === "cv" ? cv : null);
}

/** Export actions with localized progress/error toasts. */
export function useExport() {
  const t = useTranslations("editor");

  async function print(doc: AnyDocument, beforeOpen?: () => Promise<unknown>) {
    const ok = await openPrintView(doc.id, beforeOpen);
    if (!ok) toast.error(t("printBlocked"));
  }

  async function pdf(doc: AnyDocument) {
    const id = toast.loading(t("pdfPreparing"));
    try {
      await downloadPdf(await exportable(doc));
      toast.success(t("pdfReady"), { id });
    } catch (e) {
      if (e instanceof PdfServerUnavailable) {
        // Opening a window needs a user gesture, so offer a button.
        toast.info(t("pdfFallback"), { id, duration: 12000, action: { label: t("print"), onClick: () => void print(doc) } });
      } else {
        toast.error(t("pdfFailed", { message: (e as Error).message }), { id });
      }
    }
  }

  async function docx(doc: AnyDocument) {
    try {
      await downloadDocx(await exportable(doc));
      toast.success(t("docxReady"), doc.type === "cv" ? { description: t("docxHint") } : undefined);
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  return { pdf, docx, print };
}
