import { resolveLetter } from "../letter";
import { migrateDocument } from "../migrations";
import { newId, nowIso } from "../model/factory";
import { applicationSchema, type AnyDocument, type JobApplication } from "../model/schema";
import type { StorageAdapter, SyncKind } from "../storage/adapter";
import { planSync, type SideState } from "./plan";

/**
 * Cloud sync. The browser's storage stays the source the app works from;
 * a sync pass merges it with the user's cloud copy:
 * - records that changed on one side are copied to the other, the newer
 *   change winning; deletions travel as tombstones;
 * - when both sides changed the same document since the last sync, the
 *   losing version is saved in the document's version history, so nothing
 *   is lost;
 * - shared documents have their public copy refreshed.
 *
 * The cloud side is behind `RemoteStore` (Supabase in the app, an
 * in-memory fake in tests).
 */

export type RemoteRow = { id: string; updatedAt: string; deleted: boolean; data: unknown };
export type RemoteShare = { token: string; documentId: string };

export interface RemoteStore {
  list(kind: SyncKind): Promise<RemoteRow[]>;
  push(kind: SyncKind, rows: RemoteRow[]): Promise<void>;
  listShares(): Promise<RemoteShare[]>;
  putShare(share: RemoteShare & { data: unknown }): Promise<void>;
  deleteShare(documentId: string): Promise<void>;
}

export type SyncResult = { pushed: number; pulled: number; conflicts: number; shares: number };

const CHUNK = 20;
const baseKey = (account: string, kind: SyncKind) => `sync:base:${account}:${kind}`;
const shareHashKey = (token: string) => `sync:share:${token}`;

export const CONFLICT_LABELS = {
  he: { local: "לפני סנכרון (הגרסה במכשיר הזה)", remote: "גרסה ממכשיר אחר" },
  en: { local: "Before sync (this device's version)", remote: "Version from another device" },
} as const;

type LocalRecord = { id: string; updatedAt: string };

function parseRemote(kind: SyncKind, row: RemoteRow): AnyDocument | JobApplication | null {
  try {
    if (kind === "documents") {
      const doc = migrateDocument(row.data);
      return doc.id === row.id ? doc : null;
    }
    const app = applicationSchema.parse(row.data);
    return app.id === row.id ? app : null;
  } catch {
    return null;
  }
}

async function syncKind(storage: StorageAdapter, remote: RemoteStore, account: string, kind: SyncKind, result: SyncResult) {
  const records: LocalRecord[] = kind === "documents" ? await storage.listDocuments() : await storage.listApplications();
  const byId = new Map(records.map((r) => [r.id, r]));
  const tombstones = await storage.listTombstones(kind);

  const local = new Map<string, SideState>();
  for (const [id, deletedAt] of tombstones) local.set(id, { updatedAt: deletedAt, deleted: true });
  // A record that exists again (re-imported) counts over an older deletion.
  for (const r of records) {
    const t = tombstones.get(r.id);
    if (!t || Date.parse(r.updatedAt) >= Date.parse(t)) local.set(r.id, { updatedAt: r.updatedAt, deleted: false });
  }

  const remoteRows = await remote.list(kind);
  const remoteById = new Map(remoteRows.map((r) => [r.id, r]));
  const remoteState = new Map(remoteRows.map((r) => [r.id, { updatedAt: r.updatedAt, deleted: r.deleted }]));
  const base = new Map(Object.entries((await storage.getSetting<Record<string, string>>(baseKey(account, kind))) ?? {}));
  const plan = planSync(local, remoteState, base);
  const conflicts = new Set(plan.conflicts);
  result.conflicts += conflicts.size;

  // Download
  for (const p of plan.pull) {
    const row = remoteById.get(p.id)!;
    const mine = byId.get(p.id);
    if (kind === "documents" && conflicts.has(p.id) && mine) {
      const doc = mine as AnyDocument;
      await storage.putSnapshot({ id: newId(), docId: doc.id, name: CONFLICT_LABELS[doc.language].local, auto: false, createdAt: nowIso(), data: doc });
    }
    if (p.deleted) {
      if (mine && kind === "documents") await storage.deleteDocument(p.id, { tombstone: false });
      if (mine && kind === "applications") await storage.deleteApplication(p.id, { tombstone: false });
      result.pulled++;
      continue;
    }
    const value = parseRemote(kind, row);
    if (!value) continue; // unreadable: leave both sides as they are
    if (kind === "documents") await storage.putDocument(value as AnyDocument);
    else await storage.putApplication(value as JobApplication);
    result.pulled++;
  }

  // Upload
  const rows: RemoteRow[] = [];
  for (const p of plan.push) {
    if (p.deleted) {
      rows.push({ id: p.id, updatedAt: tombstones.get(p.id)!, deleted: true, data: null });
      continue;
    }
    const mine = byId.get(p.id)!;
    if (kind === "documents" && conflicts.has(p.id)) {
      // Keep the other device's version in this document's history.
      const theirs = parseRemote(kind, remoteById.get(p.id)!) as AnyDocument | null;
      if (theirs) await storage.putSnapshot({ id: newId(), docId: p.id, name: CONFLICT_LABELS[theirs.language].remote, auto: false, createdAt: nowIso(), data: theirs });
    }
    rows.push({ id: p.id, updatedAt: mine.updatedAt, deleted: false, data: mine });
  }
  for (let i = 0; i < rows.length; i += CHUNK) await remote.push(kind, rows.slice(i, i + CHUNK));
  result.pushed += rows.length;

  // Forget deletions the cloud now has (or never needed).
  const done = [...plan.settledTombstones, ...plan.push.filter((p) => p.deleted).map((p) => p.id), ...plan.pull.filter((p) => p.deleted).map((p) => p.id)];
  if (done.length) await storage.clearTombstones(kind, done);

  // Remember what is in sync now.
  const nextBase: Record<string, string> = {};
  for (const [id, r] of remoteState) nextBase[id] = r.updatedAt;
  for (const r of rows) nextBase[r.id] = r.updatedAt;
  await storage.setSetting(baseKey(account, kind), nextBase);
}

