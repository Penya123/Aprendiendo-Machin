/** Configuración pública del frontend (sin secretos). */

export const SITE_NAME = "Aprendiendo Machin";
export const SITE_TAGLINE = "Cursos con fuentes verificadas, hechos a tu medida";

export const API_URL = process.env.NEXT_PUBLIC_API_URL?.replace(/\/+$/, "") || undefined;

/** Sin NEXT_PUBLIC_API_URL el frontend funciona con datos de ejemplo locales. */
export const isDemoMode = !API_URL;
