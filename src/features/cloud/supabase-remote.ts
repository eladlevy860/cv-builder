import type { SupabaseClient } from "@supabase/supabase-js";
import type { SyncKind } from "@/core/storage/adapter";
import type { RemoteRow, RemoteShare, RemoteStore } from "@/core/sync/engine";

const PAGE = 500;

type Row = { id: string; data: unknown; deleted: boolean; updated_at: string };

/** The signed-in user's rows in Supabase (tables from supabase/schema.sql). Row Level Security limits every query to this user. */
export function supabaseRemote(sb: SupabaseClient, userId: string): RemoteStore {
  return {
    async list(kind: SyncKind) {
      const out: RemoteRow[] = [];
      for (let from = 0; ; from += PAGE) {
        const { data, error } = await sb.from(kind).select("id, data, deleted, updated_at").order("id").range(from, from + PAGE - 1);
        if (error) throw error;
        const rows = (data ?? []) as Row[];
        out.push(...rows.map((r) => ({ id: r.id, data: r.data, deleted: r.deleted, updatedAt: r.updated_at })));
        if (rows.length < PAGE) return out;
      }
    },

    async push(kind: SyncKind, rows: RemoteRow[]) {
      if (!rows.length) return;
      const { error } = await sb.from(kind).upsert(
        rows.map((r) => ({ user_id: userId, id: r.id, data: r.deleted ? null : r.data, deleted: r.deleted, updated_at: r.updatedAt })),
        { onConflict: "user_id,id" },
      );
      if (error) throw error;
    },

    async listShares() {
      const { data, error } = await sb.from("shares").select("token, document_id");
      if (error) throw error;
      return ((data ?? []) as Array<{ token: string; document_id: string }>).map((s): RemoteShare => ({ token: s.token, documentId: s.document_id }));
    },

    async putShare(s) {
      const { error } = await sb
        .from("shares")
        .upsert({ user_id: userId, token: s.token, document_id: s.documentId, data: s.data, updated_at: new Date().toISOString() }, { onConflict: "token" });
      if (error) throw error;
    },

    async deleteShare(documentId: string) {
      const { error } = await sb.from("shares").delete().eq("document_id", documentId);
      if (error) throw error;
    },
  };
}

/** Anyone with a link: one shared document by its token (the database function `get_share`). */
export async function fetchShare(sb: SupabaseClient, token: string): Promise<unknown | null> {
  const { data, error } = await sb.rpc("get_share", { share_token: token });
  if (error) throw error;
  return data ?? null;
}
