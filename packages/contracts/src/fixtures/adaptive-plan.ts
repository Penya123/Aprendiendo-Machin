import { planSchema, type CourseLevel, type Plan } from "../schemas";
import planJson from "./plan.json";

/** Planes deterministas SOLO para mocks. El agente real decide usando fuentes. */
export function demoPlan(topic: string, level: CourseLevel = "beginner"): Plan {
  const normalized = topic.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
  if (normalized.includes("puntero") && level === "beginner") return planSchema.parse(planJson);
  let goals: [string, string][];
  if (normalized.includes("operador de direccion")) {
    goals = [["Obtener una dirección con &", level === "beginner"
      ? "Usar &x para obtener la dirección de un entero e inicializar un puntero compatible."
      : level === "intermediate" ? "Aplicar & a objetos de C justificando el tipo y la validez de la dirección."
      : "Analizar las restricciones del operador & y justificar la validez de expresiones de dirección en C."]];
  } else if (/probabilidad.*estadistica|estadistica.*probabilidad/.test(normalized)) {
    goals = level === "advanced" ? [
      ["Convergencia y modelos", "Analizar condiciones de convergencia para modelos probabilísticos."],
      ["Distribuciones conjuntas", "Derivar distribuciones condicionales en modelos multivariados."],
      ["Inferencia y verosimilitud", "Evaluar estimadores y sus propiedades asintóticas."],
      ["Decisiones estadísticas", "Comparar pruebas por su potencia y sus supuestos."],
      ["Modelos y diagnóstico", "Diagnosticar incumplimientos de supuestos en un modelo estadístico."],
      ["Diseño y limitaciones", "Justificar un diseño estadístico y sus límites de interpretación."],
    ] : [
      ["Datos y variabilidad", level === "beginner" ? "Describir datos con medidas de centro y dispersión." : "Comparar distribuciones empíricas y reconocer sesgos de muestreo."],
      ["Probabilidad condicional", "Calcular probabilidades condicionales y aplicar Bayes a datos concretos."],
      ["Variables y distribuciones", "Elegir una distribución y calcular probabilidades bajo sus supuestos."],
      ["Muestreo", "Relacionar una muestra con su población y la variabilidad del estimador."],
      ["Estimación", "Construir e interpretar un intervalo de confianza para una media."],
      ["Contrastes", "Contrastar una hipótesis e interpretar errores y resultados."],
    ];
  } else if (normalized.endsWith("?")) {
    goals = [[topic, `Resolver la pregunta «${topic}» con un ejemplo de nivel ${level}.`]];
  } else {
    goals = level === "beginner" ? [
      ["Conceptos fundamentales", `Identificar los conceptos fundamentales de ${topic}.`],
      ["Aplicación práctica", `Aplicar ${topic} en un caso sencillo.`],
      ["Errores frecuentes", `Reconocer y corregir errores frecuentes en ${topic}.`],
    ] : level === "intermediate" ? [
      ["Conectar los conceptos", `Relacionar los conceptos de ${topic} para resolver problemas.`],
      ["Aplicaciones con condiciones", `Aplicar ${topic} justificando las condiciones del procedimiento.`],
      ["Comparar métodos", `Comparar dos métodos para resolver un problema de ${topic}.`],
    ] : [
      ["Supuestos y límites", `Analizar los supuestos y límites de ${topic}.`],
      ["Casos complejos", `Resolver un caso complejo de ${topic} justificando cada decisión.`],
      ["Evaluación crítica", `Evaluar críticamente un resultado de ${topic} y sus limitaciones.`],
    ];
  }
  const label = { beginner: "Principiante", intermediate: "Intermedio", advanced: "Avanzado" }[level];
  return planSchema.parse({ title: topic, summary: `Contenido de ejemplo del modo demo. Nivel: ${label}.`,
    units: goals.map(([title, objective]) => ({ title, objective })) });
}
