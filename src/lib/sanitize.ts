import sanitizeHtml from "sanitize-html";

/**
 * Hosts that must never appear in stored content. The old WordPress site was
 * compromised with a cloaking script that pulled spam from a workers.dev host.
 */
const BLOCKED_HOST_PATTERNS = [/\.workers\.dev$/i, /business-dmtv/i];

function isAllowedUrl(url: string | undefined): boolean {
  if (!url) return false;
  if (url.startsWith("/") && !url.startsWith("//")) return true; // same-site
  if (url.startsWith("#") || url.startsWith("mailto:")) return true;
  try {
    const u = new URL(url);
    if (u.protocol !== "https:" && u.protocol !== "http:") return false;
    return !BLOCKED_HOST_PATTERNS.some((re) => re.test(u.hostname));
  } catch {
    return false;
  }
}

const COLOR = [/^#[0-9a-f]{3,8}$/i];
const EMBED_HOSTS = ["www.youtube-nocookie.com", "www.youtube.com", "player.vimeo.com"];

/** Sanitize article HTML before it is stored or rendered. */
export function sanitizePostHtml(html: string): string {
  return sanitizeHtml(html, {
    allowedTags: [
      "h2", "h3", "h4", "p", "br", "hr", "strong", "em", "b", "i", "u", "s", "mark", "sup", "sub",
      "blockquote", "code", "pre", "ul", "ol", "li", "a", "img", "figure", "figcaption",
      "table", "thead", "tbody", "tr", "th", "td", "nav", "div", "span", "iframe",
    ],
    allowedAttributes: {
      a: ["href", "title", "rel", "target", "class", "style"],
      img: ["src", "alt", "title", "width", "height", "loading"],
      h2: ["id", "class"],
      h3: ["id", "class"],
      h4: ["id", "class"],
      nav: ["class", "aria-label"],
      p: ["class"],
      ul: ["class"],
      span: ["class", "aria-label"],
      div: ["class", "style"],
      figure: ["class"],
      th: ["align"],
      td: ["align"],
      iframe: ["src", "title", "allow", "allowfullscreen", "loading", "referrerpolicy", "width", "height"],
    },
    // Block classes from the admin editor (table of contents, columns, buttons, gallery, embeds and
    // the affiliate product box). Nothing else can carry a class or a style.
    allowedClasses: {
      nav: ["toc"],
      p: ["toc-title", "aff-*", "has-text-align-*"],
      h2: ["has-text-align-*"],
      h3: ["has-text-align-*"],
      h4: ["has-text-align-*"],
      ul: ["aff-*"],
      span: ["aff-*"],
      a: ["aff-*", "btn", "btn-*"],
      div: ["aff-*", "columns", "columns-*", "column", "buttons", "buttons-*", "gallery", "gallery-*", "embed", "embed-*"],
      figure: ["gallery-item", "embed", "embed-*", "image", "align*", "size-*"],
    },
    allowedStyles: {
      div: { "--aff-accent": COLOR, "--btn-color": COLOR },
      a: { "--btn-color": COLOR },
    },
    allowedSchemes: ["https", "http", "mailto"],
    allowedIframeHostnames: EMBED_HOSTS,
    allowIframeRelativeUrls: false,
    allowProtocolRelative: false,
    exclusiveFilter: (frame) =>
      (frame.tag === "img" && !isAllowedUrl(frame.attribs.src)) ||
      (frame.tag === "a" && !!frame.attribs.href && !isAllowedUrl(frame.attribs.href)) ||
      (frame.tag === "iframe" && !/^https:\/\/(www\.youtube-nocookie\.com|www\.youtube\.com)\/embed\/|^https:\/\/player\.vimeo\.com\/video\//.test(frame.attribs.src ?? "")),
    transformTags: {
      img: (tagName, attribs) => ({
        tagName,
        attribs: { ...attribs, loading: "lazy" },
      }),
      iframe: (tagName, attribs) => ({
        tagName,
        attribs: { ...attribs, loading: "lazy", referrerpolicy: "strict-origin-when-cross-origin", allowfullscreen: "" },
      }),
      a: (tagName, attribs) => {
        const external = /^https?:\/\//i.test(attribs.href ?? "");
        if (!external) return { tagName, attribs };
        // External links open in a new tab. They stay DoFollow unless the editor marked them
        // nofollow or sponsored (Rank Math counts a DoFollow external link as a positive signal).
        // Affiliate links are always sponsored + nofollow, as Google asks.
        const affiliate = /\baff-/.test(attribs.class ?? "");
        const keep = (attribs.rel ?? "")
          .toLowerCase()
          .split(/\s+/)
          .filter((r) => r === "nofollow" || r === "sponsored" || r === "ugc");
        if (affiliate) keep.push("sponsored", "nofollow");
        return {
          tagName,
          attribs: { ...attribs, rel: [...new Set([...keep, "noopener", "noreferrer"])].join(" "), target: "_blank" },
        };
      },
    },
  });
}

/** Strip all HTML, for excerpts and meta descriptions. */
export function toPlainText(html: string): string {
  return sanitizeHtml(html, { allowedTags: [], allowedAttributes: {} }).trim();
}

export function isSafeImagePath(src: string | null | undefined): src is string {
  return !!src && isAllowedUrl(src);
}
