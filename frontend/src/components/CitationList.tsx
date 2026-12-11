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
          <li key={citation.id} className="rounded-lg border border-line bg-surface p-4">
            <p className="font-medium text-ink">{citation.claim}</p>
            {citation.excerpt && (
              <blockquote className="mt-2 border-s-2 border-accent ps-3 font-serif text-sm text-ink-muted italic">
                «{citation.excerpt}»
              </blockquote>
            )}
            <p className="mt-2 text-sm">
              <span className="text-ink-muted">Respaldo: </span>
              <a
                href={`#${sourceAnchorId(source.ref)}`}
                className="font-medium text-brand underline underline-offset-2"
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
