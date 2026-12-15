# CLAUDE.md — CV Builder (Hebrew / English)

@AGENTS.md

Read this first in every session. It describes the project, how the owner likes to work,
what is done, and the decisions and pitfalls that are not obvious from the code.

## The project in one paragraph

A polished, **local-first** web app for writing CVs and cover letters in **Hebrew (RTL)
and English (LTR)**, comparable to Resume.io / Zety / Reactive Resume, with first-class
right-to-left support (mixed Hebrew + English tool names, emails, phones and dates must
always stay in the right order). Sixteen templates, live paginated A4 preview, PDF / print /
Word export, writing help and ATS tools, cover letters, a job tracker, import from PDF/Word,
and optional accounts (Supabase) for sync between devices and public share links.
Released as **v1.2.0** (see CHANGELOG.md). Repo: `eladlevy860/cv-builder` (public).

## The owner and how to work with them

- Israeli **mechanical engineering student**; the app is first of all for their own CVs
  (Hebrew and English), and will be shared with friends.
- Works on **Windows** (PowerShell), project folder `C:\Users\elad8\Projects\cv-builder`.
  Give Windows commands when telling them how to test:
  `cd $HOME\Projects\cv-builder; git pull; npm install; npm run dev` → http://localhost:3000.
- Writes in English or Hebrew: **answer in the language of their message**.
- Work in **phases**; finish and verify each one, then stop, show the result (screenshots
  help), and wait for an OK before the next.
- **Everything must be free.** No paid services. Never use or embed the owner's Claude/API
  tokens. (A Claude Pro subscription does not include API usage; only Max/Ultra/Team plans
  include monthly API credits.)
- Report honestly: what was tested, what could not be (e.g. no access to supabase.com from
  the cloud sandbox), and trade-offs.
- They test real output in Microsoft Word and real PDFs; past feedback (see "Word export")
  came from comparing the two.

## Status

