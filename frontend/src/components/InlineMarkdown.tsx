import ReactMarkdown from "react-markdown";

/** Markdown en línea (código, énfasis) para enunciados y opciones; sin bloques ni HTML crudo. */
export function InlineMarkdown({ children }: { children: string }) {
  return (
    <ReactMarkdown
      allowedElements={["p", "code", "em", "strong"]}
      unwrapDisallowed
      skipHtml
      components={{
        p: ({ children }) => <>{children}</>,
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
