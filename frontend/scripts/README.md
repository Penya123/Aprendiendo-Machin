# Verificación del selector y del índice

La prueba usa el demo local, Firefox headless y WebDriver BiDi. No necesita
Supabase ni la clave de AI Gateway. Todos los ejecutables vienen de `shell.nix`.
Ejecutar los comandos desde la raíz del repositorio.

En una terminal, arrancar el frontend con las variables públicas vacías para
activar el demo aunque exista un `.env.local` que apunte al backend desplegado:

```bash
nix develop -f shell.nix -c env NEXT_PUBLIC_API_URL= NEXT_PUBLIC_SUPABASE_URL= NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY= npm run dev -w frontend -- --hostname 127.0.0.1 --port 3005
```

En otra terminal, iniciar WebDriver:

```bash
nix develop -f shell.nix --arg withBrowserTests true -c geckodriver --host 127.0.0.1 --port 4447
```

Ejecutar la comprobación desde una tercera terminal:

```bash
nix develop -f shell.nix --arg withBrowserTests true -c node frontend/scripts/check-outline.mjs
```

Comprueba la selección por defecto y los tres niveles, los índices de una y seis
unidades del demo, el nivel y el total al recargar, viewports CSS reales de
1440/768/390 px, ausencia de desbordamiento horizontal y errores del navegador.
Guarda capturas e informe en `/tmp/deskathon-adaptive-outline/` (0600).

Las pruebas de conservación de cursos anteriores, intentos y refuerzos se ejecutan
con `npm test -w frontend` dentro del entorno Nix. El demo mantiene la clave
`aprendiendo:demo:v2`; los cursos anteriores conservan sus fixtures y los nuevos
guardan el índice para reutilizarlo al recargar. Los datos son simulados y sus
cantidades no condicionan al modelo real.


## Fichas aprobadas y sondeo

Con el mismo frontend y WebDriver locales, ejecutar:

```bash
nix develop -f shell.nix --arg withBrowserTests true -c node frontend/scripts/check-approved-lessons.mjs
```

Comprueba que no hay fichas ni enlaces antes de aprobar una lección, que la primera
aparece por sondeo sin recargar, que se ve actividad general sin contadores del índice y que las tres
conservan su orden tras recargar. Verifica encabezados y navegación sin numeración,
viewports 1440/768/390 px, desbordamiento horizontal y errores del navegador.
Las pruebas de componentes (`npm test -w frontend`) comparan además dos índices de
seis con cinco aprobadas por fallo o fusión: misma vista final sin etiqueta parcial,
estimación inicial conservada y navegación por aprobadas entre huecos.
Usa solo datos simulados en localStorage; no llama al backend ni genera contenido real.
Capturas e informe: `/tmp/deskathon-approved-lessons/` (0600).
