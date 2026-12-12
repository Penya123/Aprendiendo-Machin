import {
  createCourseRequestSchema,
  type CreateCourseResponse,
  type GetCourseResponse,
} from "@deskathon/contracts";
import { Hono } from "hono";
import { z } from "zod";
import type { CourseRepository } from "../../db/repositories/courses";
import type { JobQueue } from "../../workflows/queue";
import { HttpError } from "../errors";
import type { AuthEnv } from "../middleware/auth";

export interface CourseRoutesDeps {
  courses: Pick<CourseRepository, "create" | "setRunId" | "getForUser" | "fail">;
  queue: JobQueue;
}

export function courseRoutes({ courses, queue }: CourseRoutesDeps) {
  return new Hono<AuthEnv>()
    .post("/", async (c) => {
      const body = createCourseRequestSchema.safeParse(await c.req.json().catch(() => null));
      if (!body.success) {
        throw new HttpError("invalid_request", "Escribe un tema de entre 2 y 200 caracteres y un nivel válido.");
      }
      const courseId = await courses.create(c.get("userId"), body.data.topic, body.data.level);
      try {
        await courses.setRunId(courseId, await queue.enqueue({ type: "plan", courseId }));
      } catch (error) {
        // Sin trabajo en la cola, el curso se quedaría en queued para siempre.
        await courses.fail(courseId, "No se pudo iniciar la generación. Inténtalo de nuevo.");
        throw error;
      }
      return c.json<CreateCourseResponse>({ courseId }, 202);
    })
    .get("/:courseId", async (c) => {
      const courseId = z.uuid().safeParse(c.req.param("courseId"));
      const course = courseId.success && (await courses.getForUser(courseId.data, c.get("userId")));
      if (!course) throw new HttpError("not_found", "No encontramos ese curso.");
      return c.json<GetCourseResponse>(course);
    });
}
