"use client";

import { type RefObject, useEffect } from "react";

/**
 * Sincroniza `aria-invalid` y `aria-describedby` con el estado visual `:user-invalid`
 * (Modern Web Guidance · required-field-feedback):
 *  - Los errores solo aparecen tras interactuar o intentar enviar.
 *  - Cada campo indica su mensaje con `data-error="<id del mensaje>"`.
 *  - Un único live region de la página (#form-announcer, en el layout) anuncia el error al salir del campo.
 */
export function useUserInvalidSync(formRef: RefObject<HTMLFormElement | null>) {
  useEffect(() => {
    const form = formRef.current;
    if (!form) return;

    const announcer = document.getElementById("form-announcer");
    let announceTimer: ReturnType<typeof setTimeout> | undefined;
    let announcedField: Element | null = null;
    const flagged = new WeakSet<Element>();
    const announced = new WeakSet<Element>();

    const isField = (el: EventTarget | null): el is HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement =>
      el instanceof Element && el.matches("input, select, textarea");

    const linkError = (el: HTMLElement, shown: boolean) => {
      const errorId = el.dataset.error;
      if (!errorId) return;
      const ids = (el.getAttribute("aria-describedby") ?? "").split(/\s+/).filter((id) => id && id !== errorId);
      if (shown) ids.push(errorId);
      if (ids.length) el.setAttribute("aria-describedby", ids.join(" "));
      else el.removeAttribute("aria-describedby");
    };

    const spokenText = (node: Element) => {
      const copy = node.cloneNode(true) as Element;
      copy.querySelectorAll('[aria-hidden="true"]').forEach((n) => n.remove());
      copy
        .querySelectorAll('[role="img"][aria-label]')
        .forEach((n) => n.replaceWith(`${n.getAttribute("aria-label")}: `));
      return (copy.textContent ?? "").replace(/\s+/g, " ").trim();
    };

    const announceError = (el: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement) => {
      const error = el.dataset.error ? document.getElementById(el.dataset.error) : null;
      if (!error || !announcer) return;
      const label = el.labels?.[0] ? `${spokenText(el.labels[0])}: ` : "";
      clearTimeout(announceTimer);
      announcer.textContent = "";
      announcedField = el;
      announceTimer = setTimeout(() => {
        announcer.textContent = label + spokenText(error);
      }, 500);
    };

    const syncAria = (target: EventTarget | null, announce = false) => {
      if (!isField(target)) return;
      const invalid = target.matches(":user-invalid");
      if (invalid) {
        if (announce && !announced.has(target)) {
          announceError(target);
          announced.add(target);
        }
        target.setAttribute("aria-invalid", "true");
        linkError(target, true);
        flagged.add(target);
      } else if (flagged.has(target) || target.getAttribute("aria-invalid") !== "true") {
        target.setAttribute("aria-invalid", "false");
        linkError(target, false);
        flagged.delete(target);
        announced.delete(target);
        if (announcedField === target && announcer) {
          clearTimeout(announceTimer);
          announcer.textContent = "";
        }
      }
    };

    // Los radios de un grupo cambian de estado juntos: sincronizar todo el grupo.
    const syncGroup = (target: EventTarget | null, announce = false) => {
      if (target instanceof HTMLInputElement && target.type === "radio" && target.name) {
        form
          .querySelectorAll<HTMLInputElement>(`input[type="radio"][name="${CSS.escape(target.name)}"]`)
          .forEach((radio, i) => syncAria(radio, announce && i === 0));
      } else {
        syncAria(target, announce);
      }
    };

    form.querySelectorAll("input, select, textarea").forEach((el) => syncAria(el));

    const onBlur = (e: Event) => syncGroup(e.target, true);
    const onInput = (e: Event) => {
      if (e.target instanceof Element && e.target.hasAttribute("aria-invalid")) syncGroup(e.target);
    };
    const onChange = (e: Event) => syncGroup(e.target, true);
    const onInvalid = (e: Event) => {
      if (e.target instanceof Element) announced.add(e.target);
      syncGroup(e.target);
    };
    const onReset = () =>
      setTimeout(() => form.querySelectorAll("input, select, textarea").forEach((el) => syncAria(el)));

    form.addEventListener("blur", onBlur, true);
    form.addEventListener("input", onInput);
    form.addEventListener("change", onChange, true);
    form.addEventListener("invalid", onInvalid, true);
    form.addEventListener("reset", onReset, true);
    return () => {
      clearTimeout(announceTimer);
      form.removeEventListener("blur", onBlur, true);
      form.removeEventListener("input", onInput);
      form.removeEventListener("change", onChange, true);
      form.removeEventListener("invalid", onInvalid, true);
      form.removeEventListener("reset", onReset, true);
    };
  }, [formRef]);
}
