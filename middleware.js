import { createServerClient } from "@supabase/ssr";
import { NextResponse } from "next/server";

/**
 * middleware.js  (project root)
 *
 * Does two jobs:
 *
 * 1. Refreshes the Supabase session cookie on every matched request.
 *    Without this, Server Components see expired tokens and users get
 *    logged out at random intervals.
 *
 * 2. Redirects anonymous users away from /admin pages and from /members
 *    (to /members/sign-in), and signed-in users away from the sign-in pages.
 *
 * This is a convenience layer, NOT the security boundary. Middleware can
 * be bypassed by calling the API route directly, which is exactly why
 * /api/import/hotels re-checks with requireAdmin() on every request.
 * Never let middleware be the only thing standing between a stranger and
 * your database.
 */

export async function middleware(request) {
  let response = NextResponse.next({ request: { headers: request.headers } });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (list) => {
          list.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request: { headers: request.headers } });
          list.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    }
  );

  // getUser() revalidates the token; getSession() would just trust the cookie.
  const { data: { user } } = await supabase.auth.getUser();

  const path = request.nextUrl.pathname;
  const isAdminPage = path.startsWith("/admin");

  if (isAdminPage && !user) {
    const login = request.nextUrl.clone();
    login.pathname = "/login";
    login.searchParams.set("next", path);
    return NextResponse.redirect(login);
  }

  const isMemberSignIn = path === "/members/sign-in";
  const isMembersPage = (path === "/members" || path.startsWith("/members/")) && !isMemberSignIn;

  if (isMembersPage && !user) {
    return NextResponse.redirect(new URL("/members/sign-in", request.url));
  }

  if (isMemberSignIn && user) {
    return NextResponse.redirect(new URL("/members", request.url));
  }

  if (path === "/login" && user) {
    const next = request.nextUrl.searchParams.get("next") ?? "/admin/import";
    return NextResponse.redirect(new URL(next, request.url));
  }

  return response;
}

export const config = {
  matcher: [
    "/admin/:path*",
    "/login",
    // Everything except static assets and images — keeps sessions fresh.
    // Everything except API routes, static assets and images. API routes run
    // their own auth check, so middleware there is wasted latency.
    "/((?!api|_next/static|_next/image|favicon.ico|images|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
