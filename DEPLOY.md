# Publishing the CV builder for free (Supabase + Vercel)

This puts the app online so friends can use it, with accounts, sync between devices and
share links. It uses the free plans of two services. It does **not** use any AI or API that
costs money. Free-plan terms change over time; check each service's pricing page when you
sign up.

What you'll end up with:

- `https://<your-app>.vercel.app`: the app. Anyone can use it locally without an account;
  signing in adds sync and share links.
- A Supabase project: accounts and the database (each user can only read their own data).

You need: a GitHub account (the code is already on GitHub), about 20 minutes.

---

## 1. Supabase: accounts and database

1. Go to **supabase.com**, sign up (free), and create a **New project**. Pick a name, a
   strong database password (save it somewhere; the app doesn't need it), and the region
   closest to you (e.g. *Central EU* for Israel).
2. When the project is ready, open **SQL Editor → New query**, paste the whole content of
   [`supabase/schema.sql`](supabase/schema.sql) from this repository, and click **Run**.
   It should say *Success. No rows returned*. (Running it again later is safe.)
3. Open **Authentication → Sign In / Providers → Email** (the name of this page may differ
   slightly) and decide on **Confirm email**:
   - **On** (default, recommended): new users get an email with a link to confirm the
     account. Supabase's built-in email sender is meant for testing and allows only a few
     emails per hour, which is fine for a handful of friends.
   - **Off**: accounts work right away, no email. Simpler, but anyone can sign up with an
     address that isn't theirs.
4. Open **Project Settings → API** (or **API Keys**) and copy:
   - the **Project URL**, like `https://abcdefgh.supabase.co`
   - the **publishable key** (`sb_publishable_…`), or, on older projects, the **anon public** key.

   Both are safe to put in a website. **Never** use the `service_role` / secret key anywhere
   in this app.

## 2. Vercel: the website

1. Go to **vercel.com** and sign up with your GitHub account (the free **Hobby** plan is
   for personal, non-commercial projects, which this is).
2. **Add New → Project**, choose the `cv-builder` repository and **Import**.
   - If your work is on the branch `claude/bilingual-cv-builder-c9dr3p` and not yet on
     `main`, either merge it into `main` first, or, after the first deploy, set that branch as
     the production branch under **Settings → Environments → Production → Branch Tracking**.
3. Before clicking **Deploy**, open **Environment Variables** and add:

   | Name | Value |
   |---|---|
   | `SUPABASE_URL` | the Project URL from step 1.4 |
   | `SUPABASE_PUBLISHABLE_KEY` | the publishable (or anon) key from step 1.4 |

4. Click **Deploy**. After a minute or two you get the address, like
   `https://cv-builder-xyz.vercel.app`.

## 3. Connect the two

Back in Supabase, **Authentication → URL Configuration**:

- **Site URL**: your Vercel address, e.g. `https://cv-builder-xyz.vercel.app`
- **Redirect URLs**: add `https://cv-builder-xyz.vercel.app/**`

This makes the confirmation and password-reset emails open your app.

## 4. Check it

1. Open your Vercel address. Create a CV.
2. Click **Sign in → Create account**. Confirm the email if you left confirmation on, then
   sign in. The account button shows *Synced just now*.
3. Open the same address on your phone (or another browser), sign in: the CV appears.
4. On a CV card, open the menu → **Share link… → Create link**, and open the link in a
   private window: it shows the CV without signing in.
5. In Supabase, **Table Editor → documents** shows one row per document. You can't read
   other users' rows from the app; the security rules are in `supabase/schema.sql` and
   tested by `npm run test:db`.

## What works differently online

- **PDF download.** Vercel's free servers can't run the headless Chrome that makes the
  server-side PDF. The app notices and opens the browser's print dialog instead: choose
  **Save as PDF**. The result looks the same, because it is the same page. If you want the
  one-click PDF, run the app with Docker on a server instead (see the README, *Deploying*).
- **Word export, import, everything else**: run in the browser and work as on your computer.

## Running locally with accounts

To try accounts on your own computer, create a file `.env.local` next to `package.json`
(copy `.env.example`), fill in the two values, and run `npm run dev`. Add
`http://localhost:3000/**` to the Supabase **Redirect URLs** as well.

## If something goes wrong

- **"Sync failed"** in the account menu: the menu shows the error under it. Most often the
  schema wasn't run (step 1.2) or the key is the wrong one. Your work is safe in the
  browser either way, and syncs once it's fixed.
- **No confirmation email**: check spam; the built-in sender allows only a few emails per
  hour. Or turn off **Confirm email** (step 1.3).
- **Supabase project paused**: free projects that aren't used for a while can be paused.
  Open the Supabase dashboard and resume it. Everyone's documents are also still in their
  own browsers.
