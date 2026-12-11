import ReactMarkdown, { type Components } from "react-markdown";
import remarkGfm from "remark-gfm";
import { remarkSourceRefs } from "@/lib/remark-source-refs";

/**
 * Markdown generado por los agentes. Sin rehype-raw y con skipHtml: el HTML crudo nunca se
 * renderiza (AGENTS.md). react-markdown además filtra URLs peligrosas (javascript:, etc.).
 */
const components: Components = {
  a: ({ href, children, className, ...rest }) => {
    const external = href ? /^https?:\/\//i.test(href) : false;
    return (
      <a
        href={href}
        className={className}
        aria-label={rest["aria-label"] as string | undefined}
        {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      >
        {children}
        {external && <span className="visually-hidden"> (se abre en otra pestaña)</span>}
      </a>
    );
  },
  // Regiones desplazables accesibles con teclado.
  pre: ({ children }) => (
    <pre tabIndex={0} aria-label="Bloque de código">
      {children}
    </pre>
  ),
  table: ({ children }) => (
    <div className="table-scroll" tabIndex={0} role="region" aria-label="Tabla">
      <table>{children}</table>
    </div>
  ),
};

export function Markdown({
  children,
  sourceRefs = [],
  className = "",
}: {
  children: string;
  /** Refs de fuentes de la unidad (["S1", "S2"]): las marcas [S1] se enlazan; las desconocidas se ocultan. */
  sourceRefs?: readonly string[];
  className?: string;
}) {
  return (
    <div className={`prose-lesson ${className}`}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm, [remarkSourceRefs, { refs: sourceRefs }]]}
        components={components}
        skipHtml
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}
