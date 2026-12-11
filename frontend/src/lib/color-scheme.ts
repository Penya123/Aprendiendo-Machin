/**
 * Preferencia de esquema de color (modo claro / oscuro).
 *
 * Sin valor guardado, la app sigue al sistema (`color-scheme: light dark`). Al fijar un esquema se
 * guarda en localStorage y se refleja en `<html data-color-scheme="light|dark">`, que globals.css
 * traduce a `color-scheme`. Así light-dark() y la UI nativa siguen la preferencia (Modern Web Guidance).
 */

export type ColorScheme = "light" | "dark";

export const COLOR_SCHEME_KEY = "color-scheme";
export const COLOR_SCHEME_ATTR = "data-color-scheme";

/** Script en línea para <head>: aplica la preferencia antes del primer pintado (sin destello). */
export const colorSchemeInitScript = `try{var s=localStorage.getItem("${COLOR_SCHEME_KEY}");if(s==="light"||s==="dark")document.documentElement.setAttribute("${COLOR_SCHEME_ATTR}",s)}catch(e){}`;

const isScheme = (value: unknown): value is ColorScheme => value === "light" || value === "dark";

export const systemScheme = (): ColorScheme =>
  window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";

export const storedScheme = (): ColorScheme | null => {
  const value = document.documentElement.getAttribute(COLOR_SCHEME_ATTR);
  return isScheme(value) ? value : null;
};

export const renderedScheme = (): ColorScheme => storedScheme() ?? systemScheme();

/** Aplica la preferencia en el documento; `null` vuelve a seguir al sistema. */
export function applyScheme(scheme: ColorScheme | null) {
  if (scheme) document.documentElement.setAttribute(COLOR_SCHEME_ATTR, scheme);
  else document.documentElement.removeAttribute(COLOR_SCHEME_ATTR);
}

/**
 * Cambia al esquema opuesto al que se ve ahora. Si coincide con el del sistema, borra la preferencia
 * (vuelve a "sistema") en lugar de fijarla; así nunca queda anclado sin querer.
 */
export function toggleScheme() {
  const target: ColorScheme = renderedScheme() === "dark" ? "light" : "dark";
  const next = target === systemScheme() ? null : target;
  applyScheme(next);
  try {
    if (next) localStorage.setItem(COLOR_SCHEME_KEY, next);
    else localStorage.removeItem(COLOR_SCHEME_KEY);
  } catch {
    // Sin almacenamiento: el cambio se aplica igual, solo que no persiste.
  }
}

/** Mantiene sincronizadas otras pestañas. Devuelve la función para dejar de escuchar. */
export function syncSchemeAcrossTabs() {
  const onStorage = (event: StorageEvent) => {
    if (event.key !== COLOR_SCHEME_KEY && event.key !== null) return;
    applyScheme(isScheme(event.newValue) ? event.newValue : null);
  };
  window.addEventListener("storage", onStorage);
  return () => window.removeEventListener("storage", onStorage);
}
