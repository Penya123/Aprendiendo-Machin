import { RecentCourses } from "@/components/RecentCourses";
import { TopicForm } from "@/components/TopicForm";

const STEPS = [
  { who: "El Investigador", text: "busca fuentes reales para cada objetivo de aprendizaje." },
  { who: "El Diseñador", text: "escribe las lecciones con un ejemplo, un ejercicio y un quiz." },
  { who: "El Revisor", text: "comprueba que cada afirmación tenga una fuente que la respalde." },
  { who: "Si fallas una pregunta,", text: "aparece en tu curso una práctica enfocada en ese error." },
];

export default function HomePage() {
  return (
    <>
      <section className="max-w-3xl pt-4 sm:pt-10">
        <TopicForm />
      </section>

      <div className="mt-16 grid gap-12 border-t border-line pt-10 lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-16">
        <RecentCourses />

        <section aria-labelledby="how-heading" className="lg:col-start-2">
          <h2 id="how-heading" className="heading text-xl">
            Cómo se prepara tu curso
          </h2>
          <ol className="mt-5 space-y-4">
            {STEPS.map(({ who, text }, i) => (
              <li key={who} className="grid grid-cols-[1.75rem_minmax(0,1fr)] gap-3">
                <span
                  aria-hidden="true"
                  className="inline-grid size-7 place-items-center rounded-full bg-brand-soft text-sm font-bold text-brand"
                >
                  {i + 1}
                </span>
                <p className="text-ink-muted">
                  <strong className="font-bold text-ink">{who}</strong> {text}
                </p>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </>
  );
}
