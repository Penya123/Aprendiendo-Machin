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
          className="scroll-mt-6 rounded-lg border border-line bg-surface p-3 transition-colors target:border-brand target:bg-brand-soft"
        >
          <div className="flex items-start gap-2.5">
            <span className="mt-0.5 shrink-0 rounded-md bg-brand-soft px-1.5 py-0.5 text-xs font-semibold text-brand">
              {source.ref}
            </span>
            <div className="min-w-0">
              <a
                href={source.url}
                target="_blank"
                rel="noopener noreferrer"
                className="font-medium text-ink underline decoration-line-strong underline-offset-2 hover:text-brand hover:decoration-brand"
              >
                {source.title}
                <ExternalIcon className="ms-1 inline align-[-0.1em] text-ink-muted" />
                <span className="visually-hidden"> (se abre en otra pestaña)</span>
              </a>
              <p className="mt-0.5 truncate text-xs text-ink-muted">{hostname(source.url)}</p>
            </div>
          </div>
          {source.excerpts.length > 0 && (
            <details className="group mt-2 text-sm">
              <summary className="cursor-pointer text-ink-muted select-none hover:text-brand">
                Fragmentos usados ({source.excerpts.length})
              </summary>
              <ul className="mt-2 space-y-2">
                {source.excerpts.map((excerpt, i) => (
                  <li key={i} className="border-s-2 border-accent ps-3 font-serif text-ink-muted italic">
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
