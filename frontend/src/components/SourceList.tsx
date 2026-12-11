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
          className="ficha entra scroll-mt-24 overflow-hidden transition-[border-color,box-shadow] target:border-sello target:shadow-[0_0_0_2px_var(--sello),var(--ficha-sombra)]"
        >
          {/* Ficha bibliográfica: la ref a máquina sobre la raya roja, como las marcas [S1] del texto */}
          <div className="ficha-cabecera flex items-baseline justify-between gap-3 px-3.5 pt-2 pb-1.5">
            <span className="dato font-bold text-sello">{source.ref}</span>
            <span className="dato min-w-0 truncate text-xs text-ink-muted">{hostname(source.url)}</span>
          </div>
          <div className="px-3.5 pt-2.5 pb-3">
            <div className="min-w-0">
              <a
                href={source.url}
                target="_blank"
                rel="noopener noreferrer"
                className="leading-snug font-bold text-ink underline decoration-transparent underline-offset-[0.2em] transition-[color,text-decoration-color] hover:text-sello hover:decoration-current"
              >
                {source.title}
                <ExternalIcon className="ms-1 inline align-[-0.1em] text-ink-muted" />
                <span className="visually-hidden"> (se abre en otra pestaña)</span>
              </a>
            </div>
          {source.excerpts.length > 0 && (
            <details className="mt-2 text-[0.95rem]">
              <summary className="meta flex min-h-8 cursor-pointer items-center select-none hover:text-sello">
                {source.excerpts.length === 1 ? "Ver el fragmento usado" : `Ver los ${source.excerpts.length} fragmentos usados`}
              </summary>
              <ul className="mt-2 space-y-2">
                {source.excerpts.map((excerpt, i) => (
                  <li key={i} className="rounded-[3px] bg-surface-muted px-3 py-2 font-serif text-ink-muted">
                    «{excerpt}»
                  </li>
                ))}
              </ul>
            </details>
          )}
          </div>
        </li>
      ))}
    </ol>
  );
}
