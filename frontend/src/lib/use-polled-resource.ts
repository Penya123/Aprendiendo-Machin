"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError } from "./api-error";

interface PolledResource<T> {
  data: T | null;
  error: Error | null;
  /** Vuelve a pedir el recurso de inmediato (p. ej. tras enviar el quiz). */
  refresh: () => void;
  /** Reemplaza los datos locales sin esperar a la siguiente petición. */
  setData: (updater: (current: T | null) => T | null) => void;
}

/** Espera máxima entre reintentos tras fallos seguidos. */
const MAX_BACKOFF_MS = 15_000;

/**
 * Un fallo pasajero (sin conexión, 408, 429 o 5xx) se reintenta. Un 4xx como 404 o 401
 * no va a cambiar por insistir, así que detiene el sondeo y deja el error en pantalla.
 */
const isTransient = (err: unknown) =>
  !(err instanceof ApiError) || err.status === 0 || err.status === 408 || err.status === 429 || err.status >= 500;

/**
 * Pide un recurso y lo vuelve a pedir cada `intervalMs` mientras `shouldPoll(data)` sea true.
 * Sirve para ver el índice y las lecciones conforme el workflow las guarda.
 *
 * Si una petición falla por algo pasajero, sigue intentando con espera creciente
 * (4 s, 8 s y luego cada 15 s) y conserva los últimos datos en pantalla: un 502 suelto
 * durante la generación no congela el curso. Al volver a responder, limpia el error.
 */
export function usePolledResource<T>(
  fetcher: () => Promise<T>,
  shouldPoll: (data: T) => boolean,
  intervalMs = 2000,
): PolledResource<T> {
  const [data, setDataState] = useState<T | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [tick, setTick] = useState(0);
  const fetcherRef = useRef(fetcher);
  const shouldPollRef = useRef(shouldPoll);

  useEffect(() => {
    fetcherRef.current = fetcher;
    shouldPollRef.current = shouldPoll;
  });

  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    let failures = 0;
    // Último dato recibido en esta serie: decide si hay que seguir sondeando tras un fallo.
    let last: { value: T } | null = null;

    const run = async () => {
      try {
        const next = await fetcherRef.current();
        if (cancelled) return;
        failures = 0;
        last = { value: next };
        setDataState(next);
        setError(null);
        if (shouldPollRef.current(next)) timer = setTimeout(run, intervalMs);
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err : new Error(String(err)));
        // Solo se reintenta si aún no hay datos o si el recurso seguía en curso.
        const stillWanted = last === null || shouldPollRef.current(last.value);
        if (isTransient(err) && stillWanted) {
          failures += 1;
          timer = setTimeout(run, Math.min(intervalMs * 2 ** failures, MAX_BACKOFF_MS));
        }
      }
    };

    run();
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [intervalMs, tick]);

  const refresh = useCallback(() => setTick((t) => t + 1), []);
  const setData = useCallback((updater: (current: T | null) => T | null) => setDataState(updater), []);

  return { data, error, refresh, setData };
}
