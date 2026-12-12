/**
 * Respaldo de las animaciones ligadas al scroll para navegadores sin `animation-timeline`
 * (Firefox anterior a 159, Safari anterior a 26).
 *
 * No repite los efectos: usa las mismas animaciones de globals.css, que ahí quedan en pausa, y pone
 * su `currentTime` según el scroll. Lee de cada elemento `--linea` (scroll(root), view() o una línea
 * con nombre) y `--rango` (p. ej. `contain 2% contain 10%` o `0 42vh`), los mismos del CSS nativo.
 */
export const SCROLL_ATTR = "data-scroll";

/** Script en línea para <head>: activa el respaldo antes del primer pintado. Misma condición que el CSS. */
export const scrollInitScript = `try{if(!CSS.supports("(animation-timeline: view()) and (animation-range: entry)"))document.documentElement.setAttribute("${SCROLL_ATTR}","js")}catch(e){}`;

/** Elemento que define cada línea de tiempo con nombre (`view-timeline` en globals.css). */
const NAMED_TIMELINES: Record<string, string> = {
  "--historia": ".historia",
  "--respaldo": ".respaldo-escena",
};

/** Debe coincidir con la duración del respaldo en globals.css. */
const DURATION_MS = 1000;

interface Spec {
  /** Elemento cuya posición marca el avance, o null si es el scroll de la página. */
  subject: HTMLElement | null;
  range: string[];
}

/** Posición en la página sin contar transformaciones, como la miden las líneas de tiempo nativas. */
function pageTop(element: HTMLElement) {
  let top = 0;
  for (let node: Element | null = element; node instanceof HTMLElement; node = node.offsetParent) top += node.offsetTop;
  return top;
}

function toPixels(length: string, viewport: number, rem: number) {
  const value = parseFloat(length);
  if (length.endsWith("vh")) return (value / 100) * viewport;
  return length.endsWith("rem") ? value * rem : value;
}

/** Scroll en el que una animación ligada a un elemento pasa por `fase porcentaje`. */
function viewOffset(phase: string, percent: string, top: number, height: number, viewport: number) {
  const enters = top - viewport;
  const leaves = top + height;
  const containStart = Math.min(top, leaves - viewport);
  const containEnd = Math.max(top, leaves - viewport);
  const phases: Record<string, [number, number]> = {
    cover: [enters, leaves],
    entry: [enters, containStart],
    contain: [containStart, containEnd],
    exit: [containEnd, leaves],
  };
  const [from, to] = phases[phase] ?? phases.cover;
  return from + ((to - from) * parseFloat(percent)) / 100;
}

/** Arranca el respaldo si hace falta. Devuelve la función para detenerlo. */
export function startScrollFallback() {
  const root = document.documentElement;
  if (root.getAttribute(SCROLL_ATTR) !== "js") return () => {};

  let specs = new WeakMap<Animation, Spec | null>();
  let frame = 0;

  function specOf(animation: Animation): Spec | null {
    const known = specs.get(animation);
    if (known !== undefined) return known;
    let spec: Spec | null = null;
    const effect = animation.effect;
    if (effect instanceof KeyframeEffect && effect.target && !effect.pseudoElement) {
      const target = effect.target;
      const style = getComputedStyle(target);
      const line = style.getPropertyValue("--linea").trim();
      const range = style.getPropertyValue("--rango").trim().split(/\s+/).filter(Boolean);
      if (line.startsWith("scroll")) spec = { subject: null, range };
      else if (line) {
        const subject = line in NAMED_TIMELINES ? target.closest(NAMED_TIMELINES[line]) : target;
        if (subject instanceof HTMLElement) spec = { subject, range };
      }
    }
    specs.set(animation, spec);
    return spec;
  }

  function update() {
    frame = 0;
    const scroll = window.scrollY;
    const viewport = root.clientHeight;
    const rem = parseFloat(getComputedStyle(root).fontSize);
    const updates: [Animation, number][] = [];

    // Primero se mide todo y luego se escribe, para no recalcular el diseño por cada ficha.
    for (const animation of document.getAnimations()) {
      const spec = specOf(animation);
      if (!spec) continue;
      const { subject, range } = spec;
      let start = 0;
      let end = root.scrollHeight - viewport;
      if (subject) {
        const top = pageTop(subject);
        const height = subject.offsetHeight;
        const [fromPhase, from, toPhase, to] = range.length === 4 ? range : ["cover", "0%", "cover", "100%"];
        start = viewOffset(fromPhase, from, top, height, viewport);
        end = viewOffset(toPhase, to, top, height, viewport);
      } else if (range.length === 2) {
        start = toPixels(range[0], viewport, rem);
        end = toPixels(range[1], viewport, rem);
      }
      const progress = end > start ? Math.min(1, Math.max(0, (scroll - start) / (end - start))) : Number(scroll >= end);
      updates.push([animation, progress * DURATION_MS]);
    }
    for (const [animation, time] of updates) if (animation.currentTime !== time) animation.currentTime = time;
  }

  const schedule = () => {
    frame ||= requestAnimationFrame(update);
  };
  // Otro tamaño puede cambiar los rangos (la historia solo se fija desde 1024px).
  const remeasure = () => {
    specs = new WeakMap();
    schedule();
  };

  const listeners = new AbortController();
  const options = { signal: listeners.signal, passive: true };
  window.addEventListener("scroll", schedule, options);
  window.addEventListener("resize", remeasure, options);
  // Fichas que aparecen después: otra página o una lección que termina de generarse.
  document.addEventListener("animationstart", schedule, options);
  const observer = new ResizeObserver(schedule);
  observer.observe(document.body);
  update();

  return () => {
    listeners.abort();
    observer.disconnect();
    cancelAnimationFrame(frame);
  };
}
