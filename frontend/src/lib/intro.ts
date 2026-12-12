/**
 * Entrada de la portada: el cajón que se abre (ver components/IntroCajon.tsx y `.intro` en globals.css).
 *
 * El estado vive en `<html data-intro>` para que el CSS arranque en el primer pintado, sin esperar
 * a React ni enseñar antes la página:
 *   - "abre"    la animación está en curso
 *   - "saltada" el usuario la saltó: el cajón se desvanece y la ficha entra como siempre
 *   - "hecha"   terminó
 * Sin atributo (otras páginas, volver a la portada desde la app, movimiento reducido o sin JS) no hay entrada.
 */
export const INTRO_ATTR = "data-intro";

/** Script en línea para <head>. Solo al abrir la portada: ni con ancla ni al volver con «atrás». */
export const introInitScript = `try{var n=performance.getEntriesByType("navigation")[0];if(location.pathname==="/"&&!location.hash&&!(n&&n.type==="back_forward")&&matchMedia("(prefers-reduced-motion: no-preference)").matches)document.documentElement.setAttribute("${INTRO_ATTR}","abre")}catch(e){}`;
