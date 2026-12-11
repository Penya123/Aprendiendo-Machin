import { RecentCourses } from "@/components/RecentCourses";
import { TopicForm } from "@/components/TopicForm";
import { toRoman } from "@/lib/roman";

const STEPS = [
  {
    agent: "Investigador",
    title: "Investiga",
    text: "Busca fuentes reales para cada objetivo de aprendizaje.",
  },
  {
    agent: "Diseñador",
    title: "Redacta",
    text: "Escribe lecciones con ejemplos, ejercicios y un quiz.",
  },
  {
    agent: "Revisor",
    title: "Revisa",
    text: "Comprueba que cada afirmación esté respaldada por una fuente.",
  },
  {
    agent: "Diseñador y Revisor",
    title: "Refuerza",
    text: "Si fallas una pregunta, recibes una práctica enfocada en ese error.",
  },
];

export default function HomePage() {
  return (
    // La portada conserva el estilo editorial del Deskathon (globals.css: .estilo-deskathon).
    <div className="estilo-deskathon">
      <section aria-labelledby="hero-heading" className="grid gap-10 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:items-end">
        <div>
          <p className="rotulo">
            Aprendizaje autodidacta
            <span className="rombo" aria-hidden="true" />
            Fuentes verificables
          </p>
          <h1 id="hero-heading" className="titular mt-5 text-[clamp(2.6rem,1.6rem+4.2vw,5rem)]">
            Un curso a tu medida, con fuentes que puedes <em className="text-brand">comprobar</em>.
          </h1>
          <p className="mt-6 max-w-[34em] font-serif text-[clamp(1.15rem,1rem+0.5vw,1.4rem)] leading-snug text-ink-muted">
            Dinos qué quieres aprender. Nuestros agentes investigan, redactan y revisan un minicurso listo para
            estudiar, y te ayudan a corregir tus errores.
          </p>
        </div>

        <div className="hoja p-6 shadow-lift sm:p-8">
          <TopicForm />
        </div>
      </section>

      <section aria-labelledby="how-heading" className="mt-20">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <h2 id="how-heading" className="titular text-[clamp(1.7rem,1.3rem+1.4vw,2.4rem)]">
            Cómo se prepara tu curso
          </h2>
          <p className="rotulo">Cuatro pasos · tres agentes</p>
        </div>
        <hr className="regla mt-4" />
        <ol className="mt-2 grid sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map(({ agent, title, text }, i) => (
            <li
              key={title}
              className="border-line py-6 sm:px-5 sm:first:ps-0 sm:even:border-s lg:border-s lg:first:border-s-0"
            >
              <span aria-hidden="true" className="gotica block text-[3.25rem] text-brand">
                {toRoman(i + 1)}
              </span>
              <h3 className="mt-3 font-sans text-xl font-bold tracking-[-0.025em]">{title}</h3>
              <p className="rotulo mt-1">{agent}</p>
              <p className="mt-3 font-serif text-[1.05rem] leading-snug text-ink-muted">{text}</p>
            </li>
          ))}
        </ol>
      </section>

      <RecentCourses />
    </div>
  );
}
