import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="mt-14 border-t border-divider bg-canvas">
      <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-3 px-4 py-6 font-mono text-xs text-muted sm:flex-row sm:items-center sm:px-6">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-pixel text-[11px] font-bold uppercase tracking-wider text-ink">
            SBL NEWS
          </span>
          <span aria-hidden="true">•</span>
          <span>Plain-English Science-Based Lifting</span>
        </div>

        <nav
          aria-label="Footer navigation"
          className="flex flex-wrap items-center gap-x-4 gap-y-2"
        >
          <Link href="/guide" className="hover:text-accent hover:underline">
            Guide
          </Link>
          <Link href="/guidelines" className="hover:text-accent hover:underline">
            Training Playbook
          </Link>
          <Link
            href="/routine-checkup"
            className="hover:text-accent hover:underline"
          >
            Routine Checkup
          </Link>
          <Link href="/methodology" className="hover:text-accent hover:underline">
            Methodology
          </Link>
          <Link href="/status" className="hover:text-accent hover:underline">
            System Status
          </Link>
          <Link
            href="/architecture"
            className="font-semibold text-ink hover:text-accent hover:underline"
          >
            For Recruiters / Architecture
          </Link>
        </nav>
      </div>

      <div className="border-t border-divider">
        <p className="mx-auto max-w-6xl px-4 py-3 font-mono text-xs text-muted sm:px-6">
          SBL News is an independent aggregator and is not affiliated with,
          sponsored by, or endorsed by any featured creator.{" "}
          <Link
            href="/guide#disclaimer"
            className="font-semibold text-ink underline hover:text-accent"
          >
            Creator Attribution &amp; Disclaimer
          </Link>
        </p>
      </div>
    </footer>
  );
}
