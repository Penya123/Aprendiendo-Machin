"use client";

import { useCallback, useEffect, useRef, useState } from "react";

interface PolledResource<T> {
  data: T | null;
  error: Error | null;
  /** Vuelve a pedir el recurso de inmediato (p. ej. tras enviar el quiz). */
  refresh: () => void;
  /** Reemplaza los datos locales sin esperar a la siguiente petición. */
  setData: (updater: (current: T | null) => T | null) => void;
}

/**
 * Pide un recurso y lo vuelve a pedir cada `intervalMs` mientras `shouldPoll(data)` sea true.
 * Sirve para ver el índice y las lecciones conforme el workflow las guarda.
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

    const run = async () => {
      try {
        const next = await fetcherRef.current();
        if (cancelled) return;
        setDataState(next);
        setError(null);
        if (shouldPollRef.current(next)) timer = setTimeout(run, intervalMs);
      } catch (err) {
        if (cancelled) return;
        setError(err instanceof Error ? err : new Error(String(err)));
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
