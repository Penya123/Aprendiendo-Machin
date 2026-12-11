import { type ReactNode, ViewTransition } from "react";

/**
 * Transición entre páginas: al avanzar (tema → curso → lección) la página nueva entra desde
 * la derecha como una ficha que se saca del cajón; al volver, desde la izquierda. Los enlaces
 * marcan la dirección con transitionTypes ("nav-forward" o "nav-back"). Va en cada page.tsx,
 * no en el layout, porque el layout persiste y ahí no habría entrada ni salida.
 */
export function PageTransition({ children }: { children: ReactNode }) {
  return (
    <ViewTransition
      enter={{ "nav-forward": "nav-forward", "nav-back": "nav-back", default: "none" }}
      exit={{ "nav-forward": "nav-forward", "nav-back": "nav-back", default: "none" }}
      default="none"
    >
      <div>{children}</div>
    </ViewTransition>
  );
}
