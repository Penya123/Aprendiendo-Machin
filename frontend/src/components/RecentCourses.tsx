"use client";

import Link from "next/link";
import { type MouseEvent as ReactMouseEvent, type ReactNode,
  type RefObject, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { callNumber } from "@/lib/call-number";
import {
  forgetCourse,
  type ForgottenCourse,
  type RecentCourse,
  restoreCourse,
  useRecentCourses,
} from "@/lib/recent-courses";
import { XIcon } from "./Icons";

/**
 * Cuántas pestañas caben sin recortarse hasta ser ilegibles, según el ancho de la ficha de atrás:
 * una en el móvil y hasta cuatro en escritorio. La pestaña i aparece desde su ancho, y con n cursos
 * «Todos» desaparece justo cuando ya se ve la última.
 */
const TAB_FROM = ["flex", "hidden @min-[28rem]:flex", "hidden @min-[40rem]:flex", "hidden @min-[58rem]:flex"];
const ALL_UNTIL = ["hidden", "hidden", "@min-[28rem]:hidden", "@min-[40rem]:hidden", "@min-[58rem]:hidden"];

/**
 * Tus cursos como guías del fichero: pestañas que salen de la ficha de atrás, escalonadas como las de
 * un cajón real. El margen lateral es el de esa ficha (inset-x-6, sm:inset-x-12) más, al menos,
 * parte de su esquina redondeada: si cambia en page.tsx, cambia aquí.
 */
export function RecentCourses() {
  const courses = useRecentCourses();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const { forgotten, forget, undo, hide } = useForget(dialogRef, courses.length);

  return (
    <>
      <nav aria-label="Tus cursos" className="px px-fondo relative z-0 origin-bottom px-7 sm:px-15">
        <h2 className="visually-hidden">Tus cursos</h2>
        <div className="@container flex min-h-12 items-end gap-2 sm:gap-3">
          {courses.length === 0 ? (
            <span className="rounded-t-md border-2 border-b-0 border-dashed border-cajon-ink-muted/50 px-4 pt-2.5 pb-3 text-sm text-cajon-ink-muted">
              Tus cursos aparecerán aquí
            </span>
          ) : (
            <>
              <ul className="flex min-w-0 items-end gap-2 sm:gap-3">
                {courses.slice(0, TAB_FROM.length).map((course, i) => (
                  // Si falta espacio, ceden los nombres largos: los cortos (hasta 13 letras) se leen completos.
                  <li
                    key={course.id}
                    className={`pestana pestana-curso min-w-0 max-w-[16rem] ${TAB_FROM[i]} ${course.topic.length <= 13 ? "@min-[16.5rem]:shrink-0" : ""}`}
                  >
                    <Link
                      href={`/courses/${course.id}`}
                      transitionTypes={["nav-forward"]}
                      title={course.topic}
                      className="dato min-w-0 flex-1 truncate leading-6"
                    >
                      {course.topic}
                    </Link>
                    <ForgetButton course={course} onForget={forget} />
                  </li>
                ))}
              </ul>
              <button
                type="button"
                aria-haspopup="dialog"
                onClick={() => dialogRef.current?.showModal()}
                className={`pestana pestana-todos ms-auto shrink-0 text-sm leading-6 font-bold ${ALL_UNTIL[courses.length] ?? ""}`}
              >
                Todos ({courses.length})
              </button>
            </>
          )}
        </div>
        <p role="status" className="visually-hidden">
          {forgotten && `Quitaste «${forgotten.course.topic}» de tus cursos.`}
        </p>
      </nav>
      {/* En <body>: dentro de la portada, las secciones siguientes lo taparían. */}
      {forgotten &&
        createPortal(
          <div className="aviso-quitado aviso-flotante">
            <Forgotten forgotten={forgotten} onUndo={undo} onHide={hide} />
          </div>,
          document.body,
        )}
      <AllCourses ref={dialogRef} courses={courses} onForget={forget}>
        {forgotten && (
          <div className="aviso-quitado">
            <Forgotten forgotten={forgotten} onUndo={undo} onHide={hide} />
          </div>
        )}
      </AllCourses>
    </>
  );
}

type OnForget = (course: RecentCourse, event: ReactMouseEvent<HTMLButtonElement>) => void;

/** Quita un curso de la lista, lo recuerda para deshacerlo y lleva el foco a la ficha vecina. */
function useForget(dialogRef: RefObject<HTMLDialogElement | null>, total: number) {
  const [forgotten, setForgotten] = useState<ForgottenCourse | null>(null);

  const forget: OnForget = (course, event) => {
    const item = event.currentTarget.closest("li");
    const neighbor = [item?.nextElementSibling, item?.previousElementSibling].find(
      (li) => li instanceof HTMLElement && li.offsetParent !== null,
    );
    setForgotten(forgetCourse(course.id));
    if (total === 1) dialogRef.current?.close();
    neighbor?.querySelector("a")?.focus({ preventScroll: true });
  };
  const hide = () => setForgotten(null);
  const undo = () => {
    if (forgotten) restoreCourse(forgotten);
    hide();
  };
  return { forgotten, forget, undo, hide };
}

function ForgetButton({ course, onForget, className = "" }: { course: RecentCourse; onForget: OnForget; className?: string }) {
  const label = `Quitar «${course.topic}» de tus cursos`;
  return (
    <button
      type="button"
      aria-label={label}
      title="Quitar de tus cursos"
      onClick={(event) => onForget(course, event)}
      className={`quitar ${className}`}
    >
      <XIcon />
    </button>
  );
}

const UNDO_MS = 10_000;

/** Aviso con «Deshacer». Se va solo, salvo que se esté usando. */
function Forgotten({ forgotten, onUndo, onHide }: { forgotten: ForgottenCourse; onUndo: () => void; onHide: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const hideRef = useRef(onHide);
  useEffect(() => {
    hideRef.current = onHide;
  });
  useEffect(() => {
    const timer = setInterval(() => {
      if (!ref.current?.matches(":hover, :focus-within")) hideRef.current();
    }, UNDO_MS);
    return () => clearInterval(timer);
  }, [forgotten]);

  return (
    <div ref={ref} className="flex items-center gap-3">
      <p className="min-w-0 flex-1 truncate">Quitaste «{forgotten.course.topic}»</p>
      <button type="button" onClick={onUndo} className="min-h-11 shrink-0 px-2 font-bold underline underline-offset-4">
        Deshacer
      </button>
    </div>
  );
}

const openedOn = new Intl.DateTimeFormat("es", { day: "numeric", month: "short", year: "numeric" });

/** El cajón completo: todos los cursos, con su nombre entero. El último que abriste va primero. */
function AllCourses({ ref, courses, onForget, children }: {
  ref: RefObject<HTMLDialogElement | null>;
  courses: RecentCourse[];
  onForget: OnForget;
  /** Aviso de «Deshacer»: con el cajón abierto, lo de fuera no se puede pulsar. */
  children: ReactNode;
}) {
  const close = () => ref.current?.close();

  // Safari aún no admite closedby: ahí, un clic fuera del cajón lo cierra a mano.
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog || "closedBy" in HTMLDialogElement.prototype) return;
    const onClick = (event: MouseEvent) => {
      if (event.target !== dialog) return;
      const { top, bottom, left, right } = dialog.getBoundingClientRect();
      const inside = event.clientY >= top && event.clientY <= bottom && event.clientX >= left && event.clientX <= right;
      if (!inside) dialog.close();
    };
    dialog.addEventListener("click", onClick);
    return () => dialog.removeEventListener("click", onClick);
  }, [ref]);

  return (
    <dialog ref={ref} {...{ closedby: "any" }} aria-labelledby="todos-heading" className="cajon todos">
      <div className="flex items-center justify-between gap-4 px-5 pt-4 pb-3 sm:px-7 sm:pt-5">
        <h2 id="todos-heading" className="heading text-2xl text-cajon-ink">
          Tus cursos
        </h2>
        <button type="button" onClick={close} className="btn btn-quiet min-h-11 px-4">
          Cerrar
        </button>
      </div>
      <ul className="todos-lista grid content-start gap-3 px-5 pt-1 pb-5 sm:grid-cols-2 sm:px-7 sm:pb-7">
        {courses.map((course) => (
          <li key={course.id} className="relative min-w-0">
            {/* Se cierra al salir: si no, seguiría abierto al volver a la portada. */}
            <Link
              href={`/courses/${course.id}`}
              transitionTypes={["nav-forward"]}
              onClick={close}
              className="ficha group block h-full overflow-hidden"
            >
              <span className="ficha-cabecera dato flex items-baseline justify-between gap-3 pt-2.5 pr-12 pb-1.5 pl-4 text-ink-muted">
                <span className="font-bold text-sello">{callNumber(course.topic)}</span>
                <span>{openedOn.format(new Date(course.createdAt))}</span>
              </span>
              <span className="heading block px-4 pt-2.5 pb-3.5 text-lg leading-snug break-words group-hover:text-sello">
                {course.topic}
              </span>
            </Link>
            <ForgetButton course={course} onForget={onForget} className="quitar-ficha" />
          </li>
        ))}
      </ul>
      <div role="status" className="shrink-0">
        {children}
      </div>
    </dialog>
  );
}
