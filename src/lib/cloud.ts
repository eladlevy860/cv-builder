"use client";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { CloudConfig } from "./cloud-config";

/**
 * Optional cloud backend (Supabase): accounts, sync and share links. The
 * settings come from the server (see cloud-config.ts) through
 * `configureCloud`, which the CloudProvider calls before anything uses the
 * client. Without them the app is fully local, exactly as before.
 */
let config: CloudConfig | null = null;
let client: SupabaseClient | null = null;

export function configureCloud(c: CloudConfig | null) {
  if (!c || (config && config.url === c.url && config.key === c.key)) return;
  config = c;
  client = null;
}

export function isCloudConfigured(): boolean {
  return !!config;
}

export function getSupabase(): SupabaseClient | null {
  if (!config) return null;
  client ??= createClient(config.url, config.key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
  return client;
}
