import { PenIcon, SearchIcon, ShieldIcon, TargetIcon } from "@/components/Icons";
import { RecentCourses } from "@/components/RecentCourses";
import { TopicForm } from "@/components/TopicForm";

const STEPS = [
  {
    icon: SearchIcon,
    title: "Investiga",
    text: "El Investigador busca fuentes reales para cada objetivo de aprendizaje.",
  },
  {
    icon: PenIcon,
    title: "Redacta",
    text: "El Diseñador escribe lecciones con ejemplos, ejercicios y un quiz.",
  },
  {
    icon: ShieldIcon,
    title: "Revisa",
    text: "El Revisor comprueba que cada afirmación esté respaldada por una fuente.",
  },
  {
    icon: TargetIcon,
    title: "Refuerza",
    text: "Si fallas una pregunta, recibes una práctica enfocada en ese error.",
  },
];

export default function HomePage() {
  return (
    <>
      <section aria-labelledby="hero-heading" className="mx-auto max-w-3xl text-center">
        <p className="text-sm font-medium tracking-wide text-accent uppercase">Aprendizaje autodidacta guiado</p>
        <h1
          id="hero-heading"
          className="mt-3 font-serif text-[clamp(2.1rem,1.4rem+3vw,3.5rem)] leading-[1.1] font-semibold tracking-tight"
        >
          Un curso a tu medida, con fuentes que puedes comprobar
        </h1>
        <p className="mx-auto mt-4 max-w-[60ch] text-lg text-ink-muted">
          Dinos qué quieres aprender. Nuestros agentes investigan, redactan y revisan un minicurso listo para estudiar,
          y te ayudan a corregir tus errores.
        </p>
      </section>

      <div className="mx-auto mt-10 max-w-3xl rounded-2xl border border-line bg-surface p-6 shadow-sm sm:p-8">
        <TopicForm />
      </div>

      <section aria-labelledby="how-heading" className="mx-auto mt-16 max-w-5xl">
        <h2 id="how-heading" className="text-center font-serif text-2xl font-semibold">
          Cómo se prepara tu curso
        </h2>
        <ol className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map(({ icon: Icon, title, text }, i) => (
            <li key={title} className="rounded-xl border border-line bg-surface p-5">
              <span className="flex items-center gap-3">
                <span className="inline-grid size-9 place-items-center rounded-lg bg-brand-soft text-brand">
                  <Icon />
                </span>
                <span className="font-serif text-lg font-semibold">
                  <span className="text-ink-muted">{i + 1}.</span> {title}
                </span>
              </span>
              <p className="mt-3 text-sm text-ink-muted">{text}</p>
            </li>
          ))}
        </ol>
      </section>

      <div className="mx-auto max-w-5xl">
        <RecentCourses />
      </div>
    </>
  );
}
