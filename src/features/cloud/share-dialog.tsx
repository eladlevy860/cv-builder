"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { CopyIcon, ExternalLinkIcon, Link2Icon, LoaderIcon, Link2OffIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { AuthDialog } from "./auth-dialog";
import { useCloud } from "./cloud-provider";

export const shareUrl = (token: string) => `${window.location.origin}/share/${token}`;

/**
 * Public read-only link to one document. The link shows the document as it
 * is now and follows later edits (refreshed on each sync); "Stop sharing"
 * makes it stop working.
 */
export function ShareDialog({ documentId, title, open, onOpenChange }: { documentId: string; title: string; open: boolean; onOpenChange: (o: boolean) => void }) {
  const t = useTranslations("share");
  const tc = useTranslations("common");
  const cloud = useCloud();
  const [token, setToken] = useState<string | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "busy">("loading");
  const [authOpen, setAuthOpen] = useState(false);
  const signedIn = !!cloud.user;
  const { sharedDocuments } = cloud;

  useEffect(() => {
    if (!open || !signedIn) return;
    let alive = true;
    sharedDocuments()
      .then((m) => {
        if (!alive) return;
        setToken(m.get(documentId) ?? null);
        setState("ready");
      })
      .catch((e: Error) => {
        if (!alive) return;
        toast.error(e.message);
        setState("ready");
      });
    return () => {
      alive = false;
    };
  }, [open, signedIn, documentId, sharedDocuments]);

  async function create() {
    setState("busy");
    try {
      setToken(await cloud.share(documentId));
      toast.success(t("created"));
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setState("ready");
    }
  }

  async function stop() {
    setState("busy");
    try {
      await cloud.unshare(documentId);
      setToken(null);
      toast.success(t("stopped"));
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setState("ready");
    }
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-lg" data-testid="share-dialog">
          <DialogHeader>
            <DialogTitle>{t("title")}</DialogTitle>
            <DialogDescription>
              <bdi>{title}</bdi>
            </DialogDescription>
          </DialogHeader>
          {!cloud.configured ? (
            <p className="text-sm text-muted-foreground">{t("notConfigured")}</p>
          ) : !signedIn ? (
            <div className="grid gap-3">
              <p className="text-sm text-muted-foreground">{t("signInFirst")}</p>
              <Button className="justify-self-start" onClick={() => setAuthOpen(true)}>
                {t("signIn")}
              </Button>
            </div>
          ) : state === "loading" ? (
            <LoaderIcon className="size-5 animate-spin text-muted-foreground" aria-label={tc("loading")} />
          ) : token ? (
            <div className="grid gap-3">
              <div className="flex gap-2">
                <Input readOnly dir="ltr" value={shareUrl(token)} onFocus={(e) => e.currentTarget.select()} aria-label={t("link")} data-testid="share-url" />
                <Button
                  variant="outline"
                  onClick={() => {
                    void navigator.clipboard?.writeText(shareUrl(token)).then(() => toast.success(t("copied")), () => undefined);
                  }}
                >
                  <CopyIcon />
                  {t("copy")}
                </Button>
              </div>
              <p className="text-sm text-muted-foreground">{t("liveHint")}</p>
              <p className="text-sm text-amber-800 dark:text-amber-300">{t("privacyHint")}</p>
            </div>
          ) : (
            <div className="grid gap-3">
              <p className="text-sm text-muted-foreground">{t("explain")}</p>
              <p className="text-sm text-amber-800 dark:text-amber-300">{t("privacyHint")}</p>
            </div>
          )}
          {signedIn && state !== "loading" && (
            <DialogFooter className="sm:justify-between">
              {token ? (
                <>
                  <Button variant="ghost" className="text-destructive" onClick={() => void stop()} disabled={state === "busy"} data-testid="share-stop">
                    <Link2OffIcon />
                    {t("stop")}
                  </Button>
                  <Button asChild variant="outline">
                    <a href={shareUrl(token)} target="_blank" rel="noopener noreferrer">
                      <ExternalLinkIcon className="rtl:-scale-x-100" />
                      {t("open")}
                    </a>
                  </Button>
                </>
              ) : (
                <Button onClick={() => void create()} disabled={state === "busy"} data-testid="share-create">
                  {state === "busy" ? <LoaderIcon className="animate-spin" /> : <Link2Icon />}
                  {t("create")}
                </Button>
              )}
            </DialogFooter>
          )}
        </DialogContent>
      </Dialog>
      <AuthDialog open={authOpen} onOpenChange={setAuthOpen} />
    </>
  );
}
