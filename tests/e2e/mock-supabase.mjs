// A small stand-in for Supabase, for end-to-end tests of accounts, sync and share links.
// It implements only what the app calls: Auth (sign up, sign in, refresh, user, sign out,
// password reset) and PostgREST on the tables of supabase/schema.sql (select, upsert, delete,
// and the get_share function). Each signed-in user sees only their own rows, like the real
// Row Level Security policies. Data lives in memory. Usage: node tests/e2e/mock-supabase.mjs [port]
import http from "node:http";
import crypto from "node:crypto";

const PORT = Number(process.argv[2] ?? process.env.MOCK_SUPABASE_PORT ?? 54399);
const users = new Map(); // email -> { id, email, password }
const refreshTokens = new Map(); // token -> user id
const tables = { documents: new Map(), applications: new Map(), shares: new Map() }; // key -> row

const b64url = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
function jwt(user) {
  const now = Math.floor(Date.now() / 1000);
  return `${b64url({ alg: "HS256", typ: "JWT" })}.${b64url({ sub: user.id, email: user.email, role: "authenticated", aud: "authenticated", iat: now, exp: now + 3600 })}.c2lnbmF0dXJl`;
}
function userOf(req) {
  const token = (req.headers.authorization ?? "").replace(/^Bearer /, "");
  try {
    const claims = JSON.parse(Buffer.from(token.split(".")[1] ?? "", "base64url").toString());
    return [...users.values()].find((u) => u.id === claims.sub) ?? null;
  } catch {
    return null;
  }
}
function publicUser(u) {
  const t = new Date().toISOString();
  return { id: u.id, aud: "authenticated", role: "authenticated", email: u.email, email_confirmed_at: t, created_at: t, updated_at: t, app_metadata: { provider: "email" }, user_metadata: {}, identities: [] };
}
function session(u) {
  const refresh = crypto.randomUUID();
  refreshTokens.set(refresh, u.id);
  return { access_token: jwt(u), token_type: "bearer", expires_in: 3600, expires_at: Math.floor(Date.now() / 1000) + 3600, refresh_token: refresh, user: publicUser(u) };
}

function send(res, status, body, headers = {}) {
  res.writeHead(status, { "content-type": "application/json", ...headers });
  res.end(body === undefined ? "" : JSON.stringify(body));
}
const authError = (res, status, code, msg) => send(res, status, { code: status, error_code: code, msg });

function filters(url) {
  const out = [];
  for (const [k, v] of url.searchParams) {
    if (["select", "order", "offset", "limit", "on_conflict", "columns"].includes(k)) continue;
    const m = /^eq\.(.*)$/.exec(v);
    if (m) out.push([k, m[1]]);
  }
  return out;
}
const keyOf = (table, row) => (table === "shares" ? row.token : `${row.user_id}|${row.id}`);

async function body(req) {
  let s = "";
  for await (const c of req) s += c;
  return s ? JSON.parse(s) : null;
}

