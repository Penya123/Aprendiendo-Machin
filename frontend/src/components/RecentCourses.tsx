"use client";

import Link from "next/link";
import { useRecentCourses } from "@/lib/recent-courses";
import { ArrowRightIcon } from "./Icons";

const dateFormat = new Intl.DateTimeFormat("es", { dateStyle: "medium", timeStyle: "short" });

export function RecentCourses() {
  const courses = useRecentCourses();
  if (courses.length === 0) return null;

  return (
    <section aria-labelledby="recent-heading" className="mt-16">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 id="recent-heading" className="titular text-[clamp(1.5rem,1.2rem+1vw,2rem)]">
          Continúa donde lo dejaste
        </h2>
        <p className="rotulo">En este navegador</p>
      </div>
      <hr className="regla mt-4" />
      <ul className="mt-5 grid gap-3 sm:grid-cols-2">
        {courses.map((course) => (
          <li key={course.id}>
            <Link
              href={`/courses/${course.id}`}
              className="hoja group flex items-center justify-between gap-3 px-5 py-4"
            >
              <span className="min-w-0">
                <span className="block truncate font-serif text-xl text-ink group-hover:text-brand">
                  {course.topic}
                </span>
                <span className="rotulo mt-1 block">
                  Creado el <time dateTime={course.createdAt}>{dateFormat.format(new Date(course.createdAt))}</time>
                </span>
              </span>
              <ArrowRightIcon className="shrink-0 text-ink-muted transition-[translate] group-hover:translate-x-1 group-hover:text-brand" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
