/**
 * Plugin de remark: convierte marcas como "[S1]" del texto en enlaces a la fuente (#fuente-S1).
 * Solo enlaza referencias que existen en la unidad; el resto se deja como texto.
 */

interface MdNode {
  type: string;
  value?: string;
  url?: string;
  children?: MdNode[];
  data?: { hProperties?: Record<string, unknown> };
}

const REF_PATTERN = /\[(S\d{1,3})\]/g;

export const sourceAnchorId = (ref: string) => `fuente-${ref}`;

export function remarkSourceRefs(options: { refs: string[] }) {
  const known = new Set(options.refs);

  const splitText = (value: string): MdNode[] => {
    const out: MdNode[] = [];
    let last = 0;
    for (const match of value.matchAll(REF_PATTERN)) {
      const ref = match[1];
      if (!known.has(ref)) continue;
      const index = match.index ?? 0;
      if (index > last) out.push({ type: "text", value: value.slice(last, index) });
      out.push({
        type: "link",
        url: `#${sourceAnchorId(ref)}`,
        data: { hProperties: { className: "cite-ref", "aria-label": `Fuente ${ref}` } },
        children: [{ type: "text", value: ref }],
      });
      last = index + match[0].length;
    }
    if (last === 0) return [{ type: "text", value }];
    if (last < value.length) out.push({ type: "text", value: value.slice(last) });
    return out;
  };

  const walk = (node: MdNode) => {
    if (!node.children || node.type === "link" || node.type === "code" || node.type === "inlineCode") return;
    node.children = node.children.flatMap((child) =>
      child.type === "text" && child.value ? splitText(child.value) : (walk(child), [child]),
    );
  };

  return (tree: MdNode) => walk(tree);
}
