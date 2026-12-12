"use client";

import { useState } from "react";
import { api } from "@/lib/api-client";
import { isDemoMode } from "@/lib/config";
import { DeskaExportError, downloadDeskaCourse, exportDeskaCourse } from "@/lib/deska";

export function ExportToDeska({ courseId, ready, total }: { courseId: string; ready: number; total: number }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function download() {
    setBusy(true);
    setMessage("");
    try {
      const course = await exportDeskaCourse(api, courseId, isDemoMode);
      downloadDeskaCourse(course);
      const count = course.lessons.length;
      setMessage(`Importa el JSON en Deska. Incluye ${count === 1 ? "1 lección" : count + " lecciones"}.`);
    } catch (error) {
      setMessage(error instanceof DeskaExportError
        ? error.message
        : "No se pudo exportar el curso. Comprueba tu conexión y vuelve a intentarlo.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button type="button" className="btn btn-quiet" onClick={download} disabled={busy}>
        {busy ? "Preparando archivo…" : "Exportar a Deska"}
      </button>
      <p role="status" className="basis-full text-sm text-cajon-ink empty:hidden">
        {message || (ready < total && `Se exportan solo las lecciones listas (${ready} de ${total}).`)}
      </p>
    </>
  );
}
