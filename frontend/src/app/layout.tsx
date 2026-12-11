import type { Metadata, Viewport } from "next";
import { Geist_Mono, Host_Grotesk, Jacquard_24, Newsreader } from "next/font/google";
import { SiteHeader } from "@/components/SiteHeader";
import { colorSchemeInitScript } from "@/lib/color-scheme";
import { SITE_NAME, SITE_TAGLINE } from "@/lib/config";
import "./globals.css";

// next/font aloja las fuentes y genera fallbacks con métricas ajustadas (sin saltos de diseño).
// Serif de lectura (con tamaño óptico), grotesca para la interfaz, mono para rótulos y código,
// y una gótica solo para capitulares y números romanos.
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
  title: { default: `${SITE_NAME} · ${SITE_TAGLINE}`, template: `%s · ${SITE_NAME}` },
  description:
    "Escribe qué quieres aprender y recibe un minicurso con lecciones, ejemplos, ejercicios, quiz y fuentes verificables. Si fallas, el agente prepara una práctica de refuerzo.",
};

export const viewport: Viewport = {
  // Tema claro por defecto; el modo oscuro lo activa el interruptor (ver lib/color-scheme.ts).
  colorScheme: "light",
  themeColor: "#e9e6db",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // suppressHydrationWarning: el script de <head> puede añadir data-color-scheme antes de hidratar.
    <html
      lang="es"
      className={`${newsreader.variable} ${hostGrotesk.variable} ${geistMono.variable} ${jacquard.variable}`}
      suppressHydrationWarning
    >
      <head>
        {/* Aplica el modo oscuro guardado antes del primer pintado (sin destello). */}
        <script dangerouslySetInnerHTML={{ __html: colorSchemeInitScript }} />
      </head>
      <body className="flex min-h-dvh flex-col font-sans antialiased">
        <a
          href="#contenido"
          className="visually-hidden z-50 bg-tinta px-4 py-2 font-bold text-tinta-ink focus:fixed focus:top-3 focus:left-3"
        >
          Saltar al contenido
        </a>
        <SiteHeader />
        <main id="contenido" tabIndex={-1} className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6 sm:py-14">
          {children}
        </main>
        <footer className="mt-10">
          <div className="mx-auto max-w-6xl px-4 pb-10 sm:px-6">
            <hr className="regla" />
            <div className="mt-6 flex flex-wrap items-baseline justify-between gap-x-8 gap-y-3">
              <p className="max-w-[60ch] font-serif text-[0.95rem] text-ink-muted">
                Las lecciones las generan agentes de IA a partir de fuentes públicas. Consulta las fuentes enlazadas
                antes de dar por buena una afirmación importante.
              </p>
              <p className="rotulo">
                {SITE_NAME}
                <span className="rombo" aria-hidden="true" />
                Deskathon MMXXVI
              </p>
            </div>
          </div>
        </footer>
        {/* Live region único para anunciar errores de formulario (ver use-user-invalid-sync). */}
        <div id="form-announcer" aria-live="polite" className="visually-hidden" />
      </body>
    </html>
  );
}
