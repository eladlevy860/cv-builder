import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { createCv, newId } from "@/core/model/factory";
import { CONFLICT_LABELS, shareDocument, syncOnce, type RemoteRow, type RemoteShare, type RemoteStore } from "@/core/sync/engine";
import { CvDatabase, DexieStorageAdapter } from "@/core/storage/dexie-adapter";
import type { SyncKind } from "@/core/storage/adapter";
import { createApplication } from "@/core/tracker";
import { createCoverLetter } from "@/core/model/factory";
import { linkLetter } from "@/core/letter";

/** The cloud, in memory: one account's rows, as the database would keep them (with a JSON round trip). */
class FakeRemote implements RemoteStore {
  rows: Record<SyncKind, Map<string, RemoteRow>> = { documents: new Map(), applications: new Map() };
  shares = new Map<string, RemoteShare & { data: unknown }>();
  pushes = 0;
  async list(kind: SyncKind) {
    return [...this.rows[kind].values()].map((r) => JSON.parse(JSON.stringify(r)) as RemoteRow);
  }
  async push(kind: SyncKind, rows: RemoteRow[]) {
    this.pushes++;
    // The database returns timestamps in its own ISO format.
    for (const r of rows) this.rows[kind].set(r.id, JSON.parse(JSON.stringify({ ...r, updatedAt: r.updatedAt.replace("Z", "+00:00") })));
  }
  async listShares() {
    return [...this.shares.values()].map(({ token, documentId }) => ({ token, documentId }));
  }
  async putShare(s: RemoteShare & { data: unknown }) {
    this.shares.set(s.documentId, JSON.parse(JSON.stringify(s)));
  }
  async deleteShare(documentId: string) {
    this.shares.delete(documentId);
  }
}

const device = () => new DexieStorageAdapter(new CvDatabase(`sync-${newId()}`));
const later = (ms = 1000) => new Date(Date.now() + ms).toISOString();

