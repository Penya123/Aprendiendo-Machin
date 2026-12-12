import assert from "node:assert/strict";
import test from "node:test";
import { createClient } from "@supabase/supabase-js";
import { planFixture } from "@deskathon/contracts/fixtures";
import { createCourseRepository } from "../src/db/repositories/courses";

test("guarda el nivel elegido y escribe índice y total mediante una sola RPC", async () => {
  const requests: { path: string; body: unknown }[] = [];
  const db = createClient("https://database.example.org", "test-server-key", {
    auth: { persistSession: false },
    global: { fetch: async (url, init) => {
      const path = new URL(String(url)).pathname;
      requests.push({ path, body: JSON.parse(String(init?.body)) });
      return path.includes("/rpc/") ? new Response(null, { status: 204 })
        : new Response(JSON.stringify({ id: "course-1" }), { headers: { "Content-Type": "application/json" } });
    } },
  });
  const repo = createCourseRepository(db);
  assert.equal(await repo.create("user-1", "Probabilidad", "advanced"), "course-1");
  assert.deepEqual(requests[0]!.body, { user_id: "user-1", topic: "Probabilidad", level: "advanced" });
  await repo.savePlan("course-1", planFixture);
  assert.deepEqual(requests.slice(1), [{ path: "/rest/v1/rpc/save_course_plan_with_evidence",
    body: { p_course_id: "course-1", p_plan: planFixture, p_first_research: null } }]);
});

test("un error de la transacción se propaga para que el workflow reintente", async () => {
  const db = createClient("https://database.example.org", "test-server-key", {
    auth: { persistSession: false }, global: { fetch: async () => new Response(
      JSON.stringify({ message: "rollback" }), { status: 500, headers: { "Content-Type": "application/json" } },
    ) },
  });
  await assert.rejects(createCourseRepository(db).savePlan("course-1", planFixture), /rollback/);
});

test("la estimación conserva los seis objetivos originales aunque la fusión deje cinco unidades", async () => {
  const { courseReadyFixture } = await import("@deskathon/contracts/fixtures");
  const original = courseReadyFixture;
  const db = createClient("https://database.example.org", "test-server-key", {
    auth: { persistSession: false }, global: { fetch: async url => {
      const body = new URL(String(url)).pathname.endsWith("/courses") ? {
        ...original, lesson_count: 5, plan_objectives: Array.from({ length: 6 }, (_, i) => `Objetivo ${i}`),
        created_at: original.createdAt,
      } : [];
      return new Response(JSON.stringify(body), { headers: { "Content-Type": "application/json" } });
    } },
  });
  const result = await createCourseRepository(db).getForUser(original.id, "user");
  assert.equal(result!.initialLessonCount, 6);
  assert.equal(result!.lessonCount, 5);
});
