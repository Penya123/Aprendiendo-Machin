import type { Citation, Source } from "@/lib/contracts";
import { sourceAnchorId } from "@/lib/remark-source-refs";

/** Afirmaciones de la lección y el fragmento de la fuente que las respalda. */
export function CitationList({ citations, sources }: { citations: Citation[]; sources: Source[] }) {
  const byId = new Map(sources.map((s) => [s.id, s]));
  const items = citations.filter((c) => byId.has(c.sourceId));
  if (items.length === 0) return null;

  return (
    <ul className="ficha divide-y divide-renglon">
      {items.map((citation) => {
        const source = byId.get(citation.sourceId)!;
        return (
          <li key={citation.id} className="p-5">
            <p className="font-serif text-[1.1rem] leading-snug text-ink">{citation.claim}</p>
            {citation.excerpt && (
              <blockquote className="mt-3 rounded-[3px] bg-surface-muted px-3.5 py-2.5 font-serif text-ink-muted">
                «{citation.excerpt}»
              </blockquote>
            )}
            <p className="meta mt-3">
              Fuente:{" "}
              <a href={`#${sourceAnchorId(source.ref)}`} className="link">
                <span className="dato font-bold">{source.ref}</span> {source.title}
              </a>
            </p>
          </li>
        );
      })}
    </ul>
  );
}
