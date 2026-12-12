"use client";

import { type CSSProperties, type ReactNode, useLayoutEffect, useRef } from "react";
import { INTRO_ATTR } from "@/lib/intro";

/** Fichas que se pasan hasta llegar a la nueva, de delante hacia atrás. */
const CARDS = [
  ["AL", "Álgebra"],
  ["FS", "Fotosíntesis"],
  ["HI", "Historia"],
  ["QM", "Química"],
  ["MU", "Música"],
  ["PC", "Punteros en C"],
  ["EC", "Economía"],
  ["BI", "Biología"],
  ["ED", "Estadística"],
];

const COLUMNS = 5;
const ROWS = 13;
const CENTER = Math.floor((COLUMNS * ROWS) / 2);

const index = (i: number) => ({ "--i": i }) as CSSProperties;

/** Las dos capas comparten cámara: lo que va detrás de la ficha nueva y el frente del cajón, que la tapa. */
function Scene({ layer, children }: { layer: "detras" | "delante"; children: ReactNode }) {
  return (
    <div aria-hidden="true" className={`intro intro-${layer}`}>
      <div className="intro-camara">{children}</div>
    </div>
  );
}

/**
 * Al abrir la portada, un cajón del fichero se abre, se pasan sus fichas y de atrás sale la «Ficha
 * nueva», que es el formulario real (`.sube`). Es decorativa: se salta con un clic, una tecla o al
 * desplazarse, y el CSS la termina solo aunque React no llegue a cargar.
 */
export function IntroCajon({ labels }: { labels: string[] }) {
  const skipRef = useRef<HTMLButtonElement>(null);

  useLayoutEffect(() => {
    const root = document.documentElement;
    const state = () => root.getAttribute(INTRO_ATTR);
    if (state() !== "abre") {
      // De vuelta en la portada sin recargar: la ficha recupera su entrada normal.
      root.removeAttribute(INTRO_ATTR);
      return;
    }

    const listeners = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const finish = () => {
      listeners.abort();
      root.setAttribute(INTRO_ATTR, "hecha");
    };
    const skip = () => {
      if (state() !== "abre") return;
      listeners.abort();
      root.setAttribute(INTRO_ATTR, "saltada");
      timer = setTimeout(finish, 900);
    };

    // La animación del botón dura toda la entrada. `finished` también vale si ya terminó al hidratar.
    skipRef.current
      ?.getAnimations()[0]
      ?.finished.then(() => state() === "abre" && finish())
      .catch(() => {});

    const options = { signal: listeners.signal, passive: true };
    for (const type of ["pointerdown", "keydown", "wheel", "touchmove"]) window.addEventListener(type, skip, options);
    if (window.scrollY > 40) skip();

    return () => {
      listeners.abort();
      clearTimeout(timer);
    };
  }, []);

  return (
    <>
      <Scene layer="detras">
        <div className="intro-pared">
          {Array.from({ length: COLUMNS * ROWS }, (_, i) =>
            i === CENTER ? (
              <span key={i} className="intro-hueco" />
            ) : (
              <span key={i} className="intro-frente">
                <span className="intro-etiqueta dato">{labels[(i * 7) % labels.length]}</span>
                <span className="intro-tirador" />
              </span>
            ),
          )}
        </div>
        <div className="intro-cajon">
          <span className="intro-fondo" />
          <span className="intro-lado intro-lado-izq" />
          <span className="intro-lado intro-lado-der" />
          {CARDS.map(([code, title], i) => (
            <span key={code} className="intro-ficha" style={index(i)}>
              <span className="intro-pestana dato">
                <span>{code}</span>
              </span>
              <span className="intro-cartulina">
                <span className="intro-titulo heading">{title}</span>
              </span>
            </span>
          ))}
        </div>
      </Scene>

      <Scene layer="delante">
        <div className="intro-cajon">
          <span className="intro-frente intro-frente-abre">
            <span className="intro-etiqueta dato">Fichas nuevas</span>
            <span className="intro-tirador" />
          </span>
        </div>
      </Scene>

      {/* Cualquier clic ya la salta; el botón lo hace evidente. */}
      <button ref={skipRef} type="button" className="intro-saltar btn btn-quiet btn-sm">
        Saltar
      </button>
    </>
  );
}
