/**
 * Block model for the admin editor. Content is stored as plain HTML (so the public site and the
 * SEO analyzer need no block runtime); the editor parses it into blocks on load and serializes the
 * blocks back to HTML on every change. Browser only (uses DOMParser).
 */
import { buildToc, addHeadingIds } from "@/lib/toc";

export type Align = "" | "center" | "right";

export type AffiliateData = {
  title: string;
  url: string;
  image: string;
  imageAlt: string;
  badge: string;
  rating: string;
  price: string;
  description: string;
  pros: string[];
  cons: string[];
  buttonText: string;
  disclosure: string;
  layout: "horizontal" | "vertical" | "compact";
  style: "card" | "shadow" | "outline" | "tinted";
  buttonStyle: "fill" | "outline" | "pill" | "full";
  accent: string;
};

export type ButtonItem = { text: string; url: string; style: "fill" | "outline"; pill: boolean; color: string; sponsored: boolean };
export type GalleryImage = { src: string; alt: string; caption: string };

export type Block =
  | { id: string; type: "paragraph"; html: string; align: Align }
  | { id: string; type: "heading"; html: string; level: 2 | 3 | 4; align: Align }
  | { id: string; type: "list"; html: string; ordered: boolean }
  | { id: string; type: "quote"; html: string }
  | { id: string; type: "image"; src: string; alt: string; caption: string; href: string; align: Align }
  | { id: string; type: "gallery"; images: GalleryImage[]; columns: 2 | 3 | 4 }
  | { id: string; type: "columns"; cols: string[] }
  | { id: string; type: "buttons"; items: ButtonItem[]; align: Align }
  | { id: string; type: "embed"; url: string; caption: string }
  | { id: string; type: "affiliate"; data: AffiliateData }
  | { id: string; type: "toc" }
  | { id: string; type: "separator" }
  | { id: string; type: "table"; html: string }
  | { id: string; type: "html"; html: string };

export type BlockType = Block["type"];

export const BLOCK_LIBRARY: { type: BlockType; label: string; category: "text" | "media" | "design" | "widgets"; keywords: string; icon: string }[] = [
  { type: "paragraph", label: "Paragraph", category: "text", keywords: "text p", icon: "¶" },
  { type: "heading", label: "Heading", category: "text", keywords: "title h2 h3 h4 subheading", icon: "H" },
  { type: "list", label: "List", category: "text", keywords: "bullet numbered ul ol", icon: "☰" },
  { type: "quote", label: "Quote", category: "text", keywords: "blockquote cite", icon: "❝" },
  { type: "table", label: "Table", category: "text", keywords: "grid rows comparison", icon: "▦" },
  { type: "image", label: "Image", category: "media", keywords: "photo picture img", icon: "🖼" },
  { type: "gallery", label: "Gallery", category: "media", keywords: "images photos grid", icon: "▤" },
  { type: "embed", label: "YouTube / Vimeo", category: "media", keywords: "video embed youtube vimeo", icon: "▶" },
  { type: "columns", label: "Columns", category: "design", keywords: "layout two three", icon: "▥" },
  { type: "buttons", label: "Buttons", category: "design", keywords: "button link cta call to action", icon: "⬭" },
  { type: "separator", label: "Separator", category: "design", keywords: "hr divider line", icon: "—" },
  { type: "affiliate", label: "Affiliate Product", category: "widgets", keywords: "product amazon buy affiliate box review", icon: "🛒" },
  { type: "toc", label: "Table of Contents", category: "widgets", keywords: "toc contents index rank math", icon: "≣" },
  { type: "html", label: "Custom HTML", category: "widgets", keywords: "code html raw", icon: "</>" },
];

let counter = 0;
export const uid = () => `b${Date.now().toString(36)}${(counter++).toString(36)}`;

