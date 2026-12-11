# Frontend · Next.js (Vercel)

Interfaz del recorrido de la demo: portada con el campo `topic`, índice con el progreso de la generación, lección con
fuentes y citas, quiz y práctica de refuerzo. Ver `../AGENTS.md` para el contexto completo.

## Arrancar

```bash
npm install
cp .env.example .env.local   # opcional: sin NEXT_PUBLIC_API_URL arranca en modo demo
npm run dev                  # http://localhost:3000
```

- **Modo demo** (sin `NEXT_PUBLIC_API_URL`): usa `src/lib/mock-api.ts` y los datos de `src/lib/fixtures/`. La generación
  avanza sola (índice → lección 1 → 2 → 3), el quiz se califica y, si fallas, aparece el refuerzo. Todo se guarda en
  `localStorage`, así que recargar conserva el curso y el intento.
- **Con backend**: define `NEXT_PUBLIC_API_URL`, `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. El
  navegador crea la sesión anónima de Supabase y llama a la API con `Authorization: Bearer <token>`.

## Dónde está cada cosa

| Ruta | Qué es |
| --- | --- |
| `src/app/page.tsx` | Portada: tema + «Generar curso» |
| `src/app/courses/[courseId]/page.tsx` | Índice, progreso y actividad de los agentes (sondeo cada 2 s) |
| `src/app/courses/[courseId]/units/[unitId]/page.tsx` | Lección, ejemplo, ejercicio, citas, fuentes, quiz y refuerzo |
| `src/lib/contracts.ts` | Tipos de la API. Reemplazar por `@deskathon/contracts` cuando Backend lo publique |
| `src/lib/api-client.ts` | Cliente HTTP (o mock en modo demo) |

## Navegadores

Chrome, Edge, Brave, Opera (Chromium), Firefox y Safari recientes. Se usan funciones Baseline (`light-dark()`,
`:user-invalid`, container queries, `<progress>` nativo con estilos propios) y donde una no es Baseline Widely available
hay fallback o mejora progresiva (p. ej. el spinner usa `mask-image` en Firefox).