function hash(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 0x01000193);
  return `${(h >>> 0).toString(36)}:${s.length}`;
}

/** The document as a share shows it (a letter with its linked CV's design and header). */
export async function shareableDocument(storage: StorageAdapter, id: string): Promise<AnyDocument | null> {
  const doc = await storage.getDocument(id);
  if (!doc) return null;
  if (doc.type === "coverLetter" && doc.linkedCvId) {
    const cv = await storage.getDocument(doc.linkedCvId);
    return resolveLetter(doc, cv?.type === "cv" ? cv : null);
  }
  return doc;
}

/** Refreshes every share's public copy that differs from the document now; removes shares of deleted documents. */
async function syncShares(storage: StorageAdapter, remote: RemoteStore, result: SyncResult) {
  for (const s of await remote.listShares()) {
    const doc = await shareableDocument(storage, s.documentId);
    if (!doc) {
      if (!(await storage.getDocument(s.documentId))) await remote.deleteShare(s.documentId);
      continue;
    }
    const h = hash(JSON.stringify(doc));
    if ((await storage.getSetting<string>(shareHashKey(s.token))) === h) continue;
    await remote.putShare({ ...s, data: doc });
    await storage.setSetting(shareHashKey(s.token), h);
    result.shares++;
  }
}

/** One full sync pass for a signed-in account. */
export async function syncOnce(storage: StorageAdapter, remote: RemoteStore, account: string): Promise<SyncResult> {
  const result: SyncResult = { pushed: 0, pulled: 0, conflicts: 0, shares: 0 };
  await syncKind(storage, remote, account, "documents", result);
  await syncKind(storage, remote, account, "applications", result);
  await syncShares(storage, remote, result);
  return result;
}

/** A random, unguessable share token (128 bits, URL-safe). */
export function newShareToken(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Creates (or returns) the share link token for a document. */
export async function shareDocument(storage: StorageAdapter, remote: RemoteStore, documentId: string): Promise<string> {
  const existing = (await remote.listShares()).find((s) => s.documentId === documentId);
  const doc = await shareableDocument(storage, documentId);
  if (!doc) throw new Error("Document not found");
  const token = existing?.token ?? newShareToken();
  await remote.putShare({ token, documentId, data: doc });
  await storage.setSetting(shareHashKey(token), hash(JSON.stringify(doc)));
  return token;
}
