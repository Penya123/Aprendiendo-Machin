import Link from "next/link";
import { SITE_NAME, isDemoMode } from "@/lib/config";
import { ThemeToggle } from "./ThemeToggle";

export function SiteHeader() {
  return (
    <header className="border-b border-line bg-surface/70">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <Link href="/" className="group inline-flex items-center gap-2.5 text-ink">
          {/* Marca: una «A» subrayada con marcatextos */}
          <span
            aria-hidden="true"
            className="heading inline-grid size-9 place-items-center rounded-md bg-marker text-xl text-[#2b2300]"
          >
            A
          </span>
          <span className="heading text-xl group-hover:text-brand">{SITE_NAME}</span>
        </Link>
        <div className="flex items-center gap-3">
          {isDemoMode && (
            <span
              className="meta hidden rounded-full border border-line px-3 py-1 sm:inline"
              title="Sin NEXT_PUBLIC_API_URL: los cursos se generan con datos de ejemplo en este navegador."
            >
              Modo demo
            </span>
          )}
          <ThemeToggle />
        </div>
      </div>
    </header>
  );
}
