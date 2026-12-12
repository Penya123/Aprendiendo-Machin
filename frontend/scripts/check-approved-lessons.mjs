import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";

// Requiere el frontend local en modo demo y geckodriver, ambos desde shell.nix.
const base = process.env.OUTLINE_WEB_URL ?? "http://127.0.0.1:3005";
const driver = process.env.OUTLINE_WEBDRIVER_URL ?? "http://127.0.0.1:4447";
const artifacts = "/tmp/deskathon-approved-lessons";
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
  await command("/url", { url: base });
  await until('return !!document.querySelector("input[name=topic]")');
  const courseId = "approved-browser-smoke";
  await js(`localStorage.setItem("aprendiendo:demo:v2", JSON.stringify({[arguments[0]]: {
    id: arguments[0], topic: "Punteros en C", level: "beginner", createdAt: Date.now() + 60000,
    answers: {}, reinforcements: []
  }}));`, courseId);
  await command("/url", { url: `${base}/courses/${courseId}` });
  await until('return !!document.querySelector("#course-progress")');
  const cards = 'document.querySelector("#index-heading").closest("section").querySelectorAll("li")';
  assert.equal(await js(`return ${cards}.length`), 0, "Sin fichas mientras no hay aprobación");
  assert.equal(await js(`return document.querySelectorAll('a[href*="/units/"]').length`), 0);
  assert.ok(await js('return document.body.textContent.includes("Preparando el plan del curso")'));
  const changeElapsed = async milliseconds => js(`const key="aprendiendo:demo:v2";
    const state=JSON.parse(localStorage.getItem(key)); state[arguments[0]].createdAt=Date.now()-arguments[1];
    localStorage.setItem(key,JSON.stringify(state));`, courseId, milliseconds);
  // No se recarga: el sondeo debe agregar la primera ficha por sí solo.
  await changeElapsed(6100);
  await until(`return ${cards}.length === 1`);
  assert.equal(await js(`return ${cards}[0].querySelector("a").getAttribute("href")`), `/courses/${courseId}/units/${courseId}-u1`);
  assert.equal(await js(`return ${cards}.length`), 1);
  assert.equal(await js('return document.querySelector("#course-progress").hasAttribute("value")'), false);
  assert.ok(await js('return document.body.textContent.includes("1 lección disponible")'));
  await screenshot("first-approved");
  await changeElapsed(120000);
  await until(`return ${cards}.length === 3`);
  assert.equal(await js('return document.querySelector("#course-progress")'), null);
  assert.ok(await js('return document.querySelector("header.cajon").textContent.includes("3 lecciones disponibles")'));
  const expected = [1,2,3].map(i => `/courses/${courseId}/units/${courseId}-u${i}`);
  assert.deepEqual(await js(`return Array.from(${cards}).map(li => li.querySelector("a").getAttribute("href"))`), expected);
  await command("/refresh", {});
  await until(`return !!document.querySelector("#index-heading") && ${cards}.length === 3`);
  for (const width of [1440, 768, 390]) {
    await bidi("browsingContext.setViewport", { context, viewport: { width, height: 1000 } });
    assert.equal(await js("return document.documentElement.scrollWidth > innerWidth + 1"), false);
    await screenshot(`approved-${width}`);
  }
  assert.ok(await js('return !/Curso completo|Curso parcial|Lección [0-9]|[0-9] de [0-9]/i.test(document.body.textContent)'));
  await command("/url", { url: `${base}/courses/${courseId}/units/${courseId}-u1` });
  await until(`return !!document.querySelector('nav[aria-label="Otras lecciones"]')`);
  assert.ok(await js('return !/PC\\.[0-9]|Lección [0-9]|[0-9] de [0-9]/.test(document.querySelector("header.ficha").textContent)'));
  assert.ok(await js(`return !!document.querySelector('nav[aria-label="Otras lecciones"] a')`));
  report.push({ simulated: true, initialCards: 0, automaticallyAdded: 1, finalCards: 3, reloaded: true });
  console.log("OK: solo fichas aprobadas, progreso general, aparición automática, orden y recarga.");
  assert.deepEqual(browserErrors, []);
  await writeFile(`${artifacts}/report.json`, JSON.stringify({ report, widths: [1440, 768, 390], browserErrors }, null, 2), { mode: 0o600 });
  console.log(`Capturas e informe: ${artifacts}`);
} finally {
  if (socket) socket.close();
  if (session) await command("", undefined, "DELETE");
}
