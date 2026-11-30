"use client";

import { Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useFormState, useFormStatus } from "react-dom";
import { Loader2, MailCheck } from "lucide-react";
import { AuthShell, Field, inputCls } from "@/components/AuthShell";
import { sendMemberLink } from "@/app/members/actions";

/**
 * /members/sign-in — magic link only. middleware.js sends signed-out
 * visitors to /members here, and signed-in ones back to /members.
 */

const LINK_ERRORS = {
  "link-expired": "That sign-in link has expired or was already used. Send yourself a new one.",
  "invalid-link": "That sign-in link wasn’t complete. Send yourself a new one.",
};

function SignInForm() {
  const params = useSearchParams();
  const [state, action] = useFormState(sendMemberLink, null);
  const linkError = LINK_ERRORS[params.get("error")];

  if (state?.ok === true) {
    return (
      <div role="status" className="text-center">
        <MailCheck size={36} className="mx-auto text-green" aria-hidden="true" />
        <h1 className="mt-4 font-display text-[1.75rem] font-normal text-navy">Check your email</h1>
        <p className="mt-3 text-[0.95rem] leading-relaxed text-ink/60">
          If that email belongs to a member, a sign-in link is on its way. It works once and
          expires after an hour.
        </p>
      </div>
    );
  }

  return (
    <>
      <h1 className="font-display text-[2rem] font-normal text-navy">Members</h1>
      <p className="mb-8 mt-2 text-[0.95rem] leading-relaxed text-ink/55">
        Enter the email you applied with. We’ll send you a link to sign in.
      </p>

      <form action={action} noValidate>
        <Field label="Email" htmlFor="member-email">
          <input id="member-email" name="email" type="email" autoComplete="email" required
            defaultValue={state?.email ?? ""} placeholder="you@example.com" className={inputCls} />
        </Field>

        {(state?.message || linkError) && (
          <p role="alert" className="mb-5 rounded-xl bg-[#B3261E]/[0.07] px-4 py-3 text-[0.88rem] leading-relaxed text-[#7D1A15]">
            {state?.message ?? linkError}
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

function Submit() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending}
      className="inline-flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-green text-[0.85rem] font-semibold uppercase tracking-[0.09em] text-white transition-all hover:bg-green-hi disabled:opacity-45">
      {pending ? (<><Loader2 size={17} className="animate-spin" /> Sending…</>) : "Send me a link"}
    </button>
  );
}

export default function MemberSignInPage() {
  return (
    <AuthShell label="Members">
      <Suspense fallback={null}>
        <SignInForm />
      </Suspense>
    </AuthShell>
  );
}
