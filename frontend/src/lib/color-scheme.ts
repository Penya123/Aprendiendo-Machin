/**
 * Tema de color: claro por defecto.
 *
 * El modo oscuro se activa con el interruptor del encabezado: se guarda en localStorage y se
 * refleja en `<html data-color-scheme="dark">`, que globals.css traduce a `color-scheme: dark`.
 * Así light-dark() y la UI nativa cambian juntos. Sin valor guardado (o sin JS) la app es clara.
 */

export const COLOR_SCHEME_KEY = "color-scheme";
export const COLOR_SCHEME_ATTR = "data-color-scheme";

/** Script en línea para <head>: aplica el modo oscuro guardado antes del primer pintado (sin destello). */
export const colorSchemeInitScript = `try{if(localStorage.getItem("${COLOR_SCHEME_KEY}")==="dark")document.documentElement.setAttribute("${COLOR_SCHEME_ATTR}","dark")}catch(e){}`;

export const isDark = () => document.documentElement.getAttribute(COLOR_SCHEME_ATTR) === "dark";

/** Aplica el tema en el documento. El claro es el valor por defecto: no deja atributo. */
export function applyDark(dark: boolean) {
  if (dark) document.documentElement.setAttribute(COLOR_SCHEME_ATTR, "dark");
  else document.documentElement.removeAttribute(COLOR_SCHEME_ATTR);
}

/** Alterna entre claro y oscuro. Guarda solo el oscuro; volver al claro borra la preferencia. */
export function toggleScheme() {
  const dark = !isDark();
  applyDark(dark);
  try {
    if (dark) localStorage.setItem(COLOR_SCHEME_KEY, "dark");
    else localStorage.removeItem(COLOR_SCHEME_KEY);
  } catch {
    // Sin almacenamiento: el cambio se aplica igual, solo que no persiste.
  }
}

/** Mantiene sincronizadas otras pestañas. Devuelve la función para dejar de escuchar. */
export function syncSchemeAcrossTabs() {
  const onStorage = (event: StorageEvent) => {
    if (event.key !== COLOR_SCHEME_KEY && event.key !== null) return;
    applyDark(event.newValue === "dark");
  };
  window.addEventListener("storage", onStorage);
  return () => window.removeEventListener("storage", onStorage);
}
