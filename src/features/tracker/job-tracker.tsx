"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { toast } from "sonner";
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCorners,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { CalendarIcon, EllipsisVerticalIcon, ExternalLinkIcon, FileTextIcon, MailIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { APPLICATION_STAGES, type AnyDocument, type ApplicationStage, type JobApplication } from "@/core/model/schema";
import { nowIso } from "@/core/model/factory";
import { getStorage } from "@/core/storage";
import { createApplication, groupByStage, moveApplication } from "@/core/tracker";
import { cn } from "@/lib/utils";

const STAGE_STYLE: Record<ApplicationStage, string> = {
  saved: "bg-slate-400",
  applied: "bg-sky-500",
  interview: "bg-violet-500",
  offer: "bg-emerald-500",
  rejected: "bg-rose-400",
};

function useApplications() {
  const [apps, setApps] = useState<JobApplication[] | null>(null);
  useEffect(() => getStorage().watchApplications(setApps), []);
  return apps;
}

async function saveAll(apps: JobApplication[]) {
  for (const a of apps) await getStorage().putApplication(a);
}

function displayUrl(url: string) {
  return url.replace(/^https?:\/\//i, "").replace(/^www\./i, "").replace(/\/$/, "");
}

// ---------------------------------------------------------------------------
// Card
// ---------------------------------------------------------------------------

function CardBody({ app, docs }: { app: JobApplication; docs: Map<string, AnyDocument> }) {
  const locale = useLocale();
  const t = useTranslations("tracker");
  const cv = app.cvId ? docs.get(app.cvId) : undefined;
  const letter = app.coverLetterId ? docs.get(app.coverLetterId) : undefined;
  const date = /^\d{4}-\d{2}-\d{2}$/.test(app.date)
    ? new Intl.DateTimeFormat(locale, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(`${app.date}T00:00:00Z`))
    : "";
  return (
    <div className="grid min-w-0 gap-1">
      <bdi className="truncate font-medium" data-testid="app-company">
        {app.company || t("noCompany")}
      </bdi>
      {app.role && <bdi className="truncate text-sm text-muted-foreground">{app.role}</bdi>}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
        {date && (
          <span className="inline-flex items-center gap-1">
            <CalendarIcon className="size-3" aria-hidden />
            {date}
          </span>
        )}
        {cv && (
          <span className="inline-flex min-w-0 items-center gap-1" title={t("cvSent")}>
            <FileTextIcon className="size-3 shrink-0" aria-hidden />
            <bdi className="truncate">{cv.title}</bdi>
          </span>
        )}
        {letter && (
          <span className="inline-flex min-w-0 items-center gap-1" title={t("letterSent")}>
            <MailIcon className="size-3 shrink-0" aria-hidden />
            <bdi className="truncate">{letter.title}</bdi>
          </span>
        )}
      </div>
    </div>
  );
}

function AppCard({
  app,
  docs,
  onEdit,
  onMove,
  onDelete,
}: {
  app: JobApplication;
  docs: Map<string, AnyDocument>;
  onEdit: () => void;
  onMove: (stage: ApplicationStage) => void;
  onDelete: () => void;
}) {
  const t = useTranslations("tracker");
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: app.id, data: { stage: app.stage } });
  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn("group relative flex items-start gap-1 rounded-lg border bg-card p-2.5 shadow-xs", isDragging && "opacity-40")}
      data-testid="app-card"
      data-app-id={app.id}
    >
      <button
        type="button"
        className="min-w-0 flex-1 cursor-grab touch-none rounded-md text-start outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 active:cursor-grabbing"
        {...attributes}
        {...listeners}
        aria-label={t("cardLabel", { company: app.company || t("noCompany"), role: app.role || "" })}
        aria-roledescription={t("draggable")}
        onClick={onEdit}
        onKeyDown={(e) => {
          // Enter opens the card; Space (and the dnd-kit keys) drag it.
          if (e.key === "Enter") {
            e.preventDefault();
            onEdit();
            return;
          }
          listeners?.onKeyDown?.(e);
        }}
      >
        <CardBody app={app} docs={docs} />
      </button>
      <div className="flex shrink-0 flex-col items-center gap-0.5">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" className="size-7" aria-label={t("cardMenu", { company: app.company || t("noCompany") })} data-testid="app-menu">
              <EllipsisVerticalIcon />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            <DropdownMenuLabel>{t("moveTo")}</DropdownMenuLabel>
            {APPLICATION_STAGES.filter((s) => s !== app.stage).map((s) => (
              <DropdownMenuItem key={s} onSelect={() => onMove(s)} data-testid={`move-to-${s}`}>
                <span className={cn("size-2 rounded-full", STAGE_STYLE[s])} aria-hidden />
                {t(`stages.${s}`)}
              </DropdownMenuItem>
            ))}
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onSelect={onDelete} data-testid="app-delete">
              <Trash2Icon className="text-destructive" />
              {t("delete")}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        {app.link.trim() && (
          <Button asChild variant="ghost" size="icon-sm" className="size-7">
            <a href={/^https?:/i.test(app.link) ? app.link : `https://${app.link}`} target="_blank" rel="noopener noreferrer" aria-label={t("openLink", { url: displayUrl(app.link) })} title={displayUrl(app.link)}>
              <ExternalLinkIcon className="rtl:-scale-x-100" />
            </a>
          </Button>
        )}
      </div>
    </li>
  );
}

