import Link from "next/link";
import { SITE_NAME, isDemoMode } from "@/lib/config";
import { ThemeToggle } from "./ThemeToggle";

export function SiteHeader() {
  return (
    <header>
      {/* Cinta superior: qué hace la app, en rótulo mono con separadores ◆ */}
      <div className="cinta">
        <p className="rotulo mx-auto flex max-w-6xl flex-wrap items-center gap-y-1 px-4 py-2 text-current sm:px-6">
          <span>Investiga</span>
          <span className="rombo" aria-hidden="true" />
          <span>Redacta</span>
          <span className="rombo" aria-hidden="true" />
          <span>Revisa</span>
          <span className="rombo" aria-hidden="true" />
          <span>Refuerza</span>
          {isDemoMode && (
            <span className="ms-auto">
              Modo demo <span className="opacity-60">· datos de ejemplo locales</span>
            </span>
          )}
        </p>
      </div>

      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
        <Link href="/" className="group inline-flex items-baseline gap-2.5 text-ink">
          <span aria-hidden="true" className="gotica text-[2.4rem] text-brand">
            A
          </span>
          <span className="font-sans text-xl font-bold tracking-[-0.03em] group-hover:text-brand">{SITE_NAME}</span>
          <span className="rotulo hidden sm:inline">cursos con fuentes</span>
        </Link>
        <ThemeToggle />
      </div>
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <hr className="regla" />
      </div>
    </header>
  );
}