| Phase | What | State |
|---|---|---|
| 1 | Foundation: Next.js shell, he/en UI with RTL mirroring, data model + migrations, Dexie storage, dashboard, JSON backup/import | done |
| 2 | Editor: split screen, all section types (incl. Military Service), drag & drop, autosave, undo/redo, version history, paginated preview, 3 templates | done |
| 3 | Export: PDF (headless Chromium), print fallback, Word (.docx) with RTL; bidi fixture verified in preview/PDF/DOCX | done |
| 4 | 7 more templates (10 total), design panel, template drawer with live thumbnails, page-length warnings + "fit on N pages" | done |
| 5 | Writing help (tips, bilingual action words, example bullets), length hints, completeness score, ATS plain-text view, Hebrew-aware job-ad keyword matching, copy to the other language | done |
| 6 | Cover letters (linked to a CV's design/header), job tracker kanban | done |
| 7 | **AI assistant — ON HOLD** by the owner's choice | not started |
| 8 | Import from PDF/Word, optional accounts + sync (Supabase free tier), public share links, free deployment guide | done |
| 9 | Hebrew-first polish: Israeli section titles and order, date column at the start (`theme.datePosition`, schema v2), 6 new templates (16 total), dashboard card fix | done (v1.1.0) |
| 10 | Owner feedback: dates on their own line above the details (Hebrew default, schema v3), "move to side column" per section, military last, ATS research + PDF reading-order fixes (`tests/e2e/ats.spec.ts`) | done (v1.2.0) |

**Deployment:** live on Vercel at https://cv-builder-seven-theta.vercel.app (the repo's homepage).
Vercel is connected to GitHub: every merge into `main` deploys automatically (a "Vercel" commit
status appears on `main`). `DEPLOY.md` is the setup guide (Supabase + Vercel, free). On Vercel's free
plan there is no server Chromium, so PDF falls back to the browser's print dialog.

**If Phase 7 is resumed** (agreed design): AI off by default; each user enters **their
own** Anthropic API key in Settings, stored only in their browser and sent **directly from
the browser to Anthropic** (never through our server); default model Claude Opus 5.5, with a
setting to choose a cheaper one (e.g. Claude Haiku 5.5); actions: improve/shorten a bullet,
make results-focused, translate a section he↔en, write a summary, tailor to a job ad, all
shown as accept/reject diffs. Read the `claude-api` skill before writing any of it.

## Commands

| Command | What |
|---|---|
| `npm run dev` | dev server (Turbopack), port 3000 |
| `npm run build` / `npm start` | production build / server |
| `npm run check` | typecheck (`next typegen && tsc`) + lint + unit tests |
| `npm test` | Vitest unit tests (`tests/unit`) |
| `npm run test:e2e` | build + Playwright (`tests/e2e`): starts the app on 3100 (local only), a Supabase stand-in on 54399, and the app with accounts on 3101 |
| `npm run test:db` | runs `supabase/schema.sql` on a throwaway local PostgreSQL and attacks the RLS rules |

Before committing: `npm run check`; for UI/template changes also `npm run test:e2e`.
After adding a route, run `npx next typegen` (route types for `PageProps<"/x/[id]">`).

## Stack

Next.js 16 (App Router; **read `node_modules/next/dist/docs/` before Next-specific code**,
see AGENTS.md), React 19, TypeScript strict, Tailwind 4, shadcn/ui components written by
hand in `src/components/ui` (Radix via `radix-ui`), Zustand + immer, Dexie (IndexedDB),
zod, next-intl (no locale routing: UI locale from cookie `ui-locale`, default `he`),
@dnd-kit, TipTap (bold/italic/links/lists only), Playwright Chromium (server PDF), `docx`
(Word), pdf.js + jszip (import), @supabase/supabase-js (optional cloud), self-hosted fonts
via @fontsource (Heebo, Rubik, Assistant, Noto Sans Hebrew, IBM Plex Sans Hebrew, Frank
Ruhl Libre, David Libre, Secular One).

## Code map

```
src/core/            framework-free logic, unit-tested
  model/             zod schemas (SCHEMA_VERSION + migrations/), factory, rich text, fonts, operations (duplicate, clone to other language)
  bidi/              splitRuns (isolate opposite-direction runs), detectDir, Israeli phone formatting
  render/entries.ts  toEntry: one format-independent view of items, used by templates, DOCX and ATS text
  i18n-doc/          labels INSIDE documents (section titles, dates, "היום"/"Present"); UI strings are in src/messages
  export/            docx.ts (Word), backup.ts (JSON backup/import), json-resume.ts
  writing/           content.ts (tips, action verbs, example bullets — bilingual), analysis.ts, completeness.ts
  ats/               plain-text.ts, keywords.ts (Hebrew-aware matching)
  letter/            resolveLetter/linkLetter, dates, letterParts (shared by page and Word)
  tracker/           job applications: create, group, move
  import/            pdf-lines.ts (PDF rows → logical lines), docx-lines.ts, parse-cv.ts (text → CV)
  sync/              plan.ts (pure sync planning), engine.ts (sync pass, shares)
  storage/           StorageAdapter interface + Dexie implementation (tombstones for sync)
  samples/           sample CVs; the Hebrew one is the BIDI FIXTURE (BIDI_FIXTURE_STRINGS)
src/templates/       16 templates: meta.ts, registry.ts, <id>/index.tsx + styles.css, base.css,
                     primitives/ (text.tsx = ALL bidi handling, parts.tsx, build.tsx, two-column.tsx),
                     paginator.tsx (PagedDocument), letter.tsx, apply.ts, fit.ts, theme-vars.ts
src/features/        editor (store, form, design, preview, writing, review, ats), letter, dashboard,
                     tracker, import, cloud (auth, sync provider, share dialog, Supabase remote), share,
                     export, render (/render page), thumbnail
src/app/             (shell)/ pages with header, render/ (bare renderer for PDF/print/visual tests),
                     share/[token]/ (public share page), api/pdf (POST → PDF)
src/server/pdf.ts    headless Chromium PDF
src/messages/        he.json / en.json (must have identical keys — a unit test checks)
supabase/schema.sql  tables + Row Level Security (run once in Supabase)
tests/unit, tests/e2e (+ mock-supabase.mjs, pdf-text.ts, visual snapshots), tests/db (RLS)
```

## Key decisions and invariants (don't break these)

**Bidi / RTL**
- All template bidi logic lives in `src/templates/primitives/text.tsx`. Paragraphs keep
  the document direction and isolate opposite-direction runs (`splitRuns`); short fields use
  `<bdi>` with `fieldDir`: a field containing letters of the document's script follows the
  document direction (so `B.Sc. – הנדסת מכונות` reads RTL in a Hebrew CV).
- Numeric date ranges are one isolated LTR run; "05/2025 – היום" keeps Hebrew order.
- CSS uses **logical properties only** (no left/right). Bullets are an inline-block
  `::before` on `.cv-rt ul > li > p:first-child` (not on the `li`, which would sit on its own
  line) holding a **transparent "•" character** (visible dot is a background) so PDFs have real
  bullets for ATS systems and import — keep it.
- **PDF reading order (ATS):** Chromium writes positioned elements after in-flow content, so
  `li` must not be `position: relative` (bullets ended up at the end of the page in PDFBox/Tika
  and pdf.js); `.cv-block` is positioned so each block's decorations stay with its text.
  Inline items that are visually separated by margins (contacts, skills, languages) get a
  zero-width real space (`WordGap` in parts.tsx, `.cv-wsp`) or they extract as one glued word.
  Rows of items (meta, main-column languages) are inline-block, not flex, so each item's text
  stays in order. The PDF title is `documentTitle(doc)` (`src/core/export/title.ts`), set in
  `/render` and in `src/server/pdf.ts`. `tests/e2e/ats.spec.ts` checks all this for every template.
- ATS research (phase 10): Israeli agencies use Niloosoft (Hunter), Comeet, Adam, Civi etc.;
  parsers Textkernel, RChilli, Sovren, HireAbility. Hebrew PDF text is reversed by
  pdfminer-type tools whatever made the PDF; DOCX stores logical text and is the safest format.
- No italics and no letter-spacing for Hebrew text (only `[lang="en"]`).
- Dates: `theme.datePosition` — `"above"` is the date on its own line between the section title /
  previous entry and the entry's title (owner's preference; default for Hebrew, schema v3 moved
  Hebrew `"start"` documents to it), `"start"` is a date column at the inline start, `"end"` is at
  the end of the title line (default for English). Side columns use "above"; Timeline's axis forces
  its own placement. Word export: a date paragraph with keepNext for `"above"`, "date<TAB>title"
  with a hanging indent for `"start"`.