const server = http.createServer(async (req, res) => {
  const cors = {
    "access-control-allow-origin": req.headers.origin ?? "*",
    "access-control-allow-headers": req.headers["access-control-request-headers"] ?? "*",
    "access-control-allow-methods": "GET,POST,PATCH,PUT,DELETE,OPTIONS",
    "access-control-expose-headers": "content-range, x-supabase-api-version",
  };
  for (const [k, v] of Object.entries(cors)) res.setHeader(k, v);
  if (req.method === "OPTIONS") return send(res, 204);
  const url = new URL(req.url, `http://localhost:${PORT}`);
  const path = url.pathname;
  try {
    // ---------------------------------------------------------------- test helpers
    if (path === "/__reset") {
      users.clear();
      refreshTokens.clear();
      for (const t of Object.values(tables)) t.clear();
      return send(res, 200, {});
    }
    if (path === "/__dump") return send(res, 200, Object.fromEntries(Object.entries(tables).map(([k, v]) => [k, [...v.values()]])));

    // ---------------------------------------------------------------- auth
    if (path === "/auth/v1/signup" && req.method === "POST") {
      const { email, password } = await body(req);
      if (users.has(email)) return authError(res, 422, "user_already_exists", "User already registered");
      if (!password || password.length < 6) return authError(res, 422, "weak_password", "Password should be at least 6 characters.");
      const u = { id: crypto.randomUUID(), email, password };
      users.set(email, u);
      return send(res, 200, session(u)); // like a project with "Confirm email" turned off
    }
    if (path === "/auth/v1/token" && req.method === "POST") {
      const b = await body(req);
      if (url.searchParams.get("grant_type") === "password") {
        const u = users.get(b.email);
        if (!u || u.password !== b.password) return authError(res, 400, "invalid_credentials", "Invalid login credentials");
        return send(res, 200, session(u));
      }
      if (url.searchParams.get("grant_type") === "refresh_token") {
        const id = refreshTokens.get(b.refresh_token);
        const u = [...users.values()].find((x) => x.id === id);
        if (!u) return authError(res, 400, "refresh_token_not_found", "Invalid Refresh Token");
        return send(res, 200, session(u));
      }
    }
    if (path === "/auth/v1/user" && req.method === "GET") {
      const u = userOf(req);
      return u ? send(res, 200, publicUser(u)) : authError(res, 401, "bad_jwt", "invalid JWT");
    }
    if (path === "/auth/v1/logout") return send(res, 204);
    if (path === "/auth/v1/recover") return send(res, 200, {});

    // ---------------------------------------------------------------- rest
    if (path === "/rest/v1/rpc/get_share" && req.method === "POST") {
      const { share_token } = await body(req);
      return send(res, 200, tables.shares.get(share_token)?.data ?? null);
    }
    const m = /^\/rest\/v1\/(documents|applications|shares)$/.exec(path);
    if (m) {
      const table = m[1];
      const u = userOf(req);
      // Row Level Security: signed-in users only, and only their own rows.
      if (!u) return send(res, 401, { message: "permission denied" });
      const mine = [...tables[table].values()].filter((r) => r.user_id === u.id && filters(url).every(([k, v]) => String(r[k]) === v));
      if (req.method === "GET") {
        const cols = (url.searchParams.get("select") ?? "*").split(",");
        let rows = mine;
        const order = url.searchParams.get("order");
        if (order) rows = [...rows].sort((a, b) => String(a[order.split(".")[0]]).localeCompare(String(b[order.split(".")[0]])));
        const offset = Number(url.searchParams.get("offset") ?? 0);
        const limit = Number(url.searchParams.get("limit") ?? 1000);
        rows = rows.slice(offset, offset + limit).map((r) => (cols[0] === "*" ? r : Object.fromEntries(cols.map((c) => [c, r[c] ?? null]))));
        return send(res, 200, rows);
      }
      if (req.method === "POST") {
        const b = await body(req);
        for (const raw of Array.isArray(b) ? b : [b]) {
          const row = { ...raw, user_id: raw.user_id ?? u.id };
          if (row.user_id !== u.id) return send(res, 403, { message: "new row violates row-level security policy" });
          // The database stores timestamps in its own format.
          if (row.updated_at) row.updated_at = new Date(row.updated_at).toISOString().replace("Z", "+00:00");
          const key = keyOf(table, row);
          const existing = tables[table].get(key);
          if (existing && existing.user_id !== u.id) return send(res, 403, { message: "row-level security" });
          tables[table].set(key, { ...(existing ?? {}), ...row });
        }
        return send(res, 201);
      }
      if (req.method === "DELETE") {
        for (const r of mine) tables[table].delete(keyOf(table, r));
        return send(res, 204);
      }
    }
    send(res, 404, { message: `mock-supabase: ${req.method} ${path} is not implemented` });
  } catch (e) {
    send(res, 500, { message: String(e) });
  }
});

server.listen(PORT, () => console.log(`mock-supabase listening on ${PORT}`));
