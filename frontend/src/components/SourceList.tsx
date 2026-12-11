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
    return <p className="text-sm text-ink-muted">Esta lección aún no tiene fuentes registradas.</p>;
  }
  return (
    <ol className="space-y-3">
      {sources.map((source) => (
        <li
          key={source.id}
          id={sourceAnchorId(source.ref)}
          tabIndex={-1}
          className="hoja scroll-mt-6 p-3.5 transition-colors target:border-brand target:bg-brand-soft"
        >
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 shrink-0 border border-brand/40 bg-brand-soft px-1.5 py-0.5 font-mono text-[0.7rem] font-medium text-brand">
              {source.ref}
            </span>
            <div className="min-w-0">
              <a
                href={source.url}
                target="_blank"
                rel="noopener noreferrer"
                className="font-serif text-[1.05rem] leading-snug text-ink underline decoration-line-strong underline-offset-3 hover:text-brand hover:decoration-brand"
              >
                {source.title}
                <ExternalIcon className="ms-1 inline align-[-0.1em] text-ink-muted" />
                <span className="visually-hidden"> (se abre en otra pestaña)</span>
              </a>
              <p className="mt-1 truncate font-mono text-[0.7rem] text-ink-muted">{hostname(source.url)}</p>
            </div>
          </div>
          {source.excerpts.length > 0 && (
            <details className="group mt-2 text-sm">
              <summary className="rotulo cursor-pointer select-none hover:text-brand">
                Fragmentos usados ({source.excerpts.length})
              </summary>
              <ul className="mt-2 space-y-2">
                {source.excerpts.map((excerpt, i) => (
                  <li key={i} className="border-s-2 border-brand/60 ps-3 font-serif text-ink-muted italic">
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
