import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";

/**
 * app/auth/confirm/route.js
 *
 * Where the emailed confirmation link lands. It exchanges the one-time
 * token for a session cookie, which is what makes the browser and the
 * server agree that you're signed in.
 *
 * Without this route the confirmation link 404s and the account stays
 * unconfirmed, which is the usual reason a new signup can't log in.
 */

export async function GET(request) {
  const { searchParams, origin } = new URL(request.url);
  const token_hash = searchParams.get("token_hash");
  const type = searchParams.get("type");
  // Only same-site paths. "next" is appended to origin, so a value like
  // "@evil.example" or "//evil.example" would otherwise send the visitor
  // to another site after signing in.
  const requested = searchParams.get("next");
  const next = /^\/(?![\/\\])/.test(requested ?? "") ? requested : "/admin/import";
  // Members go back to the member sign-in page on a bad link; admins to /login.
  const retry = next.startsWith("/members") ? "/members/sign-in" : "/login";

  if (!token_hash || !type) {
    return NextResponse.redirect(`${origin}${retry}?error=invalid-link`);
  }

  const cookieStore = await cookies();
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (list) =>
          list.forEach(({ name, value, options }) => cookieStore.set(name, value, options)),
      },
    }
  );

  const { error } = await supabase.auth.verifyOtp({ type, token_hash });

  if (error) {
    // Expired or already used — both are common and both mean "request a new one".
    return NextResponse.redirect(`${origin}${retry}?error=link-expired`);
  }

  return NextResponse.redirect(`${origin}${next}`);
}
