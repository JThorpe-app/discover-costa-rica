"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useFormState, useFormStatus } from "react-dom";
import { Loader2, MailCheck } from "lucide-react";
import { AuthShell, Field, inputCls } from "@/components/AuthShell";
import { sendMemberLink, verifyMemberCode } from "@/app/members/actions";

/**
 * /members/sign-in — no passwords. The email carries a sign-in link and a
 * 6-digit code; either works. The code is for the installed iPhone app,
 * where links from Mail open in Safari instead of the app. middleware.js
 * sends signed-out visitors to /members here, and signed-in ones back.
 */

const LINK_ERRORS = {
  "link-expired": "That sign-in link has expired or was already used. Send yourself a new one.",
  "invalid-link": "That sign-in link wasn’t complete. Send yourself a new one.",
};

function SignInForm({ onRestart }) {
  const params = useSearchParams();
  const [state, action] = useFormState(sendMemberLink, null);
  const linkError = LINK_ERRORS[params.get("error")];

  if (state?.ok === true) return <CodeStep email={state.email} onRestart={onRestart} />;

  return (
    <>
      <h1 className="font-display text-[2rem] font-normal text-navy">Members</h1>
      <p className="mb-8 mt-2 text-[0.95rem] leading-relaxed text-ink/55">
        Enter the email you applied with. We’ll send you a sign-in link and code.
      </p>

      <form action={action} noValidate>
        <Field label="Email" htmlFor="member-email">
          <input id="member-email" name="email" type="email" autoComplete="email" required
            defaultValue={state?.email ?? ""} placeholder="you@example.com" className={inputCls} />
        </Field>

        {((state?.ok === false && state.message) || linkError) && (
          <p role="alert" className="mb-5 rounded-xl bg-[#B3261E]/[0.07] px-4 py-3 text-[0.88rem] leading-relaxed text-[#7D1A15]">
            {state?.ok === false ? state.message : linkError}
          </p>
        )}

        <Submit />
      </form>

      <p className="mt-7 text-center text-[0.9rem] text-ink/55">
        Not a member?{" "}
        <Link href="/membership" className="font-semibold text-green underline underline-offset-4">
          Apply for membership
        </Link>
      </p>
    </>
  );
}

function CodeStep({ email, onRestart }) {
  const [state, action] = useFormState(verifyMemberCode, null);
  return (
    <>
      <div role="status" className="text-center">
        <MailCheck size={36} className="mx-auto text-green" aria-hidden="true" />
        <h1 className="mt-4 font-display text-[1.75rem] font-normal text-navy">Check your email</h1>
        <p className="mt-3 text-[0.95rem] leading-relaxed text-ink/60">
          If <strong className="font-semibold text-ink">{email}</strong> belongs to a member, an email
          is on its way with a sign-in link and a 6-digit code. Both work once and expire after an hour.
        </p>
      </div>

      <form action={action} noValidate className="mt-8">
        <input type="hidden" name="email" value={email} />
        <Field label="Or enter the code here" htmlFor="member-code">
          <input id="member-code" name="code" inputMode="numeric" autoComplete="one-time-code"
            pattern="[0-9]*" maxLength={10} required placeholder="123456"
            className={`${inputCls} text-center font-mono text-[1.4rem] tracking-[0.35em]`} />
        </Field>
        {state?.message && (
          <p role="alert" className="mb-5 rounded-xl bg-[#B3261E]/[0.07] px-4 py-3 text-[0.88rem] leading-relaxed text-[#7D1A15]">
            {state.message}
          </p>
        )}
        <Submit idle="Sign in" busy="Signing in…" />
      </form>
      <p className="mt-6 text-center text-[0.85rem] leading-relaxed text-ink/50">
        Using the Three Keys app on iPhone? Type the code here: the link opens in Safari, not the app.
      </p>
      <p className="mt-4 text-center text-[0.9rem]">
        <button type="button" onClick={onRestart} className="font-semibold text-green underline underline-offset-4">
          Use a different email or send a new code
        </button>
      </p>
    </>
  );
}

function Submit({ idle = "Send me a link", busy = "Sending…" }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending}
      className="inline-flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-green text-[0.85rem] font-semibold uppercase tracking-[0.09em] text-white transition-all hover:bg-green-hi disabled:opacity-45">
      {pending ? (<><Loader2 size={17} className="animate-spin" /> {busy}</>) : idle}
    </button>
  );
}

export default function MemberSignInPage() {
  // "Use a different email" remounts the form, so it starts again from step one.
  const [round, setRound] = useState(0);
  return (
    <AuthShell label="Members">
      <Suspense fallback={null}>
        <SignInForm key={round} onRestart={() => setRound((r) => r + 1)} />
      </Suspense>
    </AuthShell>
  );
}