// ---------------------------------------------------------------------------
// Column
// ---------------------------------------------------------------------------

function Column({
  stage,
  apps,
  docs,
  onAdd,
  onEdit,
  onMove,
  onDelete,
}: {
  stage: ApplicationStage;
  apps: JobApplication[];
  docs: Map<string, AnyDocument>;
  onAdd: () => void;
  onEdit: (a: JobApplication) => void;
  onMove: (a: JobApplication, s: ApplicationStage) => void;
  onDelete: (a: JobApplication) => void;
}) {
  const t = useTranslations("tracker");
  const { setNodeRef, isOver } = useDroppable({ id: `column:${stage}`, data: { stage } });
  return (
    <section
      aria-labelledby={`col-${stage}`}
      className={cn("flex w-72 shrink-0 flex-col gap-2 rounded-xl border bg-muted/40 p-2 sm:w-auto sm:min-w-0", isOver && "ring-2 ring-primary/40")}
      data-testid={`column-${stage}`}
    >
      <header className="flex items-center gap-2 px-1 pt-1">
        <span className={cn("size-2.5 rounded-full", STAGE_STYLE[stage])} aria-hidden />
        <h3 id={`col-${stage}`} className="text-sm font-semibold">
          {t(`stages.${stage}`)}
        </h3>
        <span className="rounded-full bg-background px-1.5 text-xs text-muted-foreground tabular-nums" data-testid="column-count">
          {apps.length}
        </span>
        <Button variant="ghost" size="icon-sm" className="ms-auto size-7" onClick={onAdd} aria-label={t("addTo", { stage: t(`stages.${stage}`) })} data-testid={`add-${stage}`}>
          <PlusIcon />
        </Button>
      </header>
      <SortableContext id={stage} items={apps.map((a) => a.id)} strategy={verticalListSortingStrategy}>
        <ul ref={setNodeRef} className="flex min-h-24 flex-col gap-2" aria-labelledby={`col-${stage}`}>
          {apps.map((a) => (
            <AppCard key={a.id} app={a} docs={docs} onEdit={() => onEdit(a)} onMove={(s) => onMove(a, s)} onDelete={() => onDelete(a)} />
          ))}
          {apps.length === 0 && <li className="rounded-lg border border-dashed px-2 py-6 text-center text-xs text-muted-foreground">{t("emptyColumn")}</li>}
        </ul>
      </SortableContext>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Edit dialog
// ---------------------------------------------------------------------------

function AppDialog({
  app,
  isNew,
  docs,
  onClose,
  onSave,
  onDelete,
}: {
  app: JobApplication | null;
  isNew: boolean;
  docs: AnyDocument[];
  onClose: () => void;
  onSave: (a: JobApplication) => void;
  onDelete: (a: JobApplication) => void;
}) {
  const t = useTranslations("tracker");
  const tc = useTranslations("common");
  const [draft, setDraft] = useState<JobApplication | null>(app);
  const [lastApp, setLastApp] = useState(app);
  if (app !== lastApp) {
    setLastApp(app);
    setDraft(app);
  }
  const cvs = docs.filter((d) => d.type === "cv");
  // Letters linked to the chosen CV first.
  const letters = docs
    .filter((d) => d.type === "coverLetter")
    .sort((a, b) => Number(b.type === "coverLetter" && b.linkedCvId === draft?.cvId) - Number(a.type === "coverLetter" && a.linkedCvId === draft?.cvId));
  const set = <K extends keyof JobApplication>(k: K, v: JobApplication[K]) => setDraft((d) => (d ? { ...d, [k]: v } : d));

  return (
    <Dialog open={!!app} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg" data-testid="app-dialog">
        <DialogHeader>
          <DialogTitle>{isNew ? t("newTitle") : t("editTitle")}</DialogTitle>
        </DialogHeader>
        {draft && (
          <form
            className="grid gap-3"
            onSubmit={(e) => {
              e.preventDefault();
              onSave({ ...draft, updatedAt: nowIso() });
            }}
          >
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="grid gap-1.5">
                <Label htmlFor="app-company">{t("company")}</Label>
                <Input id="app-company" dir="auto" value={draft.company} onChange={(e) => set("company", e.target.value)} autoFocus data-testid="app-company-input" />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="app-role">{t("role")}</Label>
                <Input id="app-role" dir="auto" value={draft.role} onChange={(e) => set("role", e.target.value)} data-testid="app-role-input" />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="app-link">{t("link")}</Label>
                <Input id="app-link" dir="ltr" type="url" value={draft.link} onChange={(e) => set("link", e.target.value)} placeholder="https://" data-testid="app-link-input" />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="app-date">{t("date")}</Label>
                <Input id="app-date" dir="ltr" type="date" value={draft.date} onChange={(e) => set("date", e.target.value)} data-testid="app-date-input" />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="app-stage">{t("stage")}</Label>
                <NativeSelect id="app-stage" value={draft.stage} onChange={(e) => set("stage", e.target.value as ApplicationStage)} data-testid="app-stage-input">
                  {APPLICATION_STAGES.map((s) => (
                    <option key={s} value={s}>
                      {t(`stages.${s}`)}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="app-cv">{t("cvSent")}</Label>
                <NativeSelect id="app-cv" value={draft.cvId ?? ""} onChange={(e) => set("cvId", e.target.value || null)} data-testid="app-cv-input">
                  <option value="">{t("none")}</option>
                  {cvs.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.title}
                    </option>
                  ))}
                </NativeSelect>
              </div>
              <div className="grid gap-1.5 sm:col-span-2">
                <Label htmlFor="app-letter">{t("letterSent")}</Label>
                <NativeSelect id="app-letter" value={draft.coverLetterId ?? ""} onChange={(e) => set("coverLetterId", e.target.value || null)} data-testid="app-letter-input">
                  <option value="">{t("none")}</option>
                  {letters.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.title}
                    </option>
                  ))}
                </NativeSelect>
              </div>
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="app-notes">{t("notes")}</Label>
              <Textarea id="app-notes" dir="auto" rows={4} value={draft.notes} onChange={(e) => set("notes", e.target.value)} placeholder={t("notesPlaceholder")} data-testid="app-notes-input" />
            </div>
            {(draft.cvId || draft.coverLetterId) && (
              <div className="flex flex-wrap gap-2 text-sm">
                {draft.cvId && (
                  <Link className="text-primary underline-offset-4 hover:underline" href={`/editor/${draft.cvId}`}>
                    {t("openCv")}
                  </Link>
                )}
                {draft.coverLetterId && (
                  <Link className="text-primary underline-offset-4 hover:underline" href={`/editor/${draft.coverLetterId}`}>
                    {t("openLetter")}
                  </Link>
                )}
              </div>
            )}
            <DialogFooter className="sm:justify-between">
              {!isNew ? (
                <Button type="button" variant="ghost" className="text-destructive" onClick={() => onDelete(draft)}>
                  <Trash2Icon />
                  {t("delete")}
                </Button>
              ) : (
                <span />
              )}
              <div className="flex gap-2">
                <Button type="button" variant="ghost" onClick={onClose}>
                  {tc("cancel")}
                </Button>
                <Button type="submit" data-testid="app-save">
                  {tc("save")}
                </Button>
              </div>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

// ---------------------------------------------------------------------------
// Board
// ---------------------------------------------------------------------------

/**
 * Kanban board of job applications: saved → applied → interview → offer /
 * rejected. Cards move by drag and drop (pointer or keyboard: Space, arrows,
 * Space) or with the card's "Move to" menu. Columns follow the reading
 * direction, so "saved" is on the right in Hebrew.
 */
export function JobTracker({ docs }: { docs: AnyDocument[] }) {
  const t = useTranslations("tracker");
  const td = useTranslations("dnd");
  const apps = useApplications();
  const [editing, setEditing] = useState<JobApplication | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const columns = useMemo(() => groupByStage(apps ?? []), [apps]);
  const docMap = useMemo(() => new Map(docs.map((d) => [d.id, d])), [docs]);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const byId = (id: string | number) => (apps ?? []).find((a) => a.id === String(id));
  const name = (id: string | number) => byId(id)?.company || t("noCompany");
  const stageOf = (overId: string | number, data?: { stage?: ApplicationStage }): ApplicationStage | undefined =>
    data?.stage ?? (String(overId).startsWith("column:") ? (String(overId).slice(7) as ApplicationStage) : byId(overId)?.stage);

  async function move(app: JobApplication, stage: ApplicationStage, index = Number.MAX_SAFE_INTEGER) {
    await saveAll(moveApplication(apps ?? [], app.id, stage, index));
  }

  function onDragEnd(e: DragEndEvent) {
    setActiveId(null);
    const app = byId(e.active.id);
    if (!app || !e.over || e.over.id === e.active.id) return;
    const stage = stageOf(e.over.id, e.over.data.current as { stage?: ApplicationStage } | undefined);
    if (!stage) return;
    const column = columns[stage].filter((a) => a.id !== app.id);
    const overIndex = column.findIndex((a) => a.id === String(e.over!.id));
    // Dropped on a card: take its place (after it when moving down the same column).
    let index = overIndex >= 0 ? overIndex : column.length;
    if (overIndex >= 0 && app.stage === stage && columns[stage].findIndex((a) => a.id === app.id) <= overIndex) index = overIndex + 1;
    if (app.stage === stage && columns[stage].findIndex((a) => a.id === app.id) === index) return;
    void move(app, stage, index);
  }

  async function save(a: JobApplication) {
    const existing = (apps ?? []).find((x) => x.id === a.id);
    if (existing && existing.stage !== a.stage) {
      // Changing the stage in the dialog moves the card (with its edits) to the end of the new column.
      const withEdits = (apps ?? []).map((x) => (x.id === a.id ? { ...a, stage: existing.stage } : x));
      await saveAll(moveApplication(withEdits, a.id, a.stage, Number.MAX_SAFE_INTEGER));
    } else if (!existing) {
      await getStorage().putApplication(createApplication({ ...a, id: a.id, createdAt: a.createdAt }, apps ?? []));
    } else {
      await getStorage().putApplication(a);
    }
    setEditing(null);
    toast.success(t("saved"));
  }

  async function remove(a: JobApplication) {
    await getStorage().deleteApplication(a.id);
    setEditing(null);
    toast.success(t("deleted"), {
      action: { label: t("undo"), onClick: () => void getStorage().putApplication(a) },
    });
  }

  const active = activeId ? byId(activeId) : undefined;
  const total = apps?.length ?? 0;

  return (
    <div className="grid gap-4" data-testid="job-tracker">
      <div className="flex flex-wrap items-center gap-3">
        <p className="text-sm text-muted-foreground">{t("intro")}</p>
        <Button className="ms-auto" onClick={() => setEditing(createApplication({}, apps ?? []))} data-testid="new-application">
          <PlusIcon />
          {t("new")}
        </Button>
      </div>
      {apps && total === 0 && <p className="rounded-lg border border-dashed p-4 text-center text-sm text-muted-foreground">{t("empty")}</p>}
      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={(e: DragStartEvent) => setActiveId(String(e.active.id))}
        onDragCancel={() => setActiveId(null)}
        onDragEnd={onDragEnd}
        accessibility={{
          screenReaderInstructions: { draggable: t("dragInstructions") },
          announcements: {
            onDragStart: ({ active }) => td("pickedUp", { name: name(active.id) }),
            onDragOver: ({ active, over }) => (over ? t("dragOver", { name: name(active.id), stage: t(`stages.${stageOf(over.id, over.data.current as { stage?: ApplicationStage }) ?? "saved"}`) }) : undefined),
            onDragEnd: ({ active, over }) => (over ? t("dropped", { name: name(active.id), stage: t(`stages.${stageOf(over.id, over.data.current as { stage?: ApplicationStage }) ?? "saved"}`) }) : undefined),
            onDragCancel: ({ active }) => td("cancelled", { name: name(active.id) }),
          },
        }}
      >
        <div className="-mx-4 flex gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-5 sm:overflow-visible sm:px-0" data-testid="board">
          {APPLICATION_STAGES.map((s) => (
            <Column
              key={s}
              stage={s}
              apps={columns[s]}
              docs={docMap}
              onAdd={() => setEditing(createApplication({ stage: s }, apps ?? []))}
              onEdit={setEditing}
              onMove={(a, stage) => void move(a, stage)}
              onDelete={(a) => void remove(a)}
            />
          ))}
        </div>
        <DragOverlay>
          {active && (
            <div className="rounded-lg border bg-card p-2.5 shadow-lg">
              <CardBody app={active} docs={docMap} />
            </div>
          )}
        </DragOverlay>
      </DndContext>
      <AppDialog app={editing} isNew={!!editing && !(apps ?? []).some((a) => a.id === editing.id)} docs={docs} onClose={() => setEditing(null)} onSave={(a) => void save(a)} onDelete={(a) => void remove(a)} />
    </div>
  );
}
