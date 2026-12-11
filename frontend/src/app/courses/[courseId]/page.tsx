import type { Metadata } from "next";
import { Suspense } from "react";
import { PageTransition } from "@/components/PageTransition";
import { CourseScreen } from "@/components/CourseScreen";
import { CourseSkeleton } from "@/components/Skeletons";

export const metadata: Metadata = { title: "Curso" };

export default function CoursePage({ params }: PageProps<"/courses/[courseId]">) {
  return (
    <PageTransition>
      <Suspense fallback={<CourseSkeleton />}>
        <CourseScreen params={params} />
      </Suspense>
    </PageTransition>
  );
}
