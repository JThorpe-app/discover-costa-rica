import "server-only";
import { createClient } from "@supabase/supabase-js";

/**
 * Send a member their magic link. Used by /members/sign-in and by the
 * admin Approve / Resend invite actions, so there is one email template
 * (Supabase's Magic Link) and one way it can break.
 *
 * `service` is a service-role client. If the email has no account yet, one
 * is created already confirmed and with no password, so the emailed link
 * is the only way in; migration 010 links it to the members row.
 *
 * Throws on failure; callers decide what to tell the user.
 */
export async function sendMagicLink(service, email, origin) {
  const { error: createError } = await service.auth.admin.createUser({ email, email_confirm: true });
  // An existing account is fine: the magic link below signs it in.
  if (createError && !/already|exists|registered/i.test(createError.message)) throw createError;

  const anon = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    { auth: { persistSession: false, autoRefreshToken: false, flowType: "implicit" } }
  );
  const { error: sendError } = await anon.auth.signInWithOtp({
    email,
    options: { shouldCreateUser: false, emailRedirectTo: `${origin}/members` },
  });
  if (sendError) throw sendError;
}
