import { createBrowserClient } from "@supabase/ssr";

/**
 * Browser client. Use this, not createClient from @supabase/supabase-js.
 *
 * The plain client keeps the session in localStorage, which the server can't
 * read — middleware and requireAdmin() would then see every request as
 * anonymous while the browser thinks you're signed in. createBrowserClient
 * uses cookies, which both sides can read.
 */
export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
  );
}
