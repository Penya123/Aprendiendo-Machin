import Link from "next/link";
import { SITE_NAME, isDemoMode } from "@/lib/config";
import { ThemeToggle } from "./ThemeToggle";

/** Frente del cajón: barra azul tinta con el portaetiquetas de la marca. */
export function SiteHeader() {
  return (
    <header className="cabecera sticky top-0 z-40 bg-cajon text-cajon-ink" style={{ viewTransitionName: "site-header" }}>
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
        <Link href="/" className="group inline-flex items-center gap-3">
          {/* Portaetiquetas: marco con la ficha de la marca dentro */}
          <span className="inline-flex items-center rounded-[3px] border-2 border-cajon-ink-muted/60 p-[3px]">
            <span className="heading rounded-[2px] bg-surface px-2.5 py-0.5 text-lg text-ink transition-colors group-hover:text-sello">
              {SITE_NAME}
            </span>
          </span>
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
