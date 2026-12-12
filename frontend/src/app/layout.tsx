import type { Metadata, Viewport } from "next";
import { Atkinson_Hyperlegible_Mono, Atkinson_Hyperlegible_Next, Courier_Prime, Literata } from "next/font/google";
import { ScrollFallback } from "@/components/ScrollFallback";
import { SiteHeader } from "@/components/SiteHeader";
import { colorSchemeInitScript } from "@/lib/color-scheme";
import { SITE_NAME, SITE_TAGLINE } from "@/lib/config";
import { introInitScript } from "@/lib/intro";
import { scrollInitScript } from "@/lib/scroll-fallback";
import "./globals.css";

// next/font aloja las fuentes y genera fallbacks con métricas ajustadas (sin saltos de diseño).
// Literata para leer y titular, Atkinson Hyperlegible para la interfaz (y su Mono para el código)
// y Courier Prime solo para los datos de ficha: clasificación, fechas, horas y refs.
const atkinson = Atkinson_Hyperlegible_Next({ variable: "--font-atkinson", subsets: ["latin"], display: "swap" });
const atkinsonMono = Atkinson_Hyperlegible_Mono({
  variable: "--font-atkinson-mono",
  subsets: ["latin"],
  display: "swap",
});
const literata = Literata({
  variable: "--font-literata",
  subsets: ["latin"],
  display: "swap",
  axes: ["opsz"],
  style: ["normal", "italic"],
});
const courier = Courier_Prime({
  variable: "--font-courier",
  subsets: ["latin"],
  weight: ["400", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: `${SITE_NAME}: ${SITE_TAGLINE}`, template: `%s · ${SITE_NAME}` },
  description:
    "Escribe qué quieres aprender y recibe un minicurso con lecciones, ejemplos, ejercicios, quiz y fuentes verificables. Si fallas, el agente prepara una práctica de refuerzo.",
};

export const viewport: Viewport = {
  // Tema claro por defecto; el modo oscuro lo activa el interruptor (ver lib/color-scheme.ts).
  colorScheme: "light",
  themeColor: "#1f2a44",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // suppressHydrationWarning: el script de <head> puede añadir data-color-scheme, data-intro o data-scroll antes de hidratar.
    <html
      lang="es"
      className={`${atkinson.variable} ${atkinsonMono.variable} ${literata.variable} ${courier.variable}`}
      suppressHydrationWarning
    >
      <head>
        {/* Aplica el modo oscuro guardado antes del primer pintado (sin destello). */}
        <script dangerouslySetInnerHTML={{ __html: colorSchemeInitScript }} />
        {/* Marca la entrada de la portada antes del primer pintado, para que no se vea la página debajo. */}
        <script dangerouslySetInnerHTML={{ __html: introInitScript }} />
        {/* Sin animaciones ligadas al scroll en el navegador, activa su respaldo (ver lib/scroll-fallback.ts). */}
        <script dangerouslySetInnerHTML={{ __html: scrollInitScript }} />
      </head>
      <body className="flex min-h-dvh flex-col overflow-x-clip font-sans antialiased">
        <a
          href="#contenido"
          className="visually-hidden z-50 rounded-md bg-sello px-4 py-2 font-bold text-sello-ink focus:fixed focus:top-3 focus:left-3"
        >
          Saltar al contenido
        </a>
        <ScrollFallback />
        <SiteHeader />
        <main id="contenido" tabIndex={-1} className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-10">
          {children}
        </main>
        <footer className="mt-8 border-t border-line">
          <p className="meta mx-auto max-w-6xl px-4 py-7 sm:px-6">
            Las lecciones las escriben agentes de IA a partir de fuentes públicas. Antes de dar por buena una afirmación
            importante, abre la ficha de su fuente.
          </p>
        </footer>
        {/* Live region único para anunciar errores de formulario (ver use-user-invalid-sync). */}
        <div id="form-announcer" aria-live="polite" className="visually-hidden" />
      </body>
    </html>
  );
}
