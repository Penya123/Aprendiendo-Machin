"use client";

import { useEffect } from "react";
import { syncSchemeAcrossTabs, toggleScheme } from "@/lib/color-scheme";
import { MoonIcon, SunIcon } from "./Icons";

/**
 * Interruptor claro/oscuro (claro por defecto). Las dos acciones están en el HTML y el CSS
 * (globals.css) muestra solo la disponible según data-color-scheme, sin re-render.
 */
export function ThemeToggle() {
  useEffect(syncSchemeAcrossTabs, []);

  return (
    <button
      type="button"
      onClick={toggleScheme}
      className="inline-grid size-10 place-items-center rounded-md text-ink-muted transition-colors hover:bg-surface-muted hover:text-ink"
    >
      <span className="theme-toggle__to-dark">
        <MoonIcon />
        <span className="visually-hidden">Cambiar a modo oscuro</span>
      </span>
      <span className="theme-toggle__to-light">
        <SunIcon />
        <span className="visually-hidden">Cambiar a modo claro</span>
      </span>
    </button>
  );
}
