"use client";

import { useEffect } from "react";

/** Wires every "select all" checkbox to the row checkboxes in its table, like WordPress list tables. */
export function SelectAll() {
  useEffect(() => {
    const boxes = [...document.querySelectorAll<HTMLInputElement>("[data-select-all]")];
    const handlers = boxes.map((b) => {
      const h = () => b.closest("table")?.querySelectorAll<HTMLInputElement>("tbody input[type=checkbox]").forEach((c) => (c.checked = b.checked));
      b.addEventListener("change", h);
      return () => b.removeEventListener("change", h);
    });
    return () => handlers.forEach((off) => off());
  });
  return null;
}
