import type { CSSProperties } from "react";
import { IntroCajon } from "@/components/IntroCajon";
import { RecentCourses } from "@/components/RecentCourses";
import { TopicForm } from "@/components/TopicForm";

/** Etiquetas de los cajones de la pared del fichero (decorativas, detrás de la portada). */
const WALL = ["PC", "FS", "ED", "HI", "BQ", "AL", "GE", "QM", "LT", "MU", "FI", "AR", "BI", "EC", "AS", "PY", "CS", "RN"];

const STEPS = [
  {
    who: "Investigador",
    title: "Busca las fuentes",
    text: "Primero busca fuentes para delimitar el temario. Después investiga cada objetivo y guarda sus enlaces y fragmentos.",
  },
  {
    who: "Diseñador",
    title: "Escribe la ficha",
    text: "Prepara el índice con la evidencia y tu nivel. Luego escribe cada lección con ejemplo, ejercicio y quiz.",
  },
  {
    who: "Revisor",
    title: "Comprueba y sella",
    text: "Contrasta cada afirmación con su fragmento. Si algo no tiene respaldo, la ficha vuelve a corregirse.",
  },
  {
    who: "Tú",
    title: "Practicas tu error",
    text: "Contestas el quiz. Si fallas, llega una ficha nueva para practicar justo ese punto.",
  },
];

