"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { getStorage } from "@/core/storage";
import { shareDocument, syncOnce, type RemoteStore } from "@/core/sync/engine";
import { configureCloud, getSupabase } from "@/lib/cloud";
import type { CloudConfig } from "@/lib/cloud-config";
import { supabaseRemote } from "./supabase-remote";

export type SyncStatus = "idle" | "syncing" | "error" | "offline";

export type CloudState = {
  /** The app was built with a cloud backend. */
  configured: boolean;
  /** Still reading the saved session. */
  loading: boolean;
  user: { id: string; email: string } | null;
  status: SyncStatus;
  lastSync: number | null;
  error: string | null;
  syncNow: () => Promise<void>;
  /** Signs out; `removeLocal` also clears this browser's copy (for shared computers). */
  signOut: (removeLocal: boolean) => Promise<void>;
  /** Creates (or returns) the share link for a document. */
  share: (documentId: string) => Promise<string>;
  unshare: (documentId: string) => Promise<void>;
  sharedDocuments: () => Promise<Map<string, string>>;
  /** Opened from a password-reset email: the user should choose a new password. */
  recovering: boolean;
  setNewPassword: (password: string) => Promise<void>;
  cancelRecovery: () => void;
};

const CloudContext = createContext<CloudState | null>(null);

const DEBOUNCE = 2500;
const INTERVAL = 120_000;

export function CloudProvider({ config, children }: { config: CloudConfig | null; children: ReactNode }) {
  // Configure before any child renders (the account menu, the share page).
  configureCloud(config);
  const cloudConfigured = !!config;
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(cloudConfigured);
  const [status, setStatus] = useState<SyncStatus>("idle");
  const [lastSync, setLastSync] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [recovering, setRecovering] = useState(false);
  const running = useRef(false);
  const again = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const user = session?.user ? { id: session.user.id, email: session.user.email ?? "" } : null;
  const userId = user?.id ?? null;

  const remote = useMemo<RemoteStore | null>(() => {
    const sb = getSupabase();
    return sb && userId ? supabaseRemote(sb, userId) : null;
  }, [userId]);

  useEffect(() => {
    const sb = getSupabase();
    if (!sb) return;
    let alive = true;
    void sb.auth.getSession().then(({ data }) => {
      if (!alive) return;
      setSession(data.session);
      setLoading(false);
    });
    const { data } = sb.auth.onAuthStateChange((event, s) => {
      setSession(s);
      if (event === "PASSWORD_RECOVERY") setRecovering(true);
    });
    return () => {
      alive = false;
      data.subscription.unsubscribe();
    };
  }, []);

  const run = useCallback(async () => {
    if (!remote || !userId) return;
    if (running.current) {
      again.current = true;
      return;
    }
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      setStatus("offline");
      return;
    }
    running.current = true;
    setStatus("syncing");
    try {
      do {
        again.current = false;
        await syncOnce(getStorage(), remote, userId);
      } while (again.current);
      setStatus("idle");
      setError(null);
      setLastSync(Date.now());
    } catch (e) {
      console.error("[sync]", e);
      setStatus("error");
      setError((e as Error).message ?? String(e));
    } finally {
      running.current = false;
    }
  }, [remote, userId]);

  // Sync when signed in, a little after local changes, on focus, when back online, and every few minutes.
  useEffect(() => {
    if (!remote) return;
    const schedule = () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => void run(), DEBOUNCE);
    };
    const storage = getStorage();
    const first = setTimeout(() => void run(), 0);
    const unsubDocs = storage.watchDocuments(schedule);
    const unsubApps = storage.watchApplications(schedule);
    const onFocus = () => schedule();
    window.addEventListener("focus", onFocus);
    window.addEventListener("online", onFocus);
    const interval = setInterval(() => void run(), INTERVAL);
    return () => {
      unsubDocs();
      unsubApps();
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("online", onFocus);
      clearInterval(interval);
      clearTimeout(first);
      if (timer.current) clearTimeout(timer.current);
    };
  }, [remote, run]);

  const signOut = useCallback(
    async (removeLocal: boolean) => {
      const sb = getSupabase();
      if (!sb) return;
      // Upload the latest changes before leaving (errors are already reported by run).
      await run();
      await sb.auth.signOut();
      if (removeLocal) await getStorage().clearAll();
      setLastSync(null);
      setStatus("idle");
    },
    [run],
  );

  const share = useCallback(
    async (documentId: string) => {
      if (!remote) throw new Error("Not signed in");
      await run();
      return shareDocument(getStorage(), remote, documentId);
    },
    [remote, run],
  );

  const unshare = useCallback(
    async (documentId: string) => {
      if (!remote) throw new Error("Not signed in");
      await remote.deleteShare(documentId);
    },
    [remote],
  );

  const sharedDocuments = useCallback(async () => {
    if (!remote) return new Map<string, string>();
    return new Map((await remote.listShares()).map((s) => [s.documentId, s.token]));
  }, [remote]);

  const setNewPassword = useCallback(async (password: string) => {
    const sb = getSupabase();
    if (!sb) return;
    const { error: e } = await sb.auth.updateUser({ password });
    if (e) throw e;
    setRecovering(false);
  }, []);

  const value: CloudState = {
    configured: cloudConfigured,
    loading,
    user,
    status,
    lastSync,
    error,
    syncNow: run,
    signOut,
    share,
    unshare,
    sharedDocuments,
    recovering,
    setNewPassword,
    cancelRecovery: () => setRecovering(false),
  };
  return <CloudContext.Provider value={value}>{children}</CloudContext.Provider>;
}

export function useCloud(): CloudState {
  const ctx = useContext(CloudContext);
  if (!ctx) throw new Error("useCloud outside CloudProvider");
  return ctx;
}