export function defaultAffiliate(): AffiliateData {
  return {
    title: "", url: "", image: "", imageAlt: "", badge: "", rating: "", price: "", description: "",
    pros: [], cons: [], buttonText: "Check price on Amazon", disclosure: "",
    layout: "horizontal", style: "card", buttonStyle: "fill", accent: "#e8590c",
  };
}

export function newBlock(type: BlockType): Block {
  const id = uid();
  switch (type) {
    case "paragraph": return { id, type, html: "", align: "" };
    case "heading": return { id, type, html: "", level: 2, align: "" };
    case "list": return { id, type, html: "<li></li>", ordered: false };
    case "quote": return { id, type, html: "" };
    case "image": return { id, type, src: "", alt: "", caption: "", href: "", align: "" };
    case "gallery": return { id, type, images: [], columns: 3 };
    case "columns": return { id, type, cols: ["<p></p>", "<p></p>"] };
    case "buttons": return { id, type, align: "", items: [{ text: "Learn more", url: "", style: "fill", pill: false, color: "", sponsored: false }] };
    case "embed": return { id, type, url: "", caption: "" };
    case "affiliate": return { id, type, data: defaultAffiliate() };
    case "toc": return { id, type };
    case "separator": return { id, type };
    case "table": return { id, type, html: "<table><thead><tr><th>Product</th><th>Best for</th><th>Price</th></tr></thead><tbody><tr><td></td><td></td><td></td></tr></tbody></table>" };
    case "html": return { id, type, html: "" };
  }
}

// ---------- helpers ----------

export function esc(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function alignOf(el: Element): Align {
  const c = el.className;
  return /has-text-align-center|aligncenter/.test(c) ? "center" : /has-text-align-right|alignright/.test(c) ? "right" : "";
}
const alignClass = (a: Align) => (a ? ` class="has-text-align-${a}"` : "");

export function embedSrc(url: string): string | null {
  const u = url.trim();
  let m = u.match(/(?:youtube\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/)|youtu\.be\/|youtube-nocookie\.com\/embed\/)([\w-]{6,})/i);
  if (m) return `https://www.youtube-nocookie.com/embed/${m[1]}`;
  m = u.match(/vimeo\.com\/(?:video\/)?(\d+)/i);
  if (m) return `https://player.vimeo.com/video/${m[1]}`;
  return null;
}

function embedUrlFromSrc(src: string) {
  let m = src.match(/\/embed\/([\w-]+)/);
  if (m) return `https://www.youtube.com/watch?v=${m[1]}`;
  m = src.match(/player\.vimeo\.com\/video\/(\d+)/);
  if (m) return `https://vimeo.com/${m[1]}`;
  return src;
}

const text = (el: Element | null | undefined) => (el?.textContent ?? "").trim();

// ---------- parse ----------

