"use client";

import Link from "next/link";
import { useRecentCourses } from "@/lib/recent-courses";

/**
 * Tus cursos como guías del fichero: pestañas que asoman detrás de la ficha nueva,
 * escalonadas como las guías de un cajón real. Cada pestaña abre su curso.
 */
export function RecentCourses() {
  const courses = useRecentCourses().slice(0, 4);

  return (
    <nav aria-label="Tus cursos" className="px px-fondo relative z-0 flex min-h-12 items-end gap-2 px-2 sm:gap-3 sm:px-6">
      <h2 className="visually-hidden">Tus cursos</h2>
      {courses.length === 0 ? (
        <span className="mb-[-6px] rounded-t-md border-2 border-b-0 border-dashed text-sm border-cajon-ink-muted/50 px-4 pt-2.5 pb-4 text-cajon-ink-muted">
          Tus cursos aparecerán aquí
        </span>
      ) : (
        <ul className="flex min-w-0 items-end gap-2 sm:gap-3">
          {courses.map((course, i) => (
            <li key={course.id} className="min-w-0" style={{ marginInlineStart: i === 0 ? 0 : undefined }}>
              <Link
                href={`/courses/${course.id}`}
                transitionTypes={["nav-forward"]}
                className="dato mb-[-6px] block max-w-[16rem] truncate rounded-t-md bg-[color-mix(in_oklab,var(--surface)_88%,var(--cajon))] px-4 pt-2.5 pb-4 text-ink transition-[translate,color] hover:-translate-y-0.5 hover:text-sello"
              >
                {course.topic}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </nav>
  );
}
