# Changelog

All notable changes to this project are documented here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Planned
- Optional AI assistant (Phase 7, on hold): each user's own Anthropic API key, sent directly from the browser; suggestions shown as accept/reject changes.

## [1.2.0] - 2026-12-15

Dates above the details, a side-column switch, and CVs that applicant tracking systems read in the right order.

### Added
- **Date on its own line above the details** ("Above the details" in the design panel): section title, then the date, then the role and its bullets. It is the new default for Hebrew CVs; Word export follows it (a date paragraph kept with the entry below it).
- **Move a section to the side column** (or back) from the section menu in two-column templates — for example Education next to skills and languages.
- ATS tab: advice on which file to send (Word is the safest for Israeli agencies and older systems; send the format the ad asks for).
- End-to-end ATS test: every template's PDF is read back in reading order (bullets with their job, contacts separated, document title).

### Changed
- **Hebrew: skills and languages are always on the right.** Compact, Engineer and Monogram used to put their side column on the left in Hebrew; every two-column template now shows it on the right (English is unchanged).
- Default section order puts Projects and Courses & Certifications above Military Service, which now comes last.
- Side columns show dates on their own line too, and the location under the place name.
- Shorter Hebrew sample CV so it still fits one page with dates above.
- Document schema version 3: Hebrew documents that used the date column move to "above"; English documents keep their setting. Section order in existing documents is your data and is not changed.

### Fixed
- PDF text order for applicant tracking systems: bullets now come right after the job they belong to (they were collected at the end of the page by some readers), contact details, skills and languages no longer run together into one word, and language/meta rows keep each item's text in order.
- The PDF's document title is now "<name> – קורות חיים" / "<name> – CV" instead of the app's name.
- Landing page said there were 10 templates; there are 16.
- Executive and Glow Hebrew CVs fit one page in Word.

## [1.1.0] - 2026-12-15

Hebrew-first polish: Israeli CV conventions by default and six new templates.

### Added
- **Six new templates** (16 in total): **Formal** (the common Israeli layout: centered header, one contact line with bars, shaded section strips), **Executive** (dark side column with photo, name and details, round section icons, language level bars), **Angle** (diagonal-cut colored header), **Monogram** (initials in a double ring, contact strip, narrow skills column), **Ribbon** (section titles on ribbons running in from the page edge) and **Glow** (gradient header, pill titles, soft tinted column).
- **Date position** in the design panel: a date column at the start of each entry (right in Hebrew — the Israeli convention and the new default for Hebrew CVs) or at the end of the title line (the English default). Word export follows it (date, tab, and a hanging indent so the entry lines up beside the date).

### Changed
- Hebrew section titles follow Israeli CV builders: "תמצית" (was "תמצית מקצועית"), "כישורים" (was "כישורים ויישומי מחשב"), "מידע נוסף" for an extra section. Titles you typed yourself are kept.
- Side columns hold only skills and languages by default (courses, awards and references moved to the main column); sidebars start with a "פרטים אישיים" / "Personal Details" heading; sidebar skills are shown as tags.
- Sample CVs: more natural Hebrew wording; courses come before skills and languages.
- Template polish: no letter-spacing on Hebrew headings (spaced Hebrew letters read badly), number-only runs such as "(2023–2025)" never break across lines, tighter skill rows, a more compact Professional Header.
- Document schema version 2 (adds `theme.datePosition`); older documents, backups and synced copies are upgraded automatically (Hebrew → date column, English → end of line).

### Fixed
- Dashboard cards in a row have the same height (a long template name no longer wraps and makes one card taller), and the card no longer nests links (a warning in development).
- Import reads a date at the start of a line ("2019 – 2022 Engineer, Acme"), as produced by the new date column.

## [1.0.0] - 2026-12-14

First release: a bilingual (Hebrew / English) CV builder with first-class right-to-left support.

### Added
- **Documents and editor:** CVs in Hebrew (RTL) or English (LTR) with all common sections, including Military Service; split-screen editor with a live, paginated A4/Letter preview; drag and drop; autosave; undo/redo; version history (automatic and named versions); Hebrew/English app interface with full RTL mirroring; dark mode.
- **Templates:** ten original templates (Classic, Modern Sidebar, Minimal, Professional Header, Compact, Timeline, Engineer, Elegant, Bold, Student / Academic) that all mirror correctly in Hebrew; design panel (colors, Hebrew-capable fonts, size, spacing, margins, page size, heading style, photo and icons); template picker that shows your own CV in every template; page-length warnings with "fit on N pages".
- **Export:** PDF rendered by headless Chromium (identical to the preview), print / Save as PDF, Word (.docx) with right-to-left Hebrew paragraphs, JSON backup and restore. Mixed Hebrew/English text (tool names, emails, phones, dates) is verified in the preview, the PDF and the Word file.
- **Writing help and ATS tools:** tips per section, bilingual action words and example bullets, live length and weak-opening hints, a completeness score with links to each issue, an ATS plain-text view, job-ad keyword matching that understands Hebrew prefixes, final letters and geresh, and "copy in the other language".
- **Cover letters** that use a linked CV's template, design and contact details, with PDF, print and Word export.
- **Job tracker:** kanban board (saved, applied, interview, offer, rejected) with drag and drop, keyboard moves, and the CV and cover letter sent for each application.
- **Import** a CV from PDF or Word, in the browser, with a review step (Hebrew PDFs are read in the right order; two-column layouts are supported).
- **Optional accounts** (Supabase, free tier): sync between devices with conflict-safe merging, and public read-only share links. Row Level Security keeps each user's data private. Off unless configured; the app is fully usable without an account.
- **Free deployment guide** ([DEPLOY.md](DEPLOY.md)) for Supabase + Vercel, and a Dockerfile for self-hosting with server-side PDF.
- **Tests:** unit tests (Vitest), end-to-end and visual snapshot tests of every template in both languages (Playwright), Word page-length checks (LibreOffice), and database security tests on PostgreSQL.
- **Automatic releases:** a GitHub Actions workflow publishes a GitHub Release with these notes whenever the version in `package.json` changes on `main`.

[Unreleased]: https://github.com/eladlevy860/cv-builder/compare/v1.1.0...HEAD
[1.1.0]: https://github.com/eladlevy860/cv-builder/releases/tag/v1.1.0
[1.0.0]: https://github.com/eladlevy860/cv-builder/releases/tag/v1.0.0
