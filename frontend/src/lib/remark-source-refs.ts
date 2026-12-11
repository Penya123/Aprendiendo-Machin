/**
 * Plugin de remark para las marcas de cita "[S1]" del texto generado:
 * - si la referencia existe en la unidad, se convierte en un enlace a la fuente (#fuente-S1);
 * - si no existe (o no se pasaron refs), se oculta junto con el espacio que la precede,
 *   para que el alumno nunca vea una marca rota.
 * No toca el código (inline ni en bloque) ni el texto que ya está dentro de un enlace.
 */

interface MdNode {
  type: string;
  value?: string;
  url?: string;
  children?: MdNode[];
  data?: { hProperties?: Record<string, unknown> };
}

const REF_PATTERN = /(\s*)\[(S\d{1,3})\]/g;

export const sourceAnchorId = (ref: string) => `fuente-${ref}`;

export function remarkSourceRefs(options: { refs?: readonly string[] } = {}) {
  const known = new Set(options.refs ?? []);

  const splitText = (value: string): MdNode[] => {
    const out: MdNode[] = [];
    let last = 0;
    let changed = false;
    for (const match of value.matchAll(REF_PATTERN)) {
      const [whole, space, ref] = match;
      const index = match.index ?? 0;
      changed = true;
      if (known.has(ref)) {
        const before = value.slice(last, index) + space;
        if (before) out.push({ type: "text", value: before });
        out.push({
          type: "link",
          url: `#${sourceAnchorId(ref)}`,
          data: { hProperties: { className: "cite-ref", "aria-label": `Fuente ${ref}` } },
          children: [{ type: "text", value: ref }],
        });
      } else if (index > last) {
        out.push({ type: "text", value: value.slice(last, index) });
      }
      last = index + whole.length;
    }
    if (!changed) return [{ type: "text", value }];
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
