import { createHash } from "node:crypto";
import { hostname } from "node:os";
import { serve } from "@hono/node-server";
import { loadConfig } from "./config";
import { createAttemptRepository } from "./db/repositories/attempts";
import { createCourseRepository } from "./db/repositories/courses";
import { createEventRepository } from "./db/repositories/events";
import { createReinforcementRepository } from "./db/repositories/reinforcements";
import { createUnitRepository } from "./db/repositories/units";
import { createAdminClient } from "./db/supabase/admin";
import { createApp } from "./http/app";
import { createTokenVerifier } from "./http/middleware/auth";
import { createMockAgents, createRealAgents } from "./workflows/agents";
import { processJob, type WorkflowDeps } from "./workflows/process-job";
import { createLocalQueue } from "./workflows/queue";

const config = loadConfig();
const db = createAdminClient(config.SUPABASE_URL, config.SUPABASE_SECRET_KEY);
const courses = createCourseRepository(db);
const units = createUnitRepository(db);
const reinforcements = createReinforcementRepository(db);
const events = createEventRepository(db);

// Identifica los trabajos de esta máquina sin guardar su nombre en la base de datos.
const machine = createHash("sha256").update(hostname()).digest("hex").slice(0, 8);
const idPrefix = `local-${machine}-`;

const queue = createLocalQueue((job, delivery) => processJob(job, delivery, deps), { idPrefix });
const deps: WorkflowDeps = {
  agents: config.AGENTS === "real" ? createRealAgents() : createMockAgents(),
  courses,
  units,
  reinforcements,
  events,
  queue,
};

const app = createApp({
  courses,
  units,
  attempts: createAttemptRepository(db),
  reinforcements,
  events,
  queue,
  verifyToken: createTokenVerifier(db),
  corsOrigins: config.CORS_ORIGIN,
});

serve({ fetch: app.fetch, port: config.PORT }, ({ port }) => {
  console.log(`API local en http://localhost:${port}`);
  console.log(
    config.AGENTS === "real"
      ? "Agentes REALES (consumen AI Gateway)"
      : "Agentes SIMULADOS; usa AGENTS=real en backend/.env para los reales",
  );
});

// La cola vive en memoria: al reiniciar, retoma lo que esta máquina dejó a medias.
// Antes reabre los cursos anteriores que terminaron con lecciones rechazadas.
try {
  await courses.reopenRejected(idPrefix);
  for (const courseId of await courses.listInterrupted(idPrefix)) {
    console.log(`Retomando el curso ${courseId}`);
    await queue.enqueue({ type: "plan", courseId });
  }
  for (const reinforcementId of await reinforcements.listInterrupted(idPrefix)) {
    console.log(`Retomando la práctica ${reinforcementId}`);
    await queue.enqueue({ type: "reinforcement", reinforcementId });
  }
} catch (error) {
  console.error("No se pudieron retomar los trabajos pendientes:", error);
}
