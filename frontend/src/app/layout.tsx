import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono, Source_Serif_4 } from "next/font/google";
import { SiteHeader } from "@/components/SiteHeader";
import { colorSchemeInitScript } from "@/lib/color-scheme";
import { SITE_NAME, SITE_TAGLINE } from "@/lib/config";
import "./globals.css";

// next/font aloja las fuentes y genera fallbacks con métricas ajustadas (sin saltos de diseño).
const inter = Inter({ variable: "--font-inter", subsets: ["latin"], display: "swap" });
const sourceSerif = Source_Serif_4({ variable: "--font-source-serif", subsets: ["latin"], display: "swap" });
const jetbrains = JetBrains_Mono({ variable: "--font-jetbrains", subsets: ["latin"], display: "swap" });

export const metadata: Metadata = {
  title: { default: `${SITE_NAME} · ${SITE_TAGLINE}`, template: `%s · ${SITE_NAME}` },
  description:
    "Escribe qué quieres aprender y recibe un minicurso con lecciones, ejemplos, ejercicios, quiz y fuentes verificables. Si fallas, el agente prepara una práctica de refuerzo.",
};

export const viewport: Viewport = {
  // <meta name="color-scheme" content="light dark">: evita el destello claro en modo oscuro.
  colorScheme: "light dark",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fbfaf7" },
    { media: "(prefers-color-scheme: dark)", color: "#14161c" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // suppressHydrationWarning: el script de <head> puede añadir data-color-scheme antes de hidratar.
    <html
      lang="es"
      className={`${inter.variable} ${sourceSerif.variable} ${jetbrains.variable}`}
      suppressHydrationWarning
    >
      <head>
        {/* Aplica el modo claro/oscuro guardado antes del primer pintado (sin destello). */}
        <script dangerouslySetInnerHTML={{ __html: colorSchemeInitScript }} />
      </head>
      <body className="flex min-h-dvh flex-col font-sans antialiased">
        <a
          href="#contenido"
          className="visually-hidden z-50 rounded-md bg-brand px-4 py-2 text-brand-ink focus:fixed focus:top-3 focus:left-3"
        >
          Saltar al contenido
        </a>
        <SiteHeader />
        <main id="contenido" tabIndex={-1} className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-12">
          {children}
        </main>
        <footer className="border-t border-line">
          <div className="mx-auto max-w-6xl px-4 py-6 text-sm text-ink-muted sm:px-6">
            Las lecciones las generan agentes de IA a partir de fuentes públicas. Consulta las fuentes enlazadas antes
            de dar por buena una afirmación importante.
          </div>
        </footer>
        {/* Live region único para anunciar errores de formulario (ver use-user-invalid-sync). */}
        <div id="form-announcer" aria-live="polite" className="visually-hidden" />
      </body>
    </html>
  );
}
