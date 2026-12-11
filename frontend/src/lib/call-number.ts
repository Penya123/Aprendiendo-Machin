/**
 * Número de clasificación del curso, como en una ficha de biblioteca: las iniciales del tema
 * («Punteros en C» → «PC») y, si se pide, el número de la lección («PC.2»).
 */
const STOP = new Set(["de", "del", "la", "las", "el", "los", "en", "y", "a", "con", "para", "por", "un", "una"]);

export function callNumber(topic: string, position?: number): string {
  const words = topic
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .split(/[^\p{L}\p{N}]+/u)
    .filter((w) => w && !STOP.has(w.toLowerCase()));
  const initials = (words.length ? words : [topic]).map((w) => w[0]).join("").slice(0, 3).toUpperCase() || "AP";
  return position === undefined ? initials : `${initials}.${position}`;
}
