"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL;
const SUPABASE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

let client: SupabaseClient | null = null;
let pendingToken: Promise<string> | null = null;

/** Cliente del navegador. Solo usa la clave publicable: nunca secretos aquí. */
export function getSupabase(): SupabaseClient {
  if (!SUPABASE_URL || !SUPABASE_KEY) {
    throw new Error("Faltan NEXT_PUBLIC_SUPABASE_URL o NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY en frontend/.env.local");
  }
  client ??= createBrowserClient(SUPABASE_URL, SUPABASE_KEY);
  return client;
}

/**
 * Devuelve el token de acceso de la sesión anónima, creándola la primera vez.
 * Las llamadas simultáneas comparten la misma promesa para no crear dos usuarios.
 */
export function getAccessToken(): Promise<string> {
  pendingToken ??= (async () => {
    const supabase = getSupabase();
    const { data } = await supabase.auth.getSession();
    if (data.session) return data.session.access_token;

    const { data: signIn, error } = await supabase.auth.signInAnonymously();
    if (error || !signIn.session) {
      throw new Error(error?.message ?? "No se pudo iniciar la sesión anónima (¿Anonymous sign-ins activado?)");
    }
    return signIn.session.access_token;
  })().finally(() => {
    pendingToken = null;
  });
  return pendingToken;
}
