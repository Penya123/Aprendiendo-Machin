import type { ApiError } from "@deskathon/contracts";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { HttpError } from "./errors";
import { requireUser, type VerifyToken } from "./middleware/auth";
import { courseRoutes, type CourseRoutesDeps } from "./routes/courses";
import { quizAttemptRoutes, type QuizAttemptRoutesDeps } from "./routes/quiz-attempts";
import { unitRoutes, type UnitRoutesDeps } from "./routes/units";

export interface AppDeps extends CourseRoutesDeps, UnitRoutesDeps, QuizAttemptRoutesDeps {
  verifyToken: VerifyToken;
  corsOrigins: string[];
}

export function createApp(deps: AppDeps) {
  const app = new Hono();

  app.use(
    cors({
      origin: deps.corsOrigins,
      allowMethods: ["GET", "POST", "OPTIONS"],
      allowHeaders: ["Authorization", "Content-Type"],
      maxAge: 600,
    }),
  );
  app.get("/health", (c) => c.json({ ok: true }));

  app.use("/api/*", requireUser(deps.verifyToken));
  app.route("/api/courses", courseRoutes(deps));
  app.route("/api/units", unitRoutes(deps));
  app.route("/api/units", quizAttemptRoutes(deps));

  app.notFound((c) =>
    c.json<ApiError>({ error: { code: "not_found", message: "Esa ruta no existe." } }, 404),
  );
  app.onError((error, c) => {
    if (error instanceof HttpError) {
      return c.json<ApiError>({ error: { code: error.code, message: error.message } }, error.status);
    }
    console.error(`${c.req.method} ${c.req.path}`, error);
    return c.json<ApiError>(
      { error: { code: "internal_error", message: "Algo salió mal. Inténtalo de nuevo." } },
      500,
    );
  });
  return app;
}
