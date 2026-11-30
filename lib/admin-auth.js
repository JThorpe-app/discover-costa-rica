import "server-only";
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";

/**
 * lib/admin-auth.js
 *
 *   npm i @supabase/ssr
 *
 * Two ideas worth understanding before changing anything here.
 *
 * 1. getUser(), not getSession().
 *    getSession() reads the cookie and trusts it. On the server that is not
 *    good enough — a forged cookie passes. getUser() revalidates the JWT
 *    against Supabase Auth on every call. Slower, and correct.
 *
 * 2. app_metadata, not user_metadata.
 *    user_metadata is writable by the user with their own access token. A
 *    role stored there can be self-granted. app_metadata can only be written
 *    with the service role key, so it is the only safe place for a role
 *    claim. The admin_users table is a second, auditable source.
 *
 * The browser only ever sees the anon key. The service role key is read
 * from a non-public env var and never leaves the server.
 */

const ADMIN_ROLES = ["admin", "editor"];

/**
 * The brief asked for 403 on unauthorised access, so both the
 * not-signed-in and not-an-admin cases return 403 rather than
 * distinguishing 401. If you would rather signal them separately —
 * 401 tells a client "log in and retry", 403 says "don't bother" —
 * change UNAUTHENTICATED_STATUS to 401. Nothing else needs touching.
 */
const UNAUTHENTICATED_STATUS = 403;

/** Session-scoped client. Uses the ANON key — never the service role. */
export async function getServerSupabase() {
  const cookieStore = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (list) => {
          try {
            list.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
          } catch {
            // Called from a Server Component — middleware refreshes the
            // session instead. Safe to ignore.
          }
        },
      },
    }
  );
}

/**
 * Service-role client. Only ever created inside a request that has already
 * passed requireAdmin(). Bypasses RLS, so nothing else should call it.
 */
export function getServiceSupabase() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not set on the server.");
  if (process.env.NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY) {
    // Loud failure beats a silent leak: this env var must not exist.
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY is set. The service role key must never be exposed to the browser — remove it."
    );
  }
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

/**
 * The admin check, for pages, layouts and server actions as well as API
 * routes. Returns { ok: true, user, supabase } with a service-role client,
 * or { ok: false, status, error }. Fails closed: any error means no access.
 *
 *   const admin = await getAdmin();
 *   if (!admin.ok) ... // 401-style (not signed in), 403 or 503
 */
export async function getAdmin() {
  let user = null;

  try {
    const supabase = await getServerSupabase();
    const { data, error } = await supabase.auth.getUser();
    if (error || !data?.user) {
      return { ok: false, status: UNAUTHENTICATED_STATUS, error: "Sign in with an admin account to use this endpoint." };
    }
    user = data.user;
  } catch (err) {
    console.error("[admin-auth] session check failed:", err.message);
    return { ok: false, status: 503, error: "Authentication unavailable." };
  }

  // Source 1 — role claim in app_metadata (service-role writable only).
  const meta = user.app_metadata ?? {};
  const claimed = [meta.role, ...(Array.isArray(meta.roles) ? meta.roles : [])].filter(Boolean);
  let isAdmin = claimed.some((r) => ADMIN_ROLES.includes(r));

  // Source 2 — admin_users table, for granting access without touching auth metadata.
  if (!isAdmin) {
    try {
      const service = getServiceSupabase();
      const { data: row, error } = await service
        .from("admin_users")
        .select("role, revoked_at")
        .eq("user_id", user.id)
        .maybeSingle();
      if (error) throw error;
      isAdmin = Boolean(row && !row.revoked_at && ADMIN_ROLES.includes(row.role));
    } catch (err) {
      console.error("[admin-auth] admin_users lookup failed:", err.message);
      return { ok: false, status: 503, error: "Authorization check failed." };
    }
  }

  if (!isAdmin) {
    console.warn(`[admin-auth] denied: ${user.email ?? user.id}`);
    return { ok: false, status: 403, error: "This account does not have admin access." };
  }

  return { ok: true, user, supabase: getServiceSupabase() };
}

/**
 * Gate for admin-only API routes.
 *
 *   const auth = await requireAdmin();
 *   if (!auth.ok) return auth.response;
 *   // auth.user and auth.supabase (service role) are safe from here
 */
export async function requireAdmin() {
  const admin = await getAdmin();
  if (admin.ok) return admin;
  return { ok: false, response: NextResponse.json({ error: admin.error }, { status: admin.status }) };
}

/**
 * Gate for server actions: throws unless the caller is an admin. Server
 * actions are reachable by direct POST, so every one must call this first,
 * whatever page it is used from.
 */
export async function assertAdmin() {
  const admin = await getAdmin();
  if (!admin.ok) throw new Error(admin.error);
  return admin;
}
