import { newId, nowIso } from "../model/factory";
import { APPLICATION_STAGES, type ApplicationStage, type JobApplication } from "../model/schema";

/** A new application at the end of its column. */
export function createApplication(fields: Partial<JobApplication> & { stage?: ApplicationStage }, existing: JobApplication[] = []): JobApplication {
  const stage = fields.stage ?? "saved";
  const ts = nowIso();
  const last = existing.filter((a) => a.stage === stage).reduce((m, a) => Math.max(m, a.order), -1);
  return {
    id: newId(),
    company: "",
    role: "",
    link: "",
    date: ts.slice(0, 10),
    notes: "",
    cvId: null,
    coverLetterId: null,
    ...fields,
    stage,
    order: last + 1,
    createdAt: ts,
    updatedAt: ts,
  };
}

/** Applications per stage, each column sorted by `order`. */
export function groupByStage(apps: JobApplication[]): Record<ApplicationStage, JobApplication[]> {
  const out = Object.fromEntries(APPLICATION_STAGES.map((s) => [s, [] as JobApplication[]])) as Record<ApplicationStage, JobApplication[]>;
  for (const a of apps) out[a.stage].push(a);
  for (const s of APPLICATION_STAGES) out[s].sort((a, b) => a.order - b.order);
  return out;
}

/**
 * Moves an application to `stage` at position `index` (clamped). Returns
 * only the applications whose stage or order changed, ready to save; the
 * affected columns are renumbered 0…n-1.
 */
export function moveApplication(apps: JobApplication[], id: string, stage: ApplicationStage, index: number): JobApplication[] {
  const moving = apps.find((a) => a.id === id);
  if (!moving) return [];
  const columns = groupByStage(apps.filter((a) => a.id !== id));
  const target = columns[stage];
  const at = Math.max(0, Math.min(index, target.length));
  const ts = nowIso();
  target.splice(at, 0, { ...moving, stage });
  const changed: JobApplication[] = [];
  for (const s of new Set<ApplicationStage>([moving.stage, stage])) {
    columns[s].forEach((a, i) => {
      const before = apps.find((x) => x.id === a.id)!;
      // Every change gets a new timestamp, so sync carries the new order to other devices.
      if (before.order !== i || before.stage !== a.stage) changed.push({ ...a, order: i, updatedAt: ts });
    });
  }
  return changed;
}
