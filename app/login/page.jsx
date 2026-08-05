"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { AuthShell, Field, inputCls } from "@/components/AuthShell";

/**
 * app/login/page.jsx
 *
 * middleware.js redirects unauthenticated visitors here with ?next=…,
 * so this page has to exist for the admin routes to work at all.
 */

function LoginForm() {
  const params = useSearchParams();
  const next = params.get("next") || "/admin/import";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const supabase = createClient();
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (signInError) {
        // Deliberately vague: saying "no account with that email" tells an
        // attacker which addresses are registered.
        setError(
          signInError.message === "Invalid login credentials"
            ? "That email and password don't match an account."
            : signInError.message
        );
        return;
      }
      // Full reload so middleware picks up the fresh session cookie.
      window.location.assign(next);
    } catch (err) {
      setError(err.message ?? "Something went wrong. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell>
      <h1 className="font-display text-[2rem] font-normal text-navy">Sign in</h1>
      <p className="mb-8 mt-2 text-[0.95rem] leading-relaxed text-ink/55">
        Admin tools for Discover Costa Rica.
      </p>

      <form onSubmit={handleSubmit} noValidate>
        <Field label="Email" htmlFor="email">
          <input
            id="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            className={inputCls}
          />
        </Field>

        <Field label="Password" htmlFor="password">
          <div className="relative">
            <input
              id="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className={`${inputCls} pr-12`}
            />
            <button
              type="button"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? "Hide password" : "Show password"}
              className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg p-2 text-ink/40 hover:text-ink/70"
            >
              {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
            </button>
          </div>
        </Field>

        {error && (
          <p role="alert" className="mb-5 rounded-xl bg-[#B3261E]/[0.07] px-4 py-3 text-[0.88rem] leading-relaxed text-[#7D1A15]">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={busy}
          className="inline-flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-[green] text-[0.85rem] font-semibold uppercase tracking-[0.09em] text-white transition-all hover:bg-green-hi disabled:opacity-45 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[green]"
        >
          {busy ? (<><Loader2 size={17} className="animate-spin" /> Signing in…</>) : "Sign in"}
        </button>
      </form>

      <p className="mt-7 text-center text-[0.9rem] text-ink/55">
        No account yet?{" "}
        <Link href="/signup" className="font-semibold text-[green] underline underline-offset-4">
          Create one
        </Link>
      </p>
    </AuthShell>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={null}>
      <LoginForm />
    </Suspense>
  );
}
