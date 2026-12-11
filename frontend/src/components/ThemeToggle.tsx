"use client";

import { useEffect } from "react";
import { syncSchemeAcrossTabs, toggleScheme } from "@/lib/color-scheme";
import { MoonIcon, SunIcon } from "./Icons";

/**
 * Interruptor de dos estados: alterna entre el esquema del sistema y su opuesto.
 * Las dos acciones están en el HTML y el CSS (globals.css) muestra solo la disponible,
 * así el botón refleja el estado aunque cambie la preferencia del sistema y sin re-render.
 */
export function ThemeToggle() {
  useEffect(syncSchemeAcrossTabs, []);

  return (
    <button
      type="button"
      onClick={toggleScheme}
      className="inline-grid size-9 place-items-center rounded-md border border-line text-ink-muted hover:border-brand hover:text-brand"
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
