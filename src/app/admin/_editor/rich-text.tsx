"use client";

import { useCallback, useEffect, useRef } from "react";

/**
 * A contentEditable region holding inline HTML. Uncontrolled while typing (so the caret never
 * jumps); external changes such as undo replace the HTML.
 */
export function RichText({
  tag = "div",
  html,
  onChange,
  placeholder,
  className,
  onKeyDown,
  onFocus,
  multiline = false,
  autoFocus,
  elRef,
}: {
  tag?: string;
  html: string;
  onChange: (html: string) => void;
  placeholder?: string;
  className?: string;
  onKeyDown?: (e: React.KeyboardEvent<HTMLElement>) => void;
  onFocus?: () => void;
  /** Allow paragraphs inside (columns). */
  multiline?: boolean;
  autoFocus?: boolean;
  elRef?: (el: HTMLElement | null) => void;
}) {
  const ref = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (ref.current && ref.current.innerHTML !== html) ref.current.innerHTML = html;
  }, [html]);

  useEffect(() => {
    if (autoFocus && ref.current) placeCaretAtEnd(ref.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setRef = useCallback(
    (el: HTMLElement | null) => {
      ref.current = el;
      elRef?.(el);
    },
    [elRef],
  );

  const Tag = tag as "div";
  return (
    <Tag
      ref={setRef}
      className={`rich-text${className ? ` ${className}` : ""}`}
      contentEditable
      suppressContentEditableWarning
      data-placeholder={placeholder}
      role="textbox"
      aria-multiline={multiline || undefined}
      aria-label={placeholder}
      onInput={(e: React.FormEvent<HTMLElement>) => onChange(e.currentTarget.innerHTML === "<br>" ? "" : e.currentTarget.innerHTML)}
      onKeyDown={onKeyDown}
      onFocus={() => {
        if (multiline) document.execCommand("defaultParagraphSeparator", false, "p");
        onFocus?.();
      }}
      onPaste={(e: React.ClipboardEvent<HTMLElement>) => {
        // Paste as plain text so no foreign styles or scripts come along.
        e.preventDefault();
        const t = e.clipboardData.getData("text/plain");
        if (multiline && t.includes("\n\n")) {
          const html = t.split(/\n{2,}/).map((p) => `<p>${p.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/\n/g, "<br>")}</p>`).join("");
          document.execCommand("insertHTML", false, html);
        } else document.execCommand("insertText", false, t);
      }}
    />
  );
}

export function placeCaretAtEnd(el: HTMLElement) {
  el.focus();
  const r = document.createRange();
  r.selectNodeContents(el);
  r.collapse(false);
  const s = window.getSelection();
  s?.removeAllRanges();
  s?.addRange(r);
}

export function placeCaretAtStart(el: HTMLElement) {
  el.focus();
  const r = document.createRange();
  r.selectNodeContents(el);
  r.collapse(true);
  const s = window.getSelection();
  s?.removeAllRanges();
  s?.addRange(r);
}

export function caretAtStart(el: HTMLElement) {
  const s = window.getSelection();
  if (!s?.rangeCount || !s.isCollapsed) return false;
  const r = s.getRangeAt(0).cloneRange();
  r.setStart(el, 0);
  return r.toString().length === 0 && !r.cloneContents().querySelector("img");
}

/** Split `el` at the caret: returns [before, after] HTML. */
export function splitAtCaret(el: HTMLElement): [string, string] | null {
  const s = window.getSelection();
  if (!s?.rangeCount) return null;
  const range = s.getRangeAt(0);
  if (!el.contains(range.endContainer)) return null;
  range.deleteContents();
  const after = document.createRange();
  after.setStart(range.endContainer, range.endOffset);
  after.setEnd(el, el.childNodes.length);
  const frag = after.extractContents();
  const div = document.createElement("div");
  div.appendChild(frag);
  const clean = (h: string) => (h === "<br>" ? "" : h);
  return [clean(el.innerHTML), clean(div.innerHTML)];
}