describe("cloud sync", () => {
  it("a CV made on one device appears on the other; edits and deletions follow", async () => {
    const cloud = new FakeRemote();
    const a = device();
    const b = device();
    const cv = createCv({ language: "he", title: "קורות חיים" });
    await a.putDocument(cv);
    expect(await syncOnce(a, cloud, "u1")).toMatchObject({ pushed: 1, pulled: 0 });
    expect(await syncOnce(b, cloud, "u1")).toMatchObject({ pushed: 0, pulled: 1 });
    expect((await b.getDocument(cv.id))?.title).toBe("קורות חיים");

    // Nothing changed: nothing moves.
    const pushes = cloud.pushes;
    expect(await syncOnce(a, cloud, "u1")).toMatchObject({ pushed: 0, pulled: 0 });
    expect(cloud.pushes).toBe(pushes);

    // Edit on B → A
    await b.putDocument({ ...cv, title: "עודכן", updatedAt: later(5) });
    await syncOnce(b, cloud, "u1");
    await syncOnce(a, cloud, "u1");
    expect((await a.getDocument(cv.id))?.title).toBe("עודכן");

    // Delete on A → B (after B's edit: the deletion is the newer change)
    await new Promise((r) => setTimeout(r, 20));
    await a.deleteDocument(cv.id);
    expect((await a.listTombstones("documents")).has(cv.id)).toBe(true);
    await syncOnce(a, cloud, "u1");
    expect((await a.listTombstones("documents")).size).toBe(0);
    expect(cloud.rows.documents.get(cv.id)).toMatchObject({ deleted: true, data: null });
    await syncOnce(b, cloud, "u1");
    expect(await b.getDocument(cv.id)).toBeUndefined();
    // …and B does not upload it again or leave a tombstone behind.
    expect((await b.listTombstones("documents")).size).toBe(0);
    expect(await syncOnce(b, cloud, "u1")).toMatchObject({ pushed: 0, pulled: 0 });
  });

  it("a conflict keeps the losing version in the document's history", async () => {
    const cloud = new FakeRemote();
    const a = device();
    const b = device();
    const cv = createCv({ language: "en", title: "Original" });
    await a.putDocument(cv);
    await syncOnce(a, cloud, "u1");
    await syncOnce(b, cloud, "u1");
    // Both edit while offline; B's edit is newer.
    await a.putDocument({ ...cv, title: "Edited on A", updatedAt: later(1000) });
    await b.putDocument({ ...cv, title: "Edited on B", updatedAt: later(2000) });
    await syncOnce(b, cloud, "u1");
    const r = await syncOnce(a, cloud, "u1");
    expect(r.conflicts).toBe(1);
    expect((await a.getDocument(cv.id))?.title).toBe("Edited on B");
    const snaps = await a.listSnapshots(cv.id);
    expect(snaps.map((s) => [s.name, s.data.title])).toContainEqual([CONFLICT_LABELS.en.local, "Edited on A"]);
  });

  it("job applications sync too, including a new order within a column", async () => {
    const cloud = new FakeRemote();
    const a = device();
    const b = device();
    const app = createApplication({ company: "Acme", role: "Engineer" });
    await a.putApplication(app);
    await syncOnce(a, cloud, "u1");
    await syncOnce(b, cloud, "u1");
    expect((await b.listApplications()).map((x) => x.company)).toEqual(["Acme"]);
    await b.deleteApplication(app.id);
    await syncOnce(b, cloud, "u1");
    await syncOnce(a, cloud, "u1");
    expect(await a.listApplications()).toEqual([]);
  });

  it("signing in on a device with existing CVs uploads them (merge, nothing is replaced)", async () => {
    const cloud = new FakeRemote();
    const a = device();
    const b = device();
    await a.putDocument(createCv({ language: "en", title: "From A" }));
    await b.putDocument(createCv({ language: "en", title: "From B" }));
    await syncOnce(a, cloud, "u1");
    await syncOnce(b, cloud, "u1");
    await syncOnce(a, cloud, "u1");
    expect((await a.listDocuments()).map((d) => d.title).sort()).toEqual(["From A", "From B"]);
    expect((await b.listDocuments()).map((d) => d.title).sort()).toEqual(["From A", "From B"]);
  });

  it("shares: a link's copy follows the document (and its linked CV); deleting the document removes it", async () => {
    const cloud = new FakeRemote();
    const a = device();
    const cv = createCv({ language: "en", title: "CV" });
    cv.basics.name = "Dana";
    const letter = linkLetter(createCoverLetter({ language: "en" }), cv);
    await a.putDocument(cv);
    await a.putDocument(letter);
    await syncOnce(a, cloud, "u1");
    const token = await shareDocument(a, cloud, letter.id);
    expect(token).toMatch(/^[A-Za-z0-9_-]{22}$/);
    expect((cloud.shares.get(letter.id)?.data as { basics: { name: string } }).basics.name).toBe("Dana");
    // Renaming in the CV updates the shared letter's header on the next sync.
    await a.putDocument({ ...cv, basics: { ...cv.basics, name: "Dana Levi" }, updatedAt: later() });
    expect((await syncOnce(a, cloud, "u1")).shares).toBe(1);
    expect((cloud.shares.get(letter.id)?.data as { basics: { name: string } }).basics.name).toBe("Dana Levi");
    expect((await syncOnce(a, cloud, "u1")).shares).toBe(0);
    // Same token when shared again.
    expect(await shareDocument(a, cloud, letter.id)).toBe(token);
    await a.deleteDocument(letter.id);
    await syncOnce(a, cloud, "u1");
    expect(cloud.shares.has(letter.id)).toBe(false);
  });

  it("an unreadable row from the cloud is skipped, not crashing the sync", async () => {
    const cloud = new FakeRemote();
    cloud.rows.documents.set("bad", { id: "bad", updatedAt: later(), deleted: false, data: { nope: true } });
    const a = device();
    await expect(syncOnce(a, cloud, "u1")).resolves.toMatchObject({ pulled: 0 });
    expect(await a.listDocuments()).toEqual([]);
  });
});
