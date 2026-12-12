"use client";

import { useSyncExternalStore } from "react";

/** Cursos abiertos en este navegador, para retomarlos desde la portada. */
export interface RecentCourse {
  id: string;
  topic: string;
  /** Última vez que se abrió. */
  createdAt: string;
}

const KEY = "aprendiendo:recent-courses";
/** La portada muestra los que caben y el resto en «Todos»; el tope solo evita crecer sin fin. */
const MAX = 200;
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

function save(courses: RecentCourse[]) {
  window.localStorage.setItem(KEY, JSON.stringify(courses.slice(0, MAX)));
  listeners.forEach((notify) => notify());
}

export function rememberCourse(course: Omit<RecentCourse, "createdAt">) {
  save([{ ...course, createdAt: new Date().toISOString() }, ...read().filter((c) => c.id !== course.id)]);
}

/** Un curso quitado y el lugar que ocupaba, para poder deshacerlo. */
export interface ForgottenCourse {
  course: RecentCourse;
  index: number;
}

/**
 * Quita el curso de la lista de este navegador. No lo borra del servidor: su enlace sigue funcionando
 * y, si se vuelve a abrir, regresa a la lista.
 */
export function forgetCourse(id: string): ForgottenCourse | null {
  const courses = read();
  const index = courses.findIndex((course) => course.id === id);
  if (index < 0) return null;
  save(courses.filter((course) => course.id !== id));
  return { course: courses[index]!, index };
}

export function restoreCourse({ course, index }: ForgottenCourse) {
  const others = read().filter((c) => c.id !== course.id);
  save([...others.slice(0, index), course, ...others.slice(index)]);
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