- Hebrew: the side column (skills, languages) is always on the **right** (owner's request). base.css
  flips `.cv-2col-body` in `[dir="rtl"]` pages (`order: -1`, DOM keeps main first); templates with a
  divider hairline move it to the other edge in RTL. `visual.spec.ts` checks every two-column template.
- Section `placement` ("auto" | "main" | "side"): the section menu's "move to side/main column"
  (two-column templates only) sets it; "auto" means the template's default column.
- Israeli defaults (owner's request): Hebrew titles "תמצית", "כישורים"; order summary → experience →
  education → projects → courses → skills → languages → military (military last, owner's request); side columns hold only skills and
  languages (plus "פרטים אישיים"). Old default titles are still recognised (`LEGACY_DEFAULT_TITLES`).
- Hebrew writing content uses action nouns (תכנון, הובלת, הפחתת), not first person.

**Rendering and pagination**
- One renderer everywhere: `PagedDocument` (preview, thumbnails, `/render`, PDF, print,
  share page). Blocks are measured in hidden frames and packed into fixed-size pages;
  headings keep with their first item. Test locators must target the visible copy:
  `.cv-pages .cv-page`, never bare `.cv-page` (hidden measuring copies exist).
- Templates: `TemplateDefinition` with `build(ctx)` → header/main/side blocks and a
  `Frame`. Two-column templates use `TwoColumnFrame`; when the side column is empty
  (e.g. letters) the page gets `cv-no-side` and uses the full width.
- Letters render inside the linked CV's template frame (`letterAsCv` + `letterBlocks`).

**PDF**: POST `/api/pdf` → Playwright opens `/render` with `window.__CV_DOC__`, waits for
`__RENDER_DONE__`, prints. Same-origin only. If Chromium is unavailable (e.g. Vercel free)
the route returns 503 and the client falls back to the browser's print dialog
("Save as PDF"). Linux needs `LANG=C.UTF-8` for Hebrew download file names (set in
playwright.config.ts).

**Word export** (`src/core/export/docx.ts`): simplified single column, RTL paragraphs for
Hebrew, explicit run directions + LRM/RLM pinning, NBSP inside number-only runs.
**Length history (owner feedback):** first Word came out 2 pages vs 1 PDF page → spacing was
compacted; then it was too short with a big bottom gap → now density 1.0 for one-column,
0.9 for two-column, and per-template `wordDensity` in meta.ts (Minimal 0.85, Compact 0.8,
Engineer 0.76, Executive 0.76, Glow 0.82). `tests/e2e/docx-fit.spec.ts` (needs LibreOffice) enforces: a one-page CV is
one page in Word and fills > 78% of it. Don't change spacing without running it.

**Storage, sync and security**
- Local-first: IndexedDB (Dexie) is what the app works with. Cloud is optional and turned
  on by `SUPABASE_URL` + `SUPABASE_PUBLISHABLE_KEY`, read **on the server at request time**
  (`src/lib/cloud-config.ts`) and passed to the client by the root layout; without them no
  account UI appears.
- Sync: newer `updatedAt` wins per record; deletions are tombstones (`tomb:<kind>:<id>` in
  the settings table); conflicts keep the losing version as a snapshot in version history.
  Any change to a record must bump its `updatedAt` (e.g. tracker reorders do).
- `supabase/schema.sql`: RLS — users read/write only their own rows; visitors have no table
  access; shares are readable only via `get_share(token)` (128-bit random token, not
  listable). Never use a service-role key in the app. Rich-text links are limited to
  http(s)/mailto/tel (`safeHref`).

**Editor store**: `createDocumentStore<D>()` factory — `useEditorStore` (CVs) and
`useLetterStore` (letters) share undo/redo (edits coalesce by key), autosave (700 ms) and
version history (auto snapshot ≤ every 10 min, keep 20).

**Import**: `parse-cv.ts` is conservative and never drops text (unplaced lines go to a
"check" section). Our own exports must round-trip (unit + e2e tests) — keep that passing
when changing templates or the parser.

## Testing notes and pitfalls

- Kill stale servers before e2e (`pkill -f "next start"; pkill -f next-server; pkill -f mock-supabase`):
  Playwright reuses an existing server on the port, which may be an old build.
- Radix menus/dialogs animate out: wait for `menu`/`dialog` count 0 before reopening.
- Visual baselines are Linux PNGs (`tests/e2e/visual.spec.ts-snapshots`); regenerate with
  `npx playwright test visual --update-snapshots` after intentional design changes and look
  at them. On Windows they differ (fonts/hinting) — see README.
- `docx-fit` skips without LibreOffice; `test:db` needs PostgreSQL (`initdb`, runs as the
  `postgres` user when root).
- New UI strings: add to **both** `src/messages/he.json` and `en.json` (identical keys).
- E2E for accounts runs against `tests/e2e/mock-supabase.mjs` (auth + PostgREST subset);
  extend it if the app starts calling new Supabase endpoints.

## Git and releases

- Development happened on branch `claude/bilingual-cv-builder-c9dr3p`, merged into `main`
  through pull requests. `main` is the released code.
- Versions follow SemVer with tags `vX.Y.Z` and GitHub Releases. **Releases are automatic**:
  `.github/workflows/release.yml` creates the tag and the Release (notes = that version's
  section of `CHANGELOG.md`, extracted by `.github/scripts/release-notes.mjs`) when the
  version in package.json changes on `main`. To release: add a `## [X.Y.Z] - date` section
  to CHANGELOG.md (move items from Unreleased), bump `version` (`npm version X.Y.Z
  --no-git-tag-version`), PR into `main`, merge. The owner does not want to do release
  steps by hand. Cloud sessions here cannot create releases or push tags directly (blocked
  for this session type); the workflow is the way.
- Commit messages: a short summary line, then what changed and why.
- `test-output/` (generated PDFs/DOCX/screenshots) is git-ignored.
