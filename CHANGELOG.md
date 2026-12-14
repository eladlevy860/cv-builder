# Changelog

All notable changes to this project are documented here.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Planned
- Optional AI assistant (Phase 7, on hold): each user's own Anthropic API key, sent directly from the browser; suggestions shown as accept/reject changes.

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

[Unreleased]: https://github.com/eladlevy860/cv-builder/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/eladlevy860/cv-builder/releases/tag/v1.0.0
