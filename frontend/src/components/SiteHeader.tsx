import Link from "next/link";
import { SITE_NAME, isDemoMode } from "@/lib/config";
import { Logo } from "./Logo";
import { ThemeToggle } from "./ThemeToggle";

/** Frente del cajón: barra azul tinta con el símbolo de la marca. */
export function SiteHeader() {
  return (
    <header className="cabecera sticky top-0 z-40 bg-cajon text-cajon-ink" style={{ viewTransitionName: "site-header" }}>
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <Link
          href="/"
          className="logo -ml-1.5 inline-flex min-h-11 items-center gap-1.5 px-1.5 min-[360px]:gap-2.5"
        >
          <Logo className="h-7 w-9 shrink-0 min-[360px]:h-9 min-[360px]:w-12" />
          <span className="heading text-base whitespace-nowrap min-[360px]:text-xl">{SITE_NAME}</span>
        </Link>
        <div className="flex items-center gap-3">
          {isDemoMode && (
            <span
              className="hidden text-sm text-cajon-ink-muted sm:inline"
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
