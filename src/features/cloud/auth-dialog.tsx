"use client";

import { useId, useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { LoaderIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { getSupabase } from "@/lib/cloud";
import { cn } from "@/lib/utils";

type Mode = "signIn" | "signUp" | "reset";

/** Email and password sign-in, account creation and password reset (Supabase Auth). */
export function AuthDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const t = useTranslations("account");
  const [mode, setMode] = useState<Mode>("signIn");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: "error" | "info"; text: string } | null>(null);
  const id = useId();

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const sb = getSupabase();
    if (!sb) return;
    setBusy(true);
    setMessage(null);
    try {
      if (mode === "signIn") {
        const { error } = await sb.auth.signInWithPassword({ email, password });
        if (error) throw error;
        toast.success(t("signedIn"));
        onOpenChange(false);
      } else if (mode === "signUp") {
        const { data, error } = await sb.auth.signUp({ email, password, options: { emailRedirectTo: window.location.origin + "/dashboard" } });
        if (error) throw error;
        // With "Confirm email" on, there is no session until the link in the email is opened.
        if (data.session) {
          toast.success(t("accountCreated"));
          onOpenChange(false);
        } else setMessage({ kind: "info", text: t("checkEmail", { email }) });
      } else {
        const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin + "/dashboard?reset=1" });
        if (error) throw error;
        setMessage({ kind: "info", text: t("resetSent", { email }) });
      }
    } catch (err) {
      const msg = (err as Error).message ?? "";
      setMessage({ kind: "error", text: /invalid login credentials/i.test(msg) ? t("wrongPassword") : /rate limit/i.test(msg) ? t("rateLimited") : msg });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        onOpenChange(o);
        if (!o) setMessage(null);
      }}
    >
      <DialogContent className="sm:max-w-md" data-testid="auth-dialog">
        <DialogHeader>
          <DialogTitle>{t(`title.${mode}`)}</DialogTitle>
          <DialogDescription>{t("why")}</DialogDescription>
        </DialogHeader>
        {mode !== "reset" && (
          <div role="tablist" className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1">
            {(["signIn", "signUp"] as const).map((m) => (
              <button
                key={m}
                role="tab"
                aria-selected={mode === m}
                onClick={() => {
                  setMode(m);
                  setMessage(null);
                }}
                className={cn("rounded-md py-1.5 text-sm font-medium text-muted-foreground", mode === m && "bg-background text-foreground shadow-xs")}
              >
                {t(`tab.${m}`)}
              </button>
            ))}
          </div>
        )}
        <form className="grid gap-3" onSubmit={submit}>
          <div className="grid gap-1.5">
            <Label htmlFor={`${id}-email`}>{t("email")}</Label>
            <Input id={`${id}-email`} type="email" dir="ltr" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} data-testid="auth-email" />
          </div>
          {mode !== "reset" && (
            <div className="grid gap-1.5">
              <Label htmlFor={`${id}-password`}>{t("password")}</Label>
              <Input
                id={`${id}-password`}
                type="password"
                dir="ltr"
                autoComplete={mode === "signUp" ? "new-password" : "current-password"}
                required
                minLength={mode === "signUp" ? 8 : undefined}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                data-testid="auth-password"
              />
              {mode === "signUp" && <p className="text-xs text-muted-foreground">{t("passwordHint")}</p>}
            </div>
          )}
          {message && (
            <p role={message.kind === "error" ? "alert" : "status"} className={cn("rounded-lg p-2.5 text-sm", message.kind === "error" ? "bg-destructive/10 text-destructive" : "bg-muted")}>
              {message.text}
            </p>
          )}
          <Button type="submit" disabled={busy} data-testid="auth-submit">
            {busy && <LoaderIcon className="animate-spin" />}
            {t(`submit.${mode}`)}
          </Button>
          <button
            type="button"
            className="justify-self-start text-sm text-primary underline-offset-4 hover:underline"
            onClick={() => {
              setMode(mode === "reset" ? "signIn" : "reset");
              setMessage(null);
            }}
          >
            {mode === "reset" ? t("backToSignIn") : t("forgot")}
          </button>
        </form>
        <p className="text-xs text-muted-foreground">{t("privacy")}</p>
      </DialogContent>
    </Dialog>
  );
}