export function parseHtml(html: string): Block[] {
  const doc = new DOMParser().parseFromString(`<body>${html}</body>`, "text/html");
  const blocks: Block[] = [];
  for (const node of Array.from(doc.body.childNodes)) {
    if (node.nodeType === Node.TEXT_NODE) {
      const t = node.textContent?.trim();
      if (t) blocks.push({ id: uid(), type: "paragraph", html: esc(t), align: "" });
      continue;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) continue;
    const el = node as HTMLElement;
    const tag = el.tagName;
    const id = uid();

    if (tag === "P") {
      const only = el.children.length === 1 && !text(el).length ? el.children[0] : null;
      const img = only?.tagName === "IMG" ? only : only?.tagName === "A" && only.children[0]?.tagName === "IMG" ? only.children[0] : null;
      if (img) {
        blocks.push({ id, type: "image", src: img.getAttribute("src") ?? "", alt: img.getAttribute("alt") ?? "", caption: "", href: only?.tagName === "A" ? only.getAttribute("href") ?? "" : "", align: "" });
      } else {
        blocks.push({ id, type: "paragraph", html: el.innerHTML, align: alignOf(el) });
      }
    } else if (/^H[1-6]$/.test(tag)) {
      const level = Math.min(4, Math.max(2, Number(tag[1]))) as 2 | 3 | 4;
      blocks.push({ id, type: "heading", html: el.innerHTML, level, align: alignOf(el) });
    } else if (tag === "UL" || tag === "OL") {
      blocks.push({ id, type: "list", html: el.innerHTML, ordered: tag === "OL" });
    } else if (tag === "BLOCKQUOTE") {
      const ps = el.querySelectorAll(":scope > p");
      blocks.push({ id, type: "quote", html: ps.length === 1 ? ps[0].innerHTML : ps.length ? Array.from(ps).map((p) => p.innerHTML).join("<br>") : el.innerHTML });
    } else if (tag === "NAV" && el.classList.contains("toc")) {
      blocks.push({ id, type: "toc" });
    } else if (tag === "HR") {
      blocks.push({ id, type: "separator" });
    } else if (tag === "TABLE") {
      blocks.push({ id, type: "table", html: el.outerHTML });
    } else if (tag === "FIGURE" && el.classList.contains("embed")) {
      const iframe = el.querySelector("iframe");
      blocks.push({ id, type: "embed", url: embedUrlFromSrc(iframe?.getAttribute("src") ?? ""), caption: el.querySelector("figcaption")?.innerHTML ?? "" });
    } else if (tag === "FIGURE" && el.querySelector("img") && !el.querySelector("table")) {
      const img = el.querySelector("img")!;
      const a = img.closest("a");
      blocks.push({ id, type: "image", src: img.getAttribute("src") ?? "", alt: img.getAttribute("alt") ?? "", caption: el.querySelector("figcaption")?.innerHTML ?? "", href: a?.getAttribute("href") ?? "", align: alignOf(el) });
    } else if (tag === "FIGURE" && el.querySelector("table")) {
      blocks.push({ id, type: "table", html: el.querySelector("table")!.outerHTML });
    } else if (tag === "DIV" && el.classList.contains("gallery")) {
      const cols = Number(el.className.match(/gallery-columns-(\d)/)?.[1] ?? 3);
      blocks.push({
        id, type: "gallery", columns: (cols === 2 || cols === 4 ? cols : 3) as 2 | 3 | 4,
        images: Array.from(el.querySelectorAll("img")).map((img) => ({ src: img.getAttribute("src") ?? "", alt: img.getAttribute("alt") ?? "", caption: img.closest("figure")?.querySelector("figcaption")?.innerHTML ?? "" })),
      });
    } else if (tag === "DIV" && el.classList.contains("columns")) {
      blocks.push({ id, type: "columns", cols: Array.from(el.querySelectorAll(":scope > .column")).map((c) => c.innerHTML) });
    } else if (tag === "DIV" && el.classList.contains("buttons")) {
      blocks.push({
        id, type: "buttons", align: el.classList.contains("buttons-center") ? "center" : el.classList.contains("buttons-right") ? "right" : "",
        items: Array.from(el.querySelectorAll("a")).map((a) => ({
          text: text(a), url: a.getAttribute("href") ?? "", style: a.classList.contains("btn-outline") ? "outline" : "fill",
          pill: a.classList.contains("btn-pill"), color: (a.getAttribute("style") ?? "").match(/--btn-color:\s*(#[0-9a-f]+)/i)?.[1] ?? "",
          sponsored: /sponsored/.test(a.getAttribute("rel") ?? ""),
        })),
      });
    } else if (tag === "DIV" && el.classList.contains("aff-box")) {
      blocks.push({ id, type: "affiliate", data: parseAffiliate(el) });
    } else {
      blocks.push({ id, type: "html", html: el.outerHTML });
    }
  }
  return blocks;
}

function parseAffiliate(el: HTMLElement): AffiliateData {
  const d = defaultAffiliate();
  const cls = el.className;
  const img = el.querySelector(".aff-image img");
  const ratingEl = el.querySelector(".aff-rating");
  return {
    ...d,
    title: text(el.querySelector(".aff-title")),
    url: el.querySelector("a.aff-button")?.getAttribute("href") ?? el.querySelector("a.aff-image")?.getAttribute("href") ?? "",
    image: img?.getAttribute("src") ?? "",
    imageAlt: img?.getAttribute("alt") ?? "",
    badge: text(el.querySelector(".aff-badge")),
    rating: ratingEl?.getAttribute("aria-label")?.match(/[\d.]+/)?.[0] ?? "",
    price: text(el.querySelector(".aff-price")),
    description: text(el.querySelector(".aff-desc")),
    pros: Array.from(el.querySelectorAll(".aff-pros li")).map((li) => text(li)),
    cons: Array.from(el.querySelectorAll(".aff-cons li")).map((li) => text(li)),
    buttonText: text(el.querySelector(".aff-button")) || d.buttonText,
    disclosure: text(el.querySelector(".aff-disclosure")),
    layout: (cls.match(/aff-layout-(horizontal|vertical|compact)/)?.[1] as AffiliateData["layout"]) ?? "horizontal",
    style: (cls.match(/aff-style-(card|shadow|outline|tinted)/)?.[1] as AffiliateData["style"]) ?? "card",
    buttonStyle: (cls.match(/aff-btn-(fill|outline|pill|full)/)?.[1] as AffiliateData["buttonStyle"]) ?? "fill",
    accent: (el.getAttribute("style") ?? "").match(/--aff-accent:\s*(#[0-9a-f]+)/i)?.[1] ?? d.accent,
  };
}

// ---------- serialize ----------

export function stars(rating: number) {
  const full = Math.round(rating * 2) / 2;
  let s = "";
  for (let i = 1; i <= 5; i++) s += full >= i ? "★" : full >= i - 0.5 ? "⯪" : "☆";
  return s;
}

export function affiliateHtml(d: AffiliateData) {
  const href = esc(d.url.trim());
  const rating = Number(d.rating);
  const hasRating = d.rating !== "" && Number.isFinite(rating) && rating > 0;
  const accent = /^#[0-9a-f]{3,8}$/i.test(d.accent) ? ` style="--aff-accent:${d.accent}"` : "";
  const pros = d.pros.map((p) => p.trim()).filter(Boolean);
  const cons = d.cons.map((p) => p.trim()).filter(Boolean);
  const link = (cls: string, inner: string) =>
    href ? `<a class="${cls}" href="${href}" rel="sponsored nofollow noopener" target="_blank">${inner}</a>` : `<span class="${cls}">${inner}</span>`;
  return [
    `<div class="aff-box aff-layout-${d.layout} aff-style-${d.style} aff-btn-${d.buttonStyle}"${accent}>`,
    d.badge.trim() ? `<span class="aff-badge">${esc(d.badge.trim())}</span>` : "",
    d.image ? link("aff-image", `<img src="${esc(d.image)}" alt="${esc(d.imageAlt || d.title)}">`) : "",
    `<div class="aff-body">`,
    `<p class="aff-title">${esc(d.title || "Product name")}</p>`,
    hasRating ? `<p class="aff-rating" aria-label="Rated ${rating} out of 5">${stars(rating)}<span class="aff-rating-num">${rating}/5</span></p>` : "",
    d.description.trim() ? `<p class="aff-desc">${esc(d.description.trim())}</p>` : "",
    pros.length || cons.length
      ? `<div class="aff-lists">${pros.length ? `<ul class="aff-pros">${pros.map((p) => `<li>${esc(p)}</li>`).join("")}</ul>` : ""}${cons.length ? `<ul class="aff-cons">${cons.map((p) => `<li>${esc(p)}</li>`).join("")}</ul>` : ""}</div>`
      : "",
    d.price.trim() ? `<p class="aff-price">${esc(d.price.trim())}</p>` : "",
    href ? `<p class="aff-cta"><a class="aff-button" href="${href}" rel="sponsored nofollow noopener" target="_blank">${esc(d.buttonText || "Buy now")}</a></p>` : "",
    d.disclosure.trim() ? `<p class="aff-disclosure">${esc(d.disclosure.trim())}</p>` : "",
    `</div></div>`,
  ].join("");
}

export function serializeBlocks(blocks: Block[], lang: "en" | "es" = "en"): string {
  const parts = blocks.map((b): string => {
    switch (b.type) {
      case "paragraph": return b.html.replace(/<br>$/, "").trim() ? `<p${alignClass(b.align)}>${b.html}</p>` : "";
      case "heading": return b.html.trim() ? `<h${b.level}${alignClass(b.align)}>${b.html}</h${b.level}>` : "";
      case "list": return /<li>(?!<\/li>)/.test(b.html) || b.html.replace(/<li><\/li>/g, "").trim() ? `<${b.ordered ? "ol" : "ul"}>${b.html.replace(/<li>(<br>)?<\/li>/g, "")}</${b.ordered ? "ol" : "ul"}>` : "";
      case "quote": return b.html.trim() ? `<blockquote><p>${b.html}</p></blockquote>` : "";
      case "image": {
        if (!b.src) return "";
        const img = `<img src="${esc(b.src)}" alt="${esc(b.alt)}">`;
        const inner = b.href ? `<a href="${esc(b.href)}">${img}</a>` : img;
        return `<figure class="image${b.align ? ` align${b.align}` : ""}">${inner}${b.caption.trim() ? `<figcaption>${b.caption}</figcaption>` : ""}</figure>`;
      }
      case "gallery":
        return b.images.length
          ? `<div class="gallery gallery-columns-${b.columns}">${b.images.map((i) => `<figure class="gallery-item"><img src="${esc(i.src)}" alt="${esc(i.alt)}">${i.caption ? `<figcaption>${i.caption}</figcaption>` : ""}</figure>`).join("")}</div>`
          : "";
      case "columns": return `<div class="columns columns-${b.cols.length}">${b.cols.map((c) => `<div class="column">${c}</div>`).join("")}</div>`;
      case "buttons": {
        const items = b.items.filter((i) => i.text.trim());
        if (!items.length) return "";
        return `<div class="buttons${b.align ? ` buttons-${b.align}` : ""}">${items
          .map((i) => {
            const cls = ["btn", `btn-${i.style}`, i.pill ? "btn-pill" : ""].filter(Boolean).join(" ");
            const style = /^#[0-9a-f]{3,8}$/i.test(i.color) ? ` style="--btn-color:${i.color}"` : "";
            const rel = i.sponsored ? ` rel="sponsored nofollow"` : "";
            return `<a class="${cls}" href="${esc(i.url || "#")}"${rel}${style}>${esc(i.text)}</a>`;
          })
          .join("")}</div>`;
      }
      case "embed": {
        const src = embedSrc(b.url);
        if (!src) return "";
        return `<figure class="embed"><div class="embed-wrapper"><iframe src="${src}" title="Embedded video" allow="accelerometer; encrypted-media; gyroscope; picture-in-picture; web-share" allowfullscreen></iframe></div>${b.caption.trim() ? `<figcaption>${b.caption}</figcaption>` : ""}</figure>`;
      }
      case "affiliate": return affiliateHtml(b.data);
      case "toc": return "<!--TOC-->";
      case "separator": return "<hr>";
      case "table": return b.html;
      case "html": return b.html;
    }
  });
  let html = addHeadingIds(parts.filter(Boolean).join("\n"));
  if (html.includes("<!--TOC-->")) {
    const toc = buildToc(html, lang) || `<nav class="toc" aria-label="Table of contents"><p class="toc-title">${lang === "es" ? "Contenido" : "Table of contents"}</p><ul></ul></nav>`;
    let first = true;
    html = html.replace(/<!--TOC-->/g, () => (first ? ((first = false), toc) : ""));
  }
  return html;
}
