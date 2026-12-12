import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";

// Requiere el frontend local en modo demo y geckodriver, ambos desde shell.nix.
const base = process.env.OUTLINE_WEB_URL ?? "http://127.0.0.1:3005";
const driver = process.env.OUTLINE_WEBDRIVER_URL ?? "http://127.0.0.1:4447";
const artifacts = "/tmp/deskathon-adaptive-outline";
let session;
let socket;
let nextId = 0;
const responses = new Map();
const browserErrors = [];
function bidi(method, params) {
  const id = ++nextId;
  return new Promise((resolve, reject) => {
    responses.set(id, { resolve, reject });
    socket.send(JSON.stringify({ id, method, params }));
  });
}
async function call(path, body, method = body === undefined ? "GET" : "POST") {
  const response = await fetch(`${driver}${path}`, { method,
    headers: { "Content-Type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body) });
  const { value } = await response.json();
  if (!response.ok || value?.error) throw new Error(`${path}: ${value?.message ?? response.status}`);
  return value;
}
const command = (path, body, method) => call(`/session/${session}${path}`, body, method);
const js = (script, ...args) => command("/execute/sync", { script, args });
const element = async selector => (await command("/element", { using: "css selector", value: selector }))["element-6066-11e4-a52e-4f735466cecf"];
const click = async selector => command(`/element/${await element(selector)}/click`, {});
async function until(script) {
  const deadline = Date.now() + 45000;
  while (Date.now() < deadline) {
    if (await js(script)) return;
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  throw new Error(`No se cumplió: ${script}`);
}
async function screenshot(name) {
  const image = await command("/screenshot");
  await writeFile(`${artifacts}/${name}.png`, Buffer.from(image, "base64"), { mode: 0o600 });
}

await mkdir(artifacts, { recursive: true });
const report = [];
try {
  const created = await call("/session", { capabilities: { alwaysMatch: {
    browserName: "firefox", webSocketUrl: true,
    "moz:firefoxOptions": { args: ["-headless"], binary: process.env.OUTLINE_FIREFOX_BINARY },
  } } });
  session = created.sessionId;
  socket = new WebSocket(created.capabilities.webSocketUrl);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  socket.onmessage = event => {
    const message = JSON.parse(event.data);
    if (message.method === "log.entryAdded" && message.params.level === "error") browserErrors.push(message.params.text);
    const pending = responses.get(message.id);
    if (!pending) return;
    responses.delete(message.id);
    if (message.type === "error") pending.reject(new Error(message.message));
    else pending.resolve(message.result);
  };
  await bidi("session.subscribe", { events: ["log.entryAdded"] });
  const tree = await bidi("browsingContext.getTree", {});
  const context = tree.contexts[0].context;
  for (const width of [1440, 768, 390]) {
    // El tamaño de la ventana de Firefox tiene un mínimo nativo; BiDi fija el viewport CSS real.
    await bidi("browsingContext.setViewport", { context, viewport: { width, height: 1000 } });
    await command("/url", { url: base });
    await until('return !!document.querySelector("select[name=level]")');
    assert.equal(await js('return document.querySelector("select[name=level]").value'), "beginner");
    assert.deepEqual(await js('return Array.from(document.querySelector("select[name=level]").options).map(o => o.text)'),
      ["Principiante", "Intermedio", "Avanzado"]);
    assert.equal(await js("return document.documentElement.scrollWidth > innerWidth + 1"), false);
    assert.equal(await js("return innerWidth"), width);
    await screenshot(`home-${width}`);
  }
  for (const [topic, level, label, count] of [
    ["Operador de dirección en C", "beginner", "Principiante", 1],
    ["Probabilidad y estadística", "intermediate", "Intermedio", 6],
    ["Probabilidad y estadística", "advanced", "Avanzado", 6],
  ]) {
    await command("/url", { url: base });
    await until('return !!document.querySelector("input[name=topic]")');
    await js('window.__outlineErrors=[]; window.addEventListener("error", e => window.__outlineErrors.push(e.message));');
    await command(`/element/${await element('input[name="topic"]')}/value`, { text: topic });
    await js('const s=document.querySelector("select[name=level]"); s.value=arguments[0]; s.dispatchEvent(new Event("change",{bubbles:true}));', level);
    await click('button[type="submit"]');
    await until('return location.pathname.startsWith("/courses/")');
    await until('return document.querySelector("header.cajon") !== null');
    const courseId = await js('return location.pathname.split("/")[2]');
    const saved = await js('return JSON.parse(localStorage.getItem("aprendiendo:demo:v2"))[arguments[0]];', courseId);
    assert.equal(saved.level, level);
    assert.equal(saved.outline.units.length, count);
    await js('const key="aprendiendo:demo:v2"; const s=JSON.parse(localStorage.getItem(key)); s[arguments[0]].createdAt-=120000; localStorage.setItem(key,JSON.stringify(s));', courseId);
    await command("/refresh", {});
    await until(`return document.querySelector("header.cajon")?.textContent.includes(${JSON.stringify(`${count} ${count === 1 ? "lección" : "lecciones"}`)})`);
    assert.ok(await js('return document.querySelector("header.cajon").textContent.includes(arguments[0]);', label));
    assert.equal(await js("return document.documentElement.scrollWidth > innerWidth + 1"), false);
    await screenshot(`course-${level}`);
    assert.deepEqual(await js("return window.__outlineErrors ?? []"), []);
    report.push({ topic, level, units: count, reloaded: true });
    console.log(`OK: ${topic}, ${label}, ${count} unidades y recarga.`);
  }
  assert.deepEqual(browserErrors, []);
  await writeFile(`${artifacts}/report.json`, JSON.stringify({ report, widths: [1440, 768, 390], browserErrors }, null, 2), { mode: 0o600 });
  console.log(`Capturas e informe: ${artifacts}`);
} finally {
  if (socket) socket.close();
  if (session) await command("", undefined, "DELETE");
}
