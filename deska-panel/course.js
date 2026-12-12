// Formato v1 de @deskathon/contracts. Módulo sin SDK ni dependencias de red.
export const MAX_FILE_BYTES = 2 * 1024 * 1024;

const text = (value, max = 4000) =>
  typeof value === "string" && value.length <= max && value.trim().length > 0;
const list = (values, max, valid) =>
  Array.isArray(values) && values.length <= max && values.every(valid);
const fields = (value, names) =>
  value !== null && typeof value === "object" && Object.keys(value).length === names.length &&
  names.every((name) => Object.hasOwn(value, name));

function validSource(source) {
  if (!fields(source, ["ref", "title", "url"]) || !text(source.ref, 4) ||
      !/^S[1-9]\d{0,2}$/.test(source.ref) || !text(source.title) || !text(source.url)) return false;
  try {
    const url = new URL(source.url);
    return ["http:", "https:"].includes(url.protocol) && !url.username && !url.password;
  } catch {
    return false;
  }
}

function validLesson(lesson) {
  if (!fields(lesson, ["position", "title", "objective", "lessonMarkdown", "exampleMarkdown",
    "exercise", "sources", "citations"])) return false;
  const { position, exercise, sources, citations } = lesson;
  if (!Number.isInteger(position) || position < 1 || position > 20 ||
      !text(lesson.title, 512) || !text(lesson.objective) ||
      !text(lesson.lessonMarkdown, 65536) || !text(lesson.exampleMarkdown, 65536) ||
      !fields(exercise, ["prompt", "hints", "solution"]) ||
      !text(exercise.prompt) || !text(exercise.solution) ||
      !list(exercise.hints, 20, (hint) => text(hint)) ||
      !list(sources, 20, validSource) || !sources.length) return false;

  const refs = new Set(sources.map((source) => source.ref));
  return refs.size === sources.length && list(citations, 100, (citation) =>
    fields(citation, ["ref", "claim", "excerpt"]) && refs.has(citation.ref) &&
    text(citation.claim) && (citation.excerpt === null || text(citation.excerpt)));
}

export function validCourse(course) {
  return fields(course, ["format", "version", "demo", "title", "callNumber", "lessons"]) &&
    course.format === "aprendiendo-machin" && course.version === 1 &&
    typeof course.demo === "boolean" && text(course.title, 512) && text(course.callNumber, 12) &&
    list(course.lessons, 20, validLesson) && course.lessons.length > 0 &&
    course.lessons.every((lesson, i) => !i || lesson.position > course.lessons[i - 1].position);
}

// El SDK limita cada campo de texto a 4000 caracteres. No partir pares sustitutos.
function blocks(markdown) {
  const parts = [];
  for (let start = 0; start < markdown.length;) {
    let end = start + 4000;
    if (/[\uD800-\uDBFF]/.test(markdown.charAt(end - 1))) end--;
    parts.push(markdown.slice(start, end));
    start = end;
  }
  return parts;
}

export function readAction(course, action, numero) {
  if (!course) return { error: "Importa un curso en Aprendiendo Machin." };
  if (action === "listar_lecciones") {
    return {
      titulo: course.title,
      demo: course.demo,
      lecciones: course.lessons.map(({ position, title }) => ({ numero: position, titulo: title })),
    };
  }
  if (action !== "leer_leccion") return { error: "Acción desconocida." };
  const lesson = course.lessons.find((item) => item.position === numero);
  if (!lesson) return { error: "Esa lección no está en el curso importado." };
  const { exercise, sources, citations } = lesson;
  const result = {
    numero,
    titulo: lesson.title,
    demo: course.demo,
    objetivo: lesson.objective,
    contenido: blocks(lesson.lessonMarkdown),
    ejemplo: blocks(lesson.exampleMarkdown),
    ejercicio: { enunciado: exercise.prompt, pistas: exercise.hints, solucion: exercise.solution },
    fuentes: sources.map(({ ref, title, url }) => ({ ref, titulo: title, url })),
    citas: citations.map(({ ref, claim, excerpt }) =>
      ({ ref, afirmacion: claim, ...(excerpt && { fragmento: excerpt }) })),
  };
  // Deska vuelve a contar el JSON después de escapar el contenido para el agente.
  const escaped = JSON.stringify(result).replace(/[<>&]/g, (c) => "\\u00" + c.charCodeAt(0).toString(16));
  return escaped.length <= 65536 ? result : { error: "La lección supera el límite de lectura de MCP. Ábrela en el panel." };
}
