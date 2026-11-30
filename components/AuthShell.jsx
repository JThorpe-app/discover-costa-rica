/**
 * Shared chrome for /login (admin) and /members/sign-in.
 *
 * Lives here rather than being exported from a page file — importing one
 * route's module into another works, but couples two routes for no reason.
 */
export function AuthShell({ label = "Admin", children }) {
  return (
    <main className="grid min-h-screen place-items-center bg-sand px-6 py-16">
      <div className="w-full max-w-[26rem]">
        <div className="mb-8 text-center">
          <span className="font-display text-[1.05rem] uppercase tracking-[0.17em] text-navy">
            Discover Costa Rica
          </span>
          <span className="mt-1.5 block text-[0.62rem] uppercase tracking-[0.34em] text-ink/40">
            {label}
          </span>
        </div>
        <div className="rounded-card bg-white p-9 shadow-soft">{children}</div>
      </div>
    </main>
  );
}

export const inputCls =
  "h-[3.25rem] w-full rounded-tile border-[1.5px] border-ink/10 bg-white px-4 text-[0.95rem] transition-colors placeholder:text-ink/30 focus:border-green focus:outline-none";

export function Field({ label, htmlFor, children }) {
  return (
    <div className="mb-5">
      <label
        htmlFor={htmlFor}
        className="mb-2 block text-[0.72rem] font-semibold uppercase tracking-[0.14em] text-ink/45"
      >
        {label}
      </label>
      {children}
    </div>
  );
}
