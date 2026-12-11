import ReactMarkdown from "react-markdown";
import { remarkSourceRefs } from "@/lib/remark-source-refs";

/**
 * Markdown en línea (código, énfasis) para enunciados, opciones y explicaciones; sin bloques
 * ni HTML crudo. Las marcas [S1] se enlazan a la fuente si está en `sourceRefs` o se ocultan.
 * Solo se permiten los enlaces de cita: cualquier otro enlace se queda como texto.
 */
export function InlineMarkdown({
  children,
  sourceRefs = [],
}: {
  children: string;
  sourceRefs?: readonly string[];
}) {
  return (
    <ReactMarkdown
      remarkPlugins={[[remarkSourceRefs, { refs: sourceRefs }]]}
      allowedElements={["p", "code", "em", "strong", "a"]}
      unwrapDisallowed
      skipHtml
      components={{
        p: ({ children }) => <>{children}</>,
        a: ({ href, className, children, ...rest }) =>
          className === "cite-ref" ? (
            <a href={href} className={className} aria-label={rest["aria-label"] as string | undefined}>
              {children}
            </a>
          ) : (
            <>{children}</>
          ),
        code: ({ children }) => (
          <code className="rounded border border-line bg-surface-muted px-1 py-px font-mono text-[0.9em]">
            {children}
          </code>
        ),
      }}
    >
      {children}
    </ReactMarkdown>
  );
}