export default function HomePage() {
  return (
    <>
      {/* 1. Portada: la pared del fichero al fondo y el cajón abierto al frente */}
      <section
        id="nuevo-curso"
        aria-label="Nuevo curso"
        className="relative isolate scroll-mt-24 lg:flex lg:min-h-[calc(100svh-9rem)] lg:flex-col lg:justify-center"
      >
        {/* Al abrir la página, un cajón de la pared se abre y de él sale la ficha nueva */}
        <IntroCajon labels={WALL} />

        <div aria-hidden="true" className="pared px px-pared">
          {WALL.map((label, i) => (
            <span key={label} className="pared-cajon" style={{ "--i": i } as CSSProperties}>
              <span className="pared-etiqueta dato">{label}</span>
              <span className="pared-tirador" />
            </span>
          ))}
        </div>

        <div className="cajon relative px-2 pt-4 pb-2 shadow-[0_30px_60px_-30px_rgb(15_22_40/0.55)] sm:px-4 sm:pt-6 sm:pb-4">
          {/*
           * Parallax del cajón: al bajar, las fichas se separan en capas. Las pestañas y las fichas
           * de atrás se hunden, la ficha nueva sale del cajón y el sello se acerca (ver .px).
           */}
          <RecentCourses />
          <div className="relative mt-7 sm:mt-9">
            <div aria-hidden="true" className="px px-fondo ficha-atras absolute origin-top inset-x-6 -top-7 h-40 sm:inset-x-12 sm:-top-9" />
            <div aria-hidden="true" className="px px-medio ficha-atras absolute inset-x-3 -top-3.5 h-40 sm:inset-x-6 sm:-top-[1.125rem]" />
            <div className="px px-frente relative z-10">
              <div className="ficha sube">
                <TopicForm />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Historia fija: la misma ficha se arma con el scroll, un agente a la vez */}
      <section aria-labelledby="historia-heading" className="historia mt-24 sm:mt-32">
        <div className="historia-escena">
          <div className="min-w-0">
            <h2 id="historia-heading" className="heading text-[clamp(2rem,1.3rem+2.4vw,3rem)] leading-[1.05]">
              De un tema a un curso, en cuatro sellos
            </h2>
            <p className="mt-4 max-w-[46ch] text-lg text-ink-muted">
              Tres agentes preparan tu curso: uno investiga, otro escribe y otro revisa cada lección antes de dártela.
            </p>
            <ol className="mt-8 space-y-5">
              {STEPS.map((step, i) => (
                <li key={step.who} className={`paso paso-${i + 1} grid grid-cols-[2.75rem_minmax(0,1fr)] gap-x-3`}>
                  <span className="paso-numero dato">{i + 1}</span>
                  <div>
                    <p className="font-bold text-ink">
                      {step.title} <span className="font-normal text-ink-muted">· {step.who}</span>
                    </p>
                    <p className="mt-1 text-ink-muted">{step.text}</p>
                  </div>
                </li>
              ))}
            </ol>
            <div aria-hidden="true" className="historia-riel mt-8">
              <span className="historia-avance" />
            </div>
          </div>

          {/* Escenario decorativo: una ficha de lección que se completa paso a paso */}
          <div aria-hidden="true" className="escenario">
            <div className="escena-fuentes">
              {[
                ["S1", "en.cppreference.com", "Pointer declaration"],
                ["S2", "gnu.org", "Pointers · GNU C Manual"],
                ["S3", "beej.us", "Beej's Guide to C"],
              ].map(([ref, host, title], i) => (
                <div key={ref} className={`ficha escena-fuente escena-fuente-${i + 1}`}>
                  <div className="ficha-cabecera flex items-baseline justify-between gap-2 px-3 pt-1.5 pb-1">
                    <span className="dato font-bold text-sello">{ref}</span>
                    <span className="dato truncate text-[0.7rem] text-ink-muted">{host}</span>
                  </div>
                  <p className="truncate px-3 py-2 text-sm font-bold">{title}</p>
                </div>
              ))}
            </div>

            <div className="ficha escena-leccion">
              <div className="ficha-cabecera flex items-baseline justify-between px-5 pt-3 pb-2">
                <span className="dato text-sello">PC.1</span>
              </div>
              <div className="px-5 pt-4 pb-6">
                <p className="heading text-[1.6rem]">¿Qué es un puntero?</p>
                <div className="mt-4 space-y-3">
                  {[96, 88, 92, 64, 80].map((w, i) => (
                    <span key={i} className={`escena-linea escena-linea-${i + 1}`} style={{ width: `${w}%` }} />
                  ))}
                </div>
                <div className="mt-5 flex items-center gap-2">
                  <span className="escena-cita dato">S1</span>
                  <span className="escena-cita dato">S2</span>
                </div>
              </div>
              <span className="sello escena-revisada text-sello">Revisada</span>
            </div>

            <div className="ficha escena-practica border-2 border-sello">
              <div className="ficha-cabecera flex items-baseline justify-between bg-sello-soft px-4 pt-2 pb-1.5">
                <span className="dato font-bold text-sello">Ficha de práctica</span>
                <span className="sello text-sello">Práctica</span>
              </div>
              <div className="px-4 py-3">
                <p className="flex items-center justify-between gap-3 rounded-[3px] border border-danger bg-danger-soft px-3 py-1.5 text-sm">
                  <span>Al byte 2 del arreglo</span>
                  <span className="font-bold text-danger">Tu respuesta</span>
                </p>
                <p className="mt-2 text-sm font-bold">Repaso: aritmética de punteros sobre arreglos</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Respaldo: la marca de la lección se une con su ficha bibliográfica */}
      <section
        aria-labelledby="respaldo-heading"
        className="respaldo mt-24 grid items-center gap-12 sm:mt-32 lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)] lg:gap-16"
      >
        <div>
          <h2 id="respaldo-heading" className="heading text-[clamp(2rem,1.3rem+2.4vw,3rem)] leading-[1.05]">
            Cada afirmación, con su ficha
          </h2>
          <p className="mt-4 text-lg text-ink-muted">
            Las marcas como <span className="cite-muestra dato">S1</span> llevan a la fuente que encontró el
            Investigador, con el fragmento exacto que respalda la idea. Un clic y lo compruebas tú.
          </p>
        </div>

        <div aria-hidden="true" className="respaldo-escena">
          <div className="ficha respaldo-leccion px-6 py-5">
            <p className="font-serif text-[1.15rem] leading-relaxed">
              Un <strong>puntero</strong> es una variable cuyo valor es la dirección de memoria de otro objeto{" "}
              <span className="cite-muestra dato">S1</span>.
            </p>
          </div>
          <svg className="respaldo-hilo" viewBox="0 0 100 100" preserveAspectRatio="none">
            <path d="M 57 27 C 57 46, 76 42, 76 61" />
          </svg>
          <div className="ficha respaldo-fuente">
            <div className="ficha-cabecera flex items-baseline justify-between px-4 pt-2 pb-1.5">
              <span className="dato font-bold text-sello">S1</span>
              <span className="dato text-xs text-ink-muted">en.cppreference.com</span>
            </div>
            <div className="px-4 py-3">
              <p className="font-bold">Pointer declaration</p>
              <p className="respaldo-fragmento mt-2 rounded-[3px] bg-surface-muted px-3 py-2 font-serif text-[0.95rem] text-ink-muted">
                «A pointer is a type of object that refers to a function or an object of another type.»
              </p>
            </div>
          </div>
        </div>
      </section>

      {/*
       * 4. Cierre: el cajón vuelve a abrirse para el siguiente tema. Con overflow-clip y no hidden:
       * hidden crea un contenedor de scroll y las fichas se ligarían a él, que nunca se mueve.
       */}
      <section
        aria-labelledby="cierre-heading"
        className="cajon cierre relative mt-24 overflow-clip px-6 pt-14 pb-28 text-center sm:mt-32 sm:px-10 sm:pt-20 sm:pb-36"
      >
        <h2
          id="cierre-heading"
          className="heading mx-auto max-w-[18ch] text-[clamp(2.2rem,1.3rem+3.4vw,4rem)] leading-[1.02] text-cajon-ink"
        >
          Tu próximo tema cabe en una ficha
        </h2>
        <p className="mx-auto mt-4 max-w-[46ch] text-lg text-cajon-ink-muted">
          Escribe qué quieres aprender y elige tu nivel. Recibe un curso con fuentes que puedes abrir.
        </p>
        <a href="#nuevo-curso" className="btn btn-sello relative z-10 mt-8 px-7">
          Escribir un tema
        </a>
        <div aria-hidden="true" className="cierre-fichas">
          <span className="ficha cierre-ficha px px-cierre-1" />
          <span className="ficha cierre-ficha px px-cierre-2" />
          <span className="ficha cierre-ficha px px-cierre-3" />
        </div>
      </section>
    </>
  );
}
