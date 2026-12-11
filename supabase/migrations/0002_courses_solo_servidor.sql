-- =====================================================================
-- Los cursos se crean solo con POST /api/courses.
--
-- 0001 permitía insertarlos desde el navegador, pero esas filas nunca
-- entran a la cola de generación y se quedarían en 'queued'. El servidor
-- no se ve afectado: usa service_role, que se salta RLS.
-- =====================================================================
drop policy if exists "courses: crear propio" on public.courses;
revoke insert (topic, level, lesson_count) on public.courses from authenticated;
revoke insert on public.courses from authenticated;
