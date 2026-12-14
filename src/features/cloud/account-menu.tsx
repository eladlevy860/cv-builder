"use client";

import { useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { CloudIcon, CloudOffIcon, LoaderIcon, LogOutIcon, RefreshCwIcon, TriangleAlertIcon, UserIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { relativeTime } from "@/lib/relative-time";
import { AuthDialog } from "./auth-dialog";
import { NewPasswordDialog } from "./new-password-dialog";
import { useCloud } from "./cloud-provider";

/** Header control: "Sign in" when signed out; the account and sync status when signed in. Hidden without a cloud backend. */
export function AccountMenu() {
  const t = useTranslations("account");
  const locale = useLocale();
  const cloud = useCloud();
  const [authOpen, setAuthOpen] = useState(false);
  const [, tick] = useState(0);
  // Refresh "synced 2 minutes ago" now and then.
  useEffect(() => {
    const i = setInterval(() => tick((x) => x + 1), 30_000);
    return () => clearInterval(i);
  }, []);

  if (!cloud.configured || cloud.loading) return null;
  if (!cloud.user) {
    return (
      <>
        <Button variant="outline" size="sm" onClick={() => setAuthOpen(true)} data-testid="sign-in">
          <UserIcon />
          {t("signIn")}
        </Button>
        <AuthDialog open={authOpen} onOpenChange={setAuthOpen} />
      </>
    );
  }

  const Icon = cloud.status === "syncing" ? LoaderIcon : cloud.status === "error" ? TriangleAlertIcon : cloud.status === "offline" ? CloudOffIcon : CloudIcon;
  const statusText =
    cloud.status === "syncing"
      ? t("status.syncing")
      : cloud.status === "error"
        ? t("status.error")
        : cloud.status === "offline"
          ? t("status.offline")
          : cloud.lastSync
            ? t("status.synced", { when: relativeTime(new Date(cloud.lastSync).toISOString(), locale) ?? t("justNow") })
            : t("status.idle");

  return (
    <>
      <NewPasswordDialog />
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="sm" aria-label={t("menu", { email: cloud.user.email })} data-testid="account-menu" data-sync-status={cloud.status}>
            <Icon className={cloud.status === "syncing" ? "animate-spin" : cloud.status === "error" ? "text-destructive" : undefined} />
            <span className="hidden max-w-40 truncate sm:inline" dir="ltr">
              {cloud.user.email}
            </span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-72">
          <DropdownMenuLabel className="grid gap-0.5">
            <span className="truncate" dir="ltr">
              {cloud.user.email}
            </span>
            <span className="text-xs font-normal text-muted-foreground" role="status">
              {statusText}
            </span>
            {cloud.status === "error" && cloud.error && <span className="text-xs font-normal break-words text-destructive">{cloud.error}</span>}
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => void cloud.syncNow()} data-testid="sync-now">
            <RefreshCwIcon />
            {t("syncNow")}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => void cloud.signOut(false)} data-testid="sign-out">
            <LogOutIcon className="rtl:-scale-x-100" />
            {t("signOut")}
          </DropdownMenuItem>
          <DropdownMenuItem variant="destructive" onSelect={() => void cloud.signOut(true)}>
            <LogOutIcon className="text-destructive rtl:-scale-x-100" />
            <span className="grid">
              <span>{t("signOutClear")}</span>
              <span className="text-xs text-muted-foreground">{t("signOutClearHint")}</span>
            </span>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}
