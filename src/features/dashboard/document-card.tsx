"use client";

import { useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import {
  CopyIcon,
  DownloadIcon,
  EllipsisVerticalIcon,
  FileJsonIcon,
  FileTextIcon,
  FileTypeIcon,
  LanguagesIcon,
  Link2Icon,
  MailPlusIcon,
  PencilIcon,
  PrinterIcon,
  SquareArrowOutUpRightIcon,
  Trash2Icon,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { otherLanguage } from "@/core/model/operations";
import { resolveLetter } from "@/core/letter";
import type { AnyDocument, CvDocument } from "@/core/model/schema";
import { getTemplateMeta } from "@/templates/meta";
import { relativeTime } from "@/lib/relative-time";
import { useExport } from "@/features/export/use-export";
import { docActions } from "./actions";
import { DeleteDialog } from "./delete-dialog";
import { CvThumbnail } from "@/features/thumbnail/cv-thumbnail";
import { useRouter } from "next/navigation";
import { createLetterFor } from "./new-letter-dialog";
import { ShareDialog } from "@/features/cloud/share-dialog";
import { useCloud } from "@/features/cloud/cloud-provider";
import { RenameDialog } from "./rename-dialog";

export function DocumentCard({ doc, linkedCv }: { doc: AnyDocument; linkedCv?: CvDocument | null }) {
  const router = useRouter();
  const t = useTranslations();
  const locale = useLocale();
  const exporter = useExport();
  const [renameOpen, setRenameOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const cloud = useCloud();
  const meta = getTemplateMeta(doc.templateId);
  const href = `/editor/${doc.id}`;
  const title = doc.title || t("card.untitled");
  const when = relativeTime(doc.updatedAt, locale) ?? t("time.justNow");
  const target = otherLanguage(doc.language);
  const targetName = target === "he" ? t("common.hebrew") : t("common.english");

  async function run(fn: () => Promise<unknown>, success?: string) {
    try {
      await fn();
      if (success) toast.success(success);
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  return (
    <article
      className="group relative flex w-full min-w-0 flex-col overflow-hidden rounded-xl border bg-card shadow-xs transition-shadow focus-within:ring-[3px] focus-within:ring-ring/40 hover:shadow-md"
      data-testid="doc-card"
      data-doc-id={doc.id}
    >
      {/* Not a link: the page has links of its own (email, LinkedIn); the title link covers the whole card. */}
      <div className="bg-muted/60 p-4" aria-hidden>
        <CvThumbnail doc={doc.type === "cv" ? doc : resolveLetter(doc, linkedCv)} className="rounded-sm shadow-paper" />
      </div>
      <div className="mt-auto flex items-start gap-2 border-t p-3">
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-medium">
            <Link href={href} className="bidi-plain rounded-sm outline-none after:absolute after:inset-0 after:content-['']" data-testid="doc-title">
              {title}
            </Link>
          </h3>
          <div className="mt-1 flex min-w-0 items-center gap-1.5 whitespace-nowrap text-xs text-muted-foreground">
            <Badge className="shrink-0" variant={doc.language === "he" ? "secondary" : "outline"} lang={doc.language} data-testid="lang-badge">
              {doc.language === "he" ? t("common.langBadgeHe") : t("common.langBadgeEn")}
            </Badge>
            {doc.type === "coverLetter" && linkedCv ? (
              <span className="min-w-0 truncate">
                {t.rich("card.forCv", { title: linkedCv.title, bdi: (c) => <bdi>{c}</bdi> })}
              </span>
            ) : (
              <span className="min-w-0 truncate">{meta.name[locale === "he" ? "he" : "en"]}</span>
            )}
            <span aria-hidden>·</span>
            <time dateTime={doc.updatedAt} className="shrink-0">{t("card.edited", { when })}</time>
          </div>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" className="relative z-10 shrink-0" aria-label={t("card.menu", { title })} data-testid="doc-menu">
              <EllipsisVerticalIcon />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuItem asChild>
              <Link href={href}>
                <SquareArrowOutUpRightIcon className="rtl:-scale-x-100" />
                {t("card.open")}
              </Link>
            </DropdownMenuItem>
            <DropdownMenuItem onSelect={() => run(() => docActions.duplicate(doc, locale === "he" ? "he" : "en"), t("card.duplicated"))}>
              <CopyIcon />
              {t("card.duplicate")}
            </DropdownMenuItem>
            <DropdownMenuItem
              onSelect={() => run(() => docActions.cloneToOtherLanguage(doc), t("card.cloned", { language: targetName }))}
            >
              <LanguagesIcon />
              {t("card.cloneOther", { language: targetName })}
            </DropdownMenuItem>
            {doc.type === "cv" && (
              <DropdownMenuItem
                onSelect={() =>
                  void run(async () => {
                    const id = await createLetterFor(doc, doc.language);
                    router.push(`/editor/${id}`);
                  })
                }
                data-testid="write-letter"
              >
                <MailPlusIcon />
                {t("card.writeLetter")}
              </DropdownMenuItem>
            )}
            {doc.type === "coverLetter" && linkedCv && (
              <DropdownMenuItem asChild>
                <Link href={`/editor/${linkedCv.id}`}>
                  <SquareArrowOutUpRightIcon className="rtl:-scale-x-100" />
                  {t("card.openLinkedCv")}
                </Link>
              </DropdownMenuItem>
            )}
            {cloud.configured && (
              <DropdownMenuItem onSelect={() => setShareOpen(true)} data-testid="share-link">
                <Link2Icon />
                {t("card.share")}
              </DropdownMenuItem>
            )}
            <DropdownMenuItem onSelect={() => setRenameOpen(true)}>
              <PencilIcon />
              {t("card.rename")}
            </DropdownMenuItem>
            <DropdownMenuSub>
              <DropdownMenuSubTrigger>
                <DownloadIcon className="text-muted-foreground" />
                {t("card.download")}
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent>
                <DropdownMenuItem onSelect={() => void exporter.pdf(doc)}>
                  <FileTextIcon />
                  {t("card.downloadPdf")}
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => void exporter.docx(doc)}>
                  <FileTypeIcon />
                  {t("card.downloadDocx")}
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => void exporter.print(doc)}>
                  <PrinterIcon />
                  {t("editor.print")}
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={() => run(() => docActions.downloadJson(doc))}>
                  <FileJsonIcon />
                  {t("card.downloadJson")}
                </DropdownMenuItem>
              </DropdownMenuSubContent>
            </DropdownMenuSub>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={() => setDeleteOpen(true)}>
              <Trash2Icon className="text-destructive" />
              {t("card.delete")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <RenameDialog
        open={renameOpen}
        onOpenChange={setRenameOpen}
        initial={doc.title}
        onSubmit={(v) => run(() => docActions.rename(doc, v), t("card.renamed"))}
      />
      {cloud.configured && <ShareDialog documentId={doc.id} title={title} open={shareOpen} onOpenChange={setShareOpen} />}
      <DeleteDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={title}
        onConfirm={() => run(() => docActions.remove(doc), t("card.deleted"))}
      />
    </article>
  );
}
