import type { Metadata, Viewport } from "next";
import {
  Atkinson_Hyperlegible_Mono,
  Atkinson_Hyperlegible_Next,
  Geist_Mono,
  Host_Grotesk,
  Jacquard_24,
  Literata,
  Newsreader,
} from "next/font/google";
import { SiteHeader } from "@/components/SiteHeader";
import { colorSchemeInitScript } from "@/lib/color-scheme";
import { SITE_NAME, SITE_TAGLINE } from "@/lib/config";
import "./globals.css";

// next/font aloja las fuentes y genera fallbacks con métricas ajustadas (sin saltos de diseño).
// Atkinson Hyperlegible (interfaz y código) está diseñada para distinguir bien cada letra;
// Literata (lecciones y titulares) para leer textos largos en pantalla.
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

// Fuentes de la portada, que conserva el estilo editorial del Deskathon (.estilo-deskathon).
const newsreader = Newsreader({
  variable: "--font-newsreader",
  subsets: ["latin"],
  display: "swap",
  axes: ["opsz"],
  style: ["normal", "italic"],
});
const hostGrotesk = Host_Grotesk({ variable: "--font-host-grotesk", subsets: ["latin"], display: "swap" });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"], display: "swap" });
const jacquard = Jacquard_24({ variable: "--font-jacquard", subsets: ["latin"], weight: "400", display: "swap" });

export const metadata: Metadata = {
  title: { default: `${SITE_NAME}: ${SITE_TAGLINE}`, template: `%s · ${SITE_NAME}` },
  description:
    "Escribe qué quieres aprender y recibe un minicurso con lecciones, ejemplos, ejercicios, quiz y fuentes verificables. Si fallas, el agente prepara una práctica de refuerzo.",
};

export const viewport: Viewport = {
  // Tema claro por defecto; el modo oscuro lo activa el interruptor (ver lib/color-scheme.ts).
  colorScheme: "light",
  themeColor: "#f2f4f2",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // suppressHydrationWarning: el script de <head> puede añadir data-color-scheme antes de hidratar.
    <html
      lang="es"
      className={`${atkinson.variable} ${atkinsonMono.variable} ${literata.variable} ${newsreader.variable} ${hostGrotesk.variable} ${geistMono.variable} ${jacquard.variable}`}
      suppressHydrationWarning
    >
      <head>
        {/* Aplica el modo oscuro guardado antes del primer pintado (sin destello). */}
        <script dangerouslySetInnerHTML={{ __html: colorSchemeInitScript }} />
      </head>
      <body className="flex min-h-dvh flex-col font-sans antialiased">
        <a
          href="#contenido"
          className="visually-hidden z-50 rounded-md bg-brand px-4 py-2 font-bold text-brand-ink focus:fixed focus:top-3 focus:left-3"
        >
          Saltar al contenido
        </a>
        <SiteHeader />
        <main id="contenido" tabIndex={-1} className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6 sm:py-12">
          {children}
        </main>
        <footer className="border-t border-line">
          <p className="meta mx-auto max-w-6xl px-4 py-8 sm:px-6">
            Las lecciones las escriben agentes de IA a partir de fuentes públicas. Antes de dar por buena una afirmación
            importante, abre la fuente que la respalda.
          </p>
        </footer>
        {/* Live region único para anunciar errores de formulario (ver use-user-invalid-sync). */}
        <div id="form-announcer" aria-live="polite" className="visually-hidden" />
      </body>
    </html>
  );
}
