// Subconjunto de Markdown del curso. Solo se crean elementos conocidos con texto.
// Ni el HTML, ni imágenes o enlaces del archivo pueden cargar recursos externos.
export function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function inline(node, text, refs) {
  for (const part of text.split(/(`[^`\n]+`|\*\*[^*\n]+\*\*|\[S\d{1,3}\])/g)) {
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      node.append(element("code", part.slice(1, -1)));
    } else if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      node.append(element("strong", part.slice(2, -2)));
    } else if (/^\[S\d{1,3}\]$/.test(part)) {
      const ref = part.slice(1, -1);
      if (!refs.has(ref)) continue;
      const button = element("button", part);
      button.setAttribute("aria-label", "Fuente " + ref);
      button.onclick = () => document.getElementById(ref).focus();
      node.append(button);
    } else {
      node.append(part);
    }
  }
  return node;
}

function prose(markdown, refs) {
  const body = element("div", "", "prose");
  const lines = markdown.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    if (line.startsWith("```")) {
      const start = ++i;
      while (i < lines.length && !lines[i].trim().startsWith("```")) i++;
      const pre = element("pre", lines.slice(start, i).join("\n"));
      pre.tabIndex = 0;
      pre.setAttribute("aria-label", "Bloque de código");
      body.append(pre);
    } else if (line.startsWith("|") && /^\s*\|\s*:?-{3}/.test(lines[i + 1])) {
      const wrapper = element("div", "", "table");
      wrapper.tabIndex = 0;
      wrapper.setAttribute("role", "region");
      wrapper.setAttribute("aria-label", "Tabla");
      const table = element("table");
      const row = (line, tag) => {
        const tr = table.insertRow();
        for (const cell of line.trim().replace(/^\||\|$/g, "").split("|")) {
          tr.append(inline(element(tag), cell.trim(), refs));
        }
      };
      row(line, "th");
      i++;
      while (lines[i + 1]?.trim().startsWith("|")) row(lines[++i], "td");
      wrapper.append(table);
      body.append(wrapper);
    } else if (/^([-*]|\d+\.)\s/.test(line)) {
      const tag = /^\d/.test(line) ? "ol" : "ul";
      const items = element(tag);
      const marker = tag === "ol" ? /^\d+\.\s+/ : /^[-*]\s+/;
      while (i < lines.length && marker.test(lines[i].trim())) {
        items.append(inline(element("li"), lines[i].trim().replace(marker, ""), refs));
        i++;
      }
      i--;
      body.append(items);
    } else {
      const tag = /^#{1,6}\s/.test(line) ? "h4" : /^>\s/.test(line) ? "blockquote" : "p";
      body.append(inline(element(tag), line.replace(/^(#{1,6}|>)\s+/, ""), refs));
    }
  }
  return body;
}

export function renderLesson(article, course, lesson) {
  const { position, title, objective, lessonMarkdown, exampleMarkdown, exercise, sources, citations } = lesson;
  const refs = new Set(sources.map((source) => source.ref));
  const heading = element("div", "", "heading");
  const back = element("button", "Volver al índice");
  back.onclick = () => document.getElementById("index").focus();
  heading.append(element("span", course.callNumber + "." + position + " · Lección " + position, "number"), back);
  const name = element("h2", title);
  name.id = "lesson-title";
  article.replaceChildren(
    heading, name, element("p", objective, "objective"), prose(lessonMarkdown, refs),
    element("h3", "Ejemplo"), prose(exampleMarkdown, refs),
    element("h3", "Ejercicio"), prose(exercise.prompt, refs),
  );
  for (const [i, hint] of [...exercise.hints, exercise.solution].entries()) {
    const details = element("details");
    details.append(element("summary", i === exercise.hints.length ? "Ver la solución" : "Pista " + (i + 1)), prose(hint, refs));
    article.append(details);
  }
  article.append(element("h3", "Fuentes"));
  for (const { ref, title, url } of sources) {
    const source = element("section", "", "source");
    source.id = ref;
    source.tabIndex = -1;
    source.append(element("span", "[" + ref + "] ", "ref"), element("strong", title), element("p", url, "url"));
    for (const { claim, excerpt } of citations.filter((cite) => cite.ref === ref)) {
      source.append(element("p", claim));
      if (excerpt) source.append(element("blockquote", excerpt));
    }
    article.append(source);
  }
}
