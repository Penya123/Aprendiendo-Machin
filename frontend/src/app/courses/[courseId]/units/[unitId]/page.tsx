import type { Metadata } from "next";
import { Suspense } from "react";
import { UnitSkeleton } from "@/components/Skeletons";
import { UnitScreen } from "@/components/UnitScreen";

export const metadata: Metadata = { title: "Lección" };

export default function UnitPage({ params }: PageProps<"/courses/[courseId]/units/[unitId]">) {
  return (
    <Suspense fallback={<UnitSkeleton />}>
      <UnitScreen params={params} />
    </Suspense>
  );
}
