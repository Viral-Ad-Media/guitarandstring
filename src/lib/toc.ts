import { htmlToText, slugify } from "./seo/analyzer";

const TOC_RE = /<nav\b[^>]*class="toc"[^>]*>[\s\S]*?<\/nav>/gi;

/** Give every H2/H3 a stable id so the table of contents can link to it. */
export function addHeadingIds(html: string): string {
  const used = new Set<string>();
  for (const m of html.matchAll(/\bid="([^"]+)"/g)) used.add(m[1]);
  return html.replace(/<h([23])(\s[^>]*)?>([\s\S]*?)<\/h\1>/gi, (full, level: string, attrs: string | undefined, inner: string) => {
    if (attrs && /\bid=/.test(attrs)) return full;
    const base = slugify(htmlToText(inner)) || "section";
    let id = base;
    for (let i = 2; used.has(id); i++) id = `${base}-${i}`;
    used.add(id);
    return `<h${level}${attrs ?? ""} id="${id}">${inner}</h${level}>`;
  });
}

function escapeHtml(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** The table of contents markup for the H2s in `html` (which must already have ids). */
export function buildToc(html: string, lang: "en" | "es" = "en"): string {
  const items = [...html.matchAll(/<h2\b[^>]*\bid="([^"]+)"[^>]*>([\s\S]*?)<\/h2>/gi)].map(
    (m) => `<li><a href="#${m[1]}">${escapeHtml(htmlToText(m[2]))}</a></li>`,
  );
  if (items.length < 2) return "";
  const title = lang === "es" ? "Contenido" : "Table of contents";
  return `<nav class="toc" aria-label="${title}"><p class="toc-title">${title}</p><ul>${items.join("")}</ul></nav>`;
}

export function hasToc(html: string) {
  return /<nav\b[^>]*class="toc"/i.test(html);
}

/** Rebuild an existing table of contents in place so it matches the current headings. */
export function refreshToc(html: string, lang: "en" | "es" = "en"): string {
  if (!hasToc(html)) return html;
  const withIds = addHeadingIds(html);
  const toc = buildToc(withIds, lang);
  let done = false;
  return withIds.replace(TOC_RE, () => {
    if (done) return "";
    done = true;
    return toc;
  });
}

/** Add ids and a table of contents after the first paragraph. */
export function insertToc(html: string, lang: "en" | "es" = "en"): string {
  if (hasToc(html)) return refreshToc(html, lang);
  const withIds = addHeadingIds(html);
  const toc = buildToc(withIds, lang);
  if (!toc) return withIds;
  const i = withIds.indexOf("</p>");
  return i === -1 ? toc + withIds : withIds.slice(0, i + 4) + toc + withIds.slice(i + 4);
}
