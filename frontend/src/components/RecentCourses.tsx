"use client";

import Link from "next/link";
import { useRecentCourses } from "@/lib/recent-courses";

const dateFormat = new Intl.DateTimeFormat("es", { dateStyle: "medium", timeStyle: "short" });

export function RecentCourses() {
  const courses = useRecentCourses();

  return (
    <section aria-labelledby="recent-heading" className="lg:row-start-1">
      <h2 id="recent-heading" className="heading text-xl">
        Tus cursos
      </h2>
      {courses.length === 0 ? (
        <p className="mt-4 max-w-[48ch] text-ink-muted">
          Aquí aparecerán los cursos que generes en este navegador, para que retomes donde lo dejaste.
        </p>
      ) : (
        <ul className="panel mt-4 divide-y divide-line overflow-hidden">
          {courses.map((course) => (
            <li key={course.id}>
              <Link
                href={`/courses/${course.id}`}
                className="group flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 px-5 py-4 transition-colors hover:bg-surface-muted/60"
              >
                <span className="heading text-lg group-hover:text-brand">{course.topic}</span>
                <span className="meta">
                  <time dateTime={course.createdAt}>{dateFormat.format(new Date(course.createdAt))}</time>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
