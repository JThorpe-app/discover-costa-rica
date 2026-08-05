"use client";

import { useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { Eye, EyeOff, Loader2, MailCheck } from "lucide-react";
import { AuthShell, Field, inputCls } from "@/components/AuthShell";

/**
 * app/signup/page.jsx
 *
 * Creates an account. It does NOT grant admin — that's a separate step in
 * 003_admin_users.sql, which is the point: a new account can sign in and
 * do nothing until you grant it.
 *
 * If "Confirm email" is on in Supabase (Authentication → Providers → Email),
 * signUp returns no session and the user must click the emailed link, which
 * lands on /auth/confirm.
 */

const MIN_PASSWORD = 8;

export default function SignUpPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [sent, setSent] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError(null);

    if (!email.includes("@")) return setError("That email address looks incomplete.");
    if (password.length < MIN_PASSWORD)
      return setError(`Use at least ${MIN_PASSWORD} characters for the password.`);
    if (password !== confirm) return setError("The two passwords don't match.");

    setBusy(true);
    try {
      const supabase = createClient();
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: { emailRedirectTo: `${window.location.origin}/auth/confirm` },
      });

      if (signUpError) {
        setError(signUpError.message);
        return;
      }

      // Session present → email confirmation is off, they're already in.
      if (data.session) {
        window.location.assign("/admin/import");
        return;
      }
      setSent(true);
    } catch (err) {
      setError(err.message ?? "Something went wrong. Try again.");
    } finally {
      setBusy(false);
    }
  };

  if (sent) {
    return (
      <AuthShell>
        <div className="text-center">
          <MailCheck size={38} className="mx-auto mb-5 text-green" aria-hidden="true" />
          <h1 className="font-display text-[2rem] font-normal text-navy">Check your email</h1>
          <p className="mx-auto mt-3 max-w-[38ch] leading-relaxed text-ink/55">
            We sent a confirmation link to <b className="text-navy">{email}</b>. Click it to
            finish creating your account.
          </p>
          <p className="mt-6 text-[0.85rem] text-ink/45">
            Nothing after a minute? Check spam, or{" "}
            <button onClick={() => setSent(false)} className="font-semibold text-green underline underline-offset-4">
              try a different address
            </button>
            .
          </p>
        </div>
      </AuthShell>
    );
  }

  return (
    <AuthShell>
      <h1 className="font-display text-[2rem] font-normal text-navy">Create an account</h1>
      <p className="mb-8 mt-2 text-[0.95rem] leading-relaxed text-ink/55">
        For the Discover Costa Rica admin tools. Admin access is granted separately after the
        account exists.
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
              autoComplete="new-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={`At least ${MIN_PASSWORD} characters`}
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

        <Field label="Confirm password" htmlFor="confirm">
          <input
            id="confirm"
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
            required
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
            className={inputCls}
          />
        </Field>

        {error && (
          <p role="alert" className="mb-5 rounded-xl bg-[#B3261E]/[0.07] px-4 py-3 text-[0.88rem] leading-relaxed text-[#7D1A15]">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={busy}
          className="inline-flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-green text-[0.85rem] font-semibold uppercase tracking-[0.09em] text-white transition-all hover:bg-green-hi disabled:opacity-45 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-green"
        >
          {busy ? (<><Loader2 size={17} className="animate-spin" /> Creating account…</>) : "Create account"}
        </button>
      </form>

      <p className="mt-7 text-center text-[0.9rem] text-ink/55">
        Already have an account?{" "}
        <Link href="/login" className="font-semibold text-green underline underline-offset-4">
          Sign in
        </Link>
      </p>
    </AuthShell>
  );
}
