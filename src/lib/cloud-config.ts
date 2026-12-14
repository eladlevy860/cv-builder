/**
 * Supabase settings, read on the server at request time (so a deployment
 * can change them without rebuilding) and handed to the browser by the
 * root layout. Both values are public by design; access is enforced by
 * Row Level Security in the database (supabase/schema.sql).
 *
 *   SUPABASE_URL               https://<project>.supabase.co
 *   SUPABASE_PUBLISHABLE_KEY   the project's publishable key (or the legacy "anon" key)
 *
 * The NEXT_PUBLIC_ names work too. Without them the app is fully local.
 */
export type CloudConfig = { url: string; key: string };

export function readCloudConfig(): CloudConfig | null {
  const url = process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.SUPABASE_PUBLISHABLE_KEY ??
    process.env.SUPABASE_ANON_KEY ??
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ??
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return url && key ? { url: url.replace(/\/+$/, ""), key } : null;
}
