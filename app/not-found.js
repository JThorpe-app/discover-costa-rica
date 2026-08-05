import Link from "next/link";

export default function NotFound() {
  return (
    <main className="grid min-h-screen place-items-center bg-sand px-6 text-center">
      <div>
        <p className="text-[0.72rem] font-semibold uppercase tracking-[0.4em] text-green">404</p>
        <h1 className="mt-4 font-display text-[2.6rem] font-normal text-navy">Page not found</h1>
        <p className="mx-auto mt-3 max-w-[40ch] text-ink/55">
          That page doesn&apos;t exist, or it hasn&apos;t been published yet.
        </p>
        <Link
          href="/manuel-antonio"
          className="mt-8 inline-flex h-14 items-center rounded-2xl bg-green px-8 text-[0.85rem] font-semibold uppercase tracking-[0.09em] text-white transition-colors hover:bg-green-hi"
        >
          Back to Manuel Antonio
        </Link>
      </div>
    </main>
  );
}
