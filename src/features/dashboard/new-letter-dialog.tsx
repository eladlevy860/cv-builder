"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { linkLetter } from "@/core/letter";
import { createCoverLetter } from "@/core/model/factory";
import type { CvDocument, Language } from "@/core/model/schema";
import { getStorage } from "@/core/storage";

/** Creates a cover letter, linked to a CV by default, and opens it. */
export async function createLetterFor(cv: CvDocument | null, language: Language): Promise<string> {
  const letter = linkLetter(createCoverLetter({ language }), cv);
  await getStorage().putDocument(letter);
  return letter.id;
}

export function NewLetterDialog({
  open,
  onOpenChange,
  cvs,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  cvs: CvDocument[];
}) {
  const t = useTranslations("letter");
  const tc = useTranslations("common");
  const ui: Language = useLocale() === "he" ? "he" : "en";
  const router = useRouter();
  const [cvId, setCvId] = useState<string>("");
  const [language, setLanguage] = useState<Language | "">("");
  const cv = cvs.find((c) => c.id === (cvId || cvs[0]?.id)) ?? null;
  const chosenCv = cvId === "none" ? null : cv;
  const lang: Language = language || chosenCv?.language || ui;
  const [busy, setBusy] = useState(false);

  async function create() {
    setBusy(true);
    try {
      const id = await createLetterFor(chosenCv, lang);
      toast.success(t("created"));
      onOpenChange(false);
      router.push(`/editor/${id}`);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent data-testid="new-letter-dialog">
        <DialogHeader>
          <DialogTitle>{t("newTitle")}</DialogTitle>
          <DialogDescription>{t("newBody")}</DialogDescription>
        </DialogHeader>
        <div className="grid gap-4">
          <div className="grid gap-1.5">
            <Label htmlFor="new-letter-cv">{t("linkedCvLabel")}</Label>
            <NativeSelect id="new-letter-cv" value={cvId || cv?.id || "none"} onChange={(e) => setCvId(e.target.value)} data-testid="new-letter-cv">
              {cvs.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title} · {c.language === "he" ? tc("langBadgeHe") : tc("langBadgeEn")}
                </option>
              ))}
              <option value="none">{t("notLinked")}</option>
            </NativeSelect>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="new-letter-lang">{t("language")}</Label>
            <NativeSelect id="new-letter-lang" value={lang} onChange={(e) => setLanguage(e.target.value as Language)} data-testid="new-letter-lang">
              <option value="he">{tc("hebrew")}</option>
              <option value="en">{tc("english")}</option>
            </NativeSelect>
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {tc("cancel")}
          </Button>
          <Button onClick={() => void create()} disabled={busy} data-testid="new-letter-create">
            {tc("create")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
