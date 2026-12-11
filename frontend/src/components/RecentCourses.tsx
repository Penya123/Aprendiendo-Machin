"use client";

import Link from "next/link";
import { useRecentCourses } from "@/lib/recent-courses";
import { ArrowRightIcon } from "./Icons";

const dateFormat = new Intl.DateTimeFormat("es", { dateStyle: "medium", timeStyle: "short" });

export function RecentCourses() {
  const courses = useRecentCourses();
  if (courses.length === 0) return null;

  return (
    <section aria-labelledby="recent-heading" className="mt-12">
      <h2 id="recent-heading" className="font-serif text-xl font-semibold">
        Continúa donde lo dejaste
      </h2>
      <ul className="mt-4 grid gap-3 sm:grid-cols-2">
        {courses.map((course) => (
          <li key={course.id}>
            <Link
              href={`/courses/${course.id}`}
              className="group flex items-center justify-between gap-3 rounded-xl border border-line bg-surface px-4 py-3 transition-colors hover:border-brand"
            >
              <span className="min-w-0">
                <span className="block truncate font-medium text-ink group-hover:text-brand">{course.topic}</span>
                <span className="block text-xs text-ink-muted">
                  Creado el <time dateTime={course.createdAt}>{dateFormat.format(new Date(course.createdAt))}</time>
                </span>
              </span>
              <ArrowRightIcon className="shrink-0 text-ink-muted group-hover:text-brand" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
