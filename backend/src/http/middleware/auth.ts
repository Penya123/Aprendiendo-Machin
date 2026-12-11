import { isAuthRetryableFetchError, type SupabaseClient } from "@supabase/supabase-js";
import { createMiddleware } from "hono/factory";
import { HttpError } from "../errors";

export type AuthEnv = { Variables: { userId: string } };

/** Devuelve el id del usuario, o null si el token no es válido. */
export type VerifyToken = (token: string) => Promise<string | null>;

export function createTokenVerifier(db: SupabaseClient): VerifyToken {
  return async (token) => {
    // Valida la firma en local cuando el proyecto usa claves asimétricas; si no, consulta a Supabase.
    const { data, error } = await db.auth.getClaims(token);
    if (error && isAuthRetryableFetchError(error)) throw error; // Supabase no responde: no es un 401
    const claims = data?.claims;
    return !error && claims?.role === "authenticated" && claims.sub ? claims.sub : null;
  };
}

export const requireUser = (verifyToken: VerifyToken) =>
  createMiddleware<AuthEnv>(async (c, next) => {
    const token = /^Bearer\s+(\S+)$/i.exec(c.req.header("Authorization") ?? "")?.[1];
    const userId = token ? await verifyToken(token) : null;
    if (!userId) throw new HttpError("unauthorized", "Tu sesión no es válida. Recarga la página.");
    c.set("userId", userId);
    await next();
  });
