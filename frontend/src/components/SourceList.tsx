import type { Source } from "@/lib/contracts";
import { sourceAnchorId } from "@/lib/remark-source-refs";
import { ExternalIcon } from "./Icons";

const hostname = (url: string) => {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
};

export function SourceList({ sources }: { sources: Source[] }) {
  if (sources.length === 0) {
    return <p className="meta">Esta lección aún no tiene fuentes registradas.</p>;
  }
  return (
    <ol className="space-y-2.5">
      {sources.map((source) => (
        <li
          key={source.id}
          id={sourceAnchorId(source.ref)}
          tabIndex={-1}
          className="scroll-mt-6 rounded-lg border border-line bg-surface p-3.5 transition-colors target:border-marker target:bg-marker-soft/40"
        >
          <div className="flex items-start gap-2.5">
            {/* Mismo marcatextos que las marcas [S1] del texto */}
            <span className="mt-0.5 shrink-0 rounded-[3px] bg-marker-soft px-1.5 text-[0.8rem] font-bold text-marker-ink">
              {source.ref}
            </span>
            <div className="min-w-0">
              <a
                href={source.url}
                target="_blank"
                rel="noopener noreferrer"
                className="leading-snug font-bold text-ink hover:text-brand hover:underline"
              >
                {source.title}
                <ExternalIcon className="ms-1 inline align-[-0.1em] text-ink-muted" />
                <span className="visually-hidden"> (se abre en otra pestaña)</span>
              </a>
              <p className="meta mt-0.5 truncate">{hostname(source.url)}</p>
            </div>
          </div>
          {source.excerpts.length > 0 && (
            <details className="mt-2 text-[0.95rem]">
              <summary className="meta cursor-pointer select-none hover:text-brand">
                {source.excerpts.length === 1 ? "Ver el fragmento usado" : `Ver los ${source.excerpts.length} fragmentos usados`}
              </summary>
              <ul className="mt-2 space-y-2">
                {source.excerpts.map((excerpt, i) => (
                  <li key={i} className="border-s-2 border-line-strong ps-3 font-serif text-ink-muted">
                    «{excerpt}»
                  </li>
                ))}
              </ul>
            </details>
          )}
        </li>
      ))}
    </ol>
  );
}
