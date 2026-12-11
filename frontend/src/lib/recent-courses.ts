"use client";

import { useSyncExternalStore } from "react";

/** Cursos abiertos en este navegador, para retomarlos desde la portada. */
export interface RecentCourse {
  id: string;
  topic: string;
  createdAt: string;
}

const KEY = "aprendiendo:recent-courses";
const MAX = 6;
const listeners = new Set<() => void>();
const EMPTY: RecentCourse[] = [];
let cache: { raw: string | null; value: RecentCourse[] } = { raw: null, value: EMPTY };

function read(): RecentCourse[] {
  const raw = window.localStorage.getItem(KEY);
  if (raw !== cache.raw) {
    try {
      cache = { raw, value: raw ? (JSON.parse(raw) as RecentCourse[]) : EMPTY };
    } catch {
      cache = { raw, value: EMPTY };
    }
  }
  return cache.value;
}

export function rememberCourse(course: Omit<RecentCourse, "createdAt">) {
  const next = [{ ...course, createdAt: new Date().toISOString() }, ...read().filter((c) => c.id !== course.id)].slice(
    0,
    MAX,
  );
  window.localStorage.setItem(KEY, JSON.stringify(next));
  listeners.forEach((notify) => notify());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => event.key === KEY && listener();
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function useRecentCourses(): RecentCourse[] {
  return useSyncExternalStore(subscribe, read, () => EMPTY);
}
