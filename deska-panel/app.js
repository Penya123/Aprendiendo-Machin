import { MAX_FILE_BYTES, readAction, validCourse } from "./course.js";
import { element, renderLesson } from "./lesson.js";

const { deska } = window;
const key = "course-v1";
const file = document.getElementById("file");
const demo = document.getElementById("demo");
const error = document.getElementById("error");
const notice = document.getElementById("notice");
const article = document.getElementById("lesson");
const index = document.getElementById("lessons");

function show(state) {
  if (deska.place === "connector") return;
  const { course, position } = state;
  document.getElementById("empty").hidden = true;
  document.getElementById("reader").hidden = false;
  document.getElementById("file-label").textContent = course.demo ? "Importar curso" : "Cambiar curso";
  document.getElementById("title").textContent = course.title;
  const count = course.lessons.length;
  document.getElementById("meta").textContent = [
    count === 1 ? "1 lección" : count + " lecciones",
    course.demo ? "Modo demo · Fuentes de ejemplo" : "Curso importado",
    "Copia local",
  ].join(" · ");

  index.replaceChildren();
  for (const lesson of course.lessons) {
    const item = element("li");
    const button = element("button");
    const label = course.callNumber + "." + lesson.position;
    button.append(element("span", label, "number"), element("span", lesson.title));
    if (lesson.position === position) {
      button.setAttribute("aria-current", "page");
      renderLesson(article, course, lesson);
    }
    button.onclick = () => select(lesson.position);
    item.append(button);
    index.append(item);
  }
}

async function load() {
  const state = await deska.storage.get(key);
  if (state === null) return null;
  if (!validCourse(state.course) || !state.course.lessons.some((item) => item.position === state.position)) {
    throw new Error("Archivo guardado incompatible");
  }
  return state;
}

async function save(course, position) {
  // Una sola escritura mantiene juntos el curso y la selección, incluso con el panel cerrado.
  const state = { course, position };
  await deska.storage.set(key, state);
  show(state);
  error.textContent = "";
  notice.textContent = "";
}

async function select(position, agent = false) {
  try {
    const state = await load();
    if (!state?.course.lessons.some((item) => item.position === position)) {
      error.textContent = "La lección no está en este curso.";
      return { ok: false, error: "not_found" };
    }
    await save(state.course, position);
    if (deska.place !== "connector") {
      if (agent) notice.textContent = "Lección " + position + " abierta mediante MCP.";
      else article.focus({ preventScroll: true });
      article.scrollIntoView({ block: "start" });
    }
    return { ok: true };
  } catch {
    error.textContent = "No se pudo abrir la lección. Revisa el almacenamiento de Deska.";
    return { ok: false, error: "failed" };
  }
}

async function restore() {
  try {
    const state = await load();
    if (state) show(state);
  } catch {
    error.textContent = "No se pudo leer el curso guardado. Vuelve a importar el JSON.";
  }
}

async function importCourse(selected) {
  error.textContent = "";
  notice.textContent = "";
  file.disabled = demo.disabled = true;
  try {
    if (selected && selected.size > MAX_FILE_BYTES) {
      error.textContent = "El archivo supera los 2 MiB. Elige un curso más pequeño.";
      return;
    }
    const course = selected ? JSON.parse(await selected.text()) : (await import("./demo.js")).default;
    if (!validCourse(course)) {
      error.textContent = "Formato de curso no válido. Usa el JSON de «Exportar a Deska».";
      return;
    }
    await save(course, course.lessons[0].position);
    notice.textContent = "Curso guardado en este equipo.";
  } catch (cause) {
    error.textContent = cause instanceof SyntaxError
      ? "El archivo no es JSON válido. Vuelve a exportar el curso."
      : "No se pudo importar el curso. Comprueba el archivo y el espacio disponible.";
  } finally {
    file.disabled = demo.disabled = false;
  }
}

demo.addEventListener("click", () => importCourse(null));
file.addEventListener("change", () => {
  const [selected] = file.files;
  file.value = "";
  if (selected) importCourse(selected);
});

function theme({ mode }) {
  document.documentElement.dataset.colorScheme = mode === "dark" ? "dark" : "light";
}

if (deska) {
  // Deska puede arrancar esta página oculta para atender una llamada antes del primer render.
  deska.on("agent.action", async ({ callId, action, input }) => {
    let result;
    if (action === "abrir_leccion") {
      result = await select(input.numero, true);
    } else {
      try {
        result = readAction((await load())?.course, action, input?.numero);
      } catch {
        result = { error: "No se pudo leer el curso guardado." };
      }
    }
    try {
      await deska.agent.respond(callId, result);
    } catch {
      error.textContent = "Deska no recibió la respuesta. Vuelve a probar la acción.";
    }
  });
  deska.on("storage", (event) => {
    if (event.key === key) restore();
  });
  deska.on("theme", theme);
  deska.on("agent.connected", ({ tasks }) => {
    document.getElementById("mcp-off").hidden = tasks !== 0;
  });
  try {
    const init = await deska.ready();
    theme(init.theme);
    await restore();
    file.disabled = demo.disabled = false;
  } catch {
    error.textContent = "No se pudo iniciar el lector. Vuelve a cargar el panel en Deska.";
  }
} else {
  error.textContent = "Abre esta carpeta desde Build a panel en Deska para importar cursos.";
}
