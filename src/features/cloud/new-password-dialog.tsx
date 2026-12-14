"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useCloud } from "./cloud-provider";

/** Shown after opening a password-reset link: choose a new password. */
export function NewPasswordDialog() {
  const t = useTranslations("account");
  const cloud = useCloud();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <Dialog open={cloud.recovering} onOpenChange={(o) => !o && cloud.cancelRecovery()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{t("newPasswordTitle")}</DialogTitle>
        </DialogHeader>
        <form
          className="grid gap-3"
          onSubmit={async (e) => {
            e.preventDefault();
            setBusy(true);
            try {
              await cloud.setNewPassword(password);
              toast.success(t("passwordChanged"));
            } catch (err) {
              toast.error((err as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          <Label htmlFor="new-password">{t("password")}</Label>
          <Input id="new-password" type="password" dir="ltr" autoComplete="new-password" minLength={8} required value={password} onChange={(e) => setPassword(e.target.value)} />
          <p className="text-xs text-muted-foreground">{t("passwordHint")}</p>
          <Button type="submit" disabled={busy}>
            {t("savePassword")}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
