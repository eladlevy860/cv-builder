/**
 * Sync planning: which records go up, which come down. Pure, so every
 * case is unit-tested.
 *
 * Each side has, per record id, the time of its last change; a deleted
 * record keeps a tombstone (the time of the deletion) so deletions spread
 * too. The newer change wins. `base` is the time each record had when it
 * was last in sync: when both sides changed since then, the record is
 * also reported as a conflict, so the losing local version can be kept
 * in version history.
 */
export type SideState = { updatedAt: string; deleted: boolean };

export type SyncPlan = {
  /** Local wins: upload (a deletion when `deleted`). */
  push: Array<{ id: string; deleted: boolean }>;
  /** Remote wins: download, or delete locally when `deleted`. */
  pull: Array<{ id: string; deleted: boolean }>;
  /** Both sides changed since the last sync (the newer one still wins). */
  conflicts: string[];
  /** Local tombstones the remote already has (or never needed): safe to forget. */
  settledTombstones: string[];
};

const time = (iso: string) => {
  const t = Date.parse(iso);
  return Number.isNaN(t) ? 0 : t;
};

export function planSync(local: Map<string, SideState>, remote: Map<string, SideState>, base: Map<string, string> = new Map()): SyncPlan {
  const plan: SyncPlan = { push: [], pull: [], conflicts: [], settledTombstones: [] };
  const ids = new Set([...local.keys(), ...remote.keys()]);
  for (const id of ids) {
    const l = local.get(id);
    const r = remote.get(id);
    if (l && !r) {
      if (l.deleted) plan.settledTombstones.push(id);
      else plan.push.push({ id, deleted: false });
      continue;
    }
    if (!l && r) {
      if (!r.deleted) plan.pull.push({ id, deleted: false });
      continue;
    }
    if (!l || !r) continue;
    const lt = time(l.updatedAt);
    const rt = time(r.updatedAt);
    if (l.deleted && r.deleted) {
      plan.settledTombstones.push(id);
      continue;
    }
    const b = base.has(id) ? time(base.get(id)!) : null;
    if (b !== null && lt > b && rt > b && lt !== rt) plan.conflicts.push(id);
    if (lt > rt) plan.push.push({ id, deleted: l.deleted });
    else if (rt > lt) {
      plan.pull.push({ id, deleted: r.deleted });
      if (l.deleted) plan.settledTombstones.push(id);
    } else if (l.deleted !== r.deleted) {
      // Same instant, different outcome (rare): keep the record rather than lose it.
      if (l.deleted) plan.pull.push({ id, deleted: false });
      else plan.push.push({ id, deleted: false });
    }
  }
  return plan;
}
