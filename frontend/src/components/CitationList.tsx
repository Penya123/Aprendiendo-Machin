import type { Citation, Source } from "@/lib/contracts";
import { sourceAnchorId } from "@/lib/remark-source-refs";

/** Afirmaciones de la lección y el fragmento de la fuente que las respalda. */
export function CitationList({ citations, sources }: { citations: Citation[]; sources: Source[] }) {
  const byId = new Map(sources.map((s) => [s.id, s]));
  const items = citations.filter((c) => byId.has(c.sourceId));
  if (items.length === 0) return null;

  return (
    <ul className="space-y-4">
      {items.map((citation) => {
        const source = byId.get(citation.sourceId)!;
        return (
          <li key={citation.id} className="hoja p-4 sm:p-5">
            <p className="font-serif text-[1.1rem] leading-snug text-ink">{citation.claim}</p>
            {citation.excerpt && (
              <blockquote className="mt-3 border-s-2 border-brand/60 ps-3 font-serif text-ink-muted italic">
                «{citation.excerpt}»
              </blockquote>
            )}
            <p className="mt-3 text-sm">
              <span className="rotulo me-2">Respaldo</span>
              <a
                href={`#${sourceAnchorId(source.ref)}`}
                className="font-bold text-brand underline underline-offset-2"
              >
                {source.ref} · {source.title}
              </a>
            </p>
          </li>
        );
      })}
    </ul>
  );
}
