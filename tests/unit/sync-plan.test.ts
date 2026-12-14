import { describe, expect, it } from "vitest";
import { planSync, type SideState } from "@/core/sync/plan";

const t = (min: number) => new Date(Date.UTC(2026, 0, 1, 12, min)).toISOString();
const live = (min: number): SideState => ({ updatedAt: t(min), deleted: false });
const gone = (min: number): SideState => ({ updatedAt: t(min), deleted: true });
const m = (o: Record<string, SideState>) => new Map(Object.entries(o));

describe("planSync", () => {
  it("uploads what only exists locally and downloads what only exists remotely", () => {
    const p = planSync(m({ a: live(1) }), m({ b: live(2), c: gone(3) }));
    expect(p.push).toEqual([{ id: "a", deleted: false }]);
    expect(p.pull).toEqual([{ id: "b", deleted: false }]);
  });

  it("the newer change wins, in both directions", () => {
    const p = planSync(m({ a: live(5), b: live(1) }), m({ a: live(2), b: live(9) }));
    expect(p.push).toEqual([{ id: "a", deleted: false }]);
    expect(p.pull).toEqual([{ id: "b", deleted: false }]);
  });

  it("deletions spread both ways, unless the other side changed the record later", () => {
    const p = planSync(m({ a: gone(5), b: live(1), c: gone(2) }), m({ a: live(2), b: gone(4), c: live(8) }));
    expect(p.push).toEqual([{ id: "a", deleted: true }]);
    expect(p.pull).toEqual([
      { id: "b", deleted: true },
      { id: "c", deleted: false },
    ]);
    // The local tombstone for c lost: it can be forgotten.
    expect(p.settledTombstones).toEqual(["c"]);
  });

  it("forgets tombstones that need nothing more", () => {
    const p = planSync(m({ a: gone(5), b: gone(5) }), m({ b: gone(6) }));
    expect(p.push).toEqual([]);
    expect(p.settledTombstones.sort()).toEqual(["a", "b"]);
  });

  it("nothing to do when both sides match", () => {
    const p = planSync(m({ a: live(3) }), m({ a: live(3) }));
    expect(p).toEqual({ push: [], pull: [], conflicts: [], settledTombstones: [] });
  });

  it("reports a conflict when both sides changed since the last sync", () => {
    const base = new Map([["a", t(1)], ["b", t(1)]]);
    const p = planSync(m({ a: live(3), b: live(5) }), m({ a: live(4), b: live(1) }), base);
    expect(p.conflicts).toEqual(["a"]);
    expect(p.pull).toEqual([{ id: "a", deleted: false }]);
    expect(p.push).toEqual([{ id: "b", deleted: false }]);
  });

  it("compares instants, not strings (the database returns another ISO format)", () => {
    const p = planSync(m({ a: { updatedAt: "2026-01-01T12:00:00.000Z", deleted: false } }), m({ a: { updatedAt: "2026-01-01T12:00:00+00:00", deleted: false } }));
    expect(p.push).toEqual([]);
    expect(p.pull).toEqual([]);
  });
});
