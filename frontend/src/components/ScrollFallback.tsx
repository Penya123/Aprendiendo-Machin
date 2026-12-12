"use client";

import { useEffect } from "react";
import { startScrollFallback } from "@/lib/scroll-fallback";

/** Mueve los efectos de scroll en los navegadores que no los traen. En los demás no hace nada. */
export function ScrollFallback() {
  useEffect(() => startScrollFallback(), []);
  return null;
}
