"use client";

import { use, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api-client";
import type { CourseResponse } from "@/lib/contracts";
import { rememberCourse } from "@/lib/recent-courses";
import { isInProgress } from "@/lib/status";
import { usePolledResource } from "@/lib/use-polled-resource";
import { canOpenUnit } from "./CourseIndex";
import { CourseView } from "./CourseView";
import { ErrorState } from "./ErrorState";
import { ReconnectNotice } from "./ReconnectNotice";
import { CourseSkeleton } from "./Skeletons";

/** Manda el estado del curso: una vez cerrado no queda trabajo, aunque una lección no se generara. */
const stillGenerating = (course: CourseResponse) => isInProgress(course.status);

export function CourseScreen({ params }: { params: Promise<{ courseId: string }> }) {
  const { courseId } = use(params);
  const { data: course, error, refresh } = usePolledResource(() => api.getCourse(courseId), stillGenerating);
  const announcement = useReadyAnnouncements(course);

  useEffect(() => {
    if (course) rememberCourse({ id: course.id, topic: course.topic });
  }, [course?.id, course?.topic]); // eslint-disable-line react-hooks/exhaustive-deps

  if (error && !course) return <ErrorState error={error} onRetry={refresh} />;
  if (!course) return <CourseSkeleton />;

  return <>
    <p role="status" className="visually-hidden">{announcement}</p>
    <ReconnectNotice error={error} />
    <CourseView course={course} />
  </>;
}

/** Anuncia por el live region cada lección que pasa a estar lista. */
function useReadyAnnouncements(course: CourseResponse | null) {
  const seen = useRef<Set<string> | null>(null);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!course) return;
    const ready = course.units.filter(canOpenUnit);
    if (seen.current === null) {
      seen.current = new Set(ready.map((u) => u.id));
      return;
    }
    const fresh = ready.filter((u) => !seen.current?.has(u.id));
    fresh.forEach((u) => seen.current?.add(u.id));
    if (fresh.length > 0) {
      const isFirst = fresh.length === ready.length;
      const waiting = course.units.some((u) => isInProgress(u.status));
      setMessage(
        fresh.map((u) => `Ya puedes estudiar: ${u.title}.`).join(" ") +
          (isFirst && waiting ? " Puedes ir empezándola mientras preparamos las demás." : ""),
      );
    }
  }, [course]);

  return message;
}
