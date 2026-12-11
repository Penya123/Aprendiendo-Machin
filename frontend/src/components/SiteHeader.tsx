import Link from "next/link";
import { SITE_NAME, isDemoMode } from "@/lib/config";
import { BookIcon } from "./Icons";
import { ThemeToggle } from "./ThemeToggle";

export function SiteHeader() {
  return (
    <header className="border-b border-line bg-surface/80">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <Link
          href="/"
          className="inline-flex items-center gap-2 rounded-md font-serif text-xl font-semibold tracking-tight text-ink"
        >
          <span className="inline-grid size-8 place-items-center rounded-md border border-transparent bg-brand text-brand-ink">
            <BookIcon />
          </span>
          {SITE_NAME}
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          {isDemoMode && (
            <p className="inline-flex items-center gap-2 rounded-full border border-line bg-accent-soft px-3 py-1 text-xs text-ink">
              <span className="font-semibold">Modo demo</span>
              <span className="text-ink-muted">datos de ejemplo locales</span>
            </p>
          )}
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
