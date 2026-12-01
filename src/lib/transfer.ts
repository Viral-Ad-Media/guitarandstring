import "server-only";
import { XMLParser } from "fast-xml-parser";
import { asc } from "drizzle-orm";
import { db } from "@/db";
import { categories, media, postCategories, posts, postTags, redirects, settings, tags } from "@/db/schema";

export const EXPORT_FORMAT = "guitarandstring-export";

/** Everything except users, sessions and file bytes. Media is listed by URL so links keep working. */
export async function buildExport(what: "all" | "post" | "page") {
  const rows = await db.select().from(posts).orderBy(asc(posts.id));
  const list = rows.filter((p) => p.status !== "trash" && (what === "all" || p.type === what));
  const [cats, tgs, pc, pt] = await Promise.all([
    db.select().from(categories),
    db.select().from(tags),
    db.select().from(postCategories),
    db.select().from(postTags),
  ]);
  const catSlug = new Map(cats.map((c) => [c.id, c.slug]));
  const tagSlug = new Map(tgs.map((t) => [t.id, t.slug]));
  return {
    format: EXPORT_FORMAT,
    version: 1,
    exportedAt: new Date().toISOString(),
    categories: cats.map(({ slug, name, description }) => ({ slug, name, description })),
    tags: tgs.map(({ slug, name, description }) => ({ slug, name, description })),
    posts: list.map((p) => ({
      type: p.type,
      status: p.status,
      lang: p.lang,
      slug: p.slug,
      title: p.title,
      excerpt: p.excerpt,
      contentHtml: p.contentHtml,
      featuredImage: p.featuredImage,
      seoTitle: p.seoTitle,
      seoDescription: p.seoDescription,
      focusKeyword: p.focusKeyword,
      publishedAt: p.publishedAt?.toISOString() ?? null,
      categories: pc.filter((r) => r.postId === p.id).map((r) => catSlug.get(r.categoryId)).filter(Boolean),
      tags: pt.filter((r) => r.postId === p.id).map((r) => tagSlug.get(r.tagId)).filter(Boolean),
    })),
    ...(what === "all"
      ? {
          redirects: (await db.select().from(redirects)).map(({ source, destination, code, enabled, note }) => ({ source, destination, code, enabled, note })),
          settings: await db.select().from(settings),
          media: (await db.select({ url: media.url, filename: media.filename, title: media.title, alt: media.alt, caption: media.caption }).from(media)),
        }
      : {}),
  };
}

export type ImportTerm = { slug: string; name: string; description?: string };
export type ImportPost = {
  type: "post" | "page";
  status: string;
  lang: "en" | "es";
  slug: string;
  title: string;
  excerpt: string;
  contentHtml: string;
  featuredImage: string | null;
  seoTitle: string | null;
  seoDescription: string | null;
  focusKeyword: string | null;
  publishedAt: string | null;
  categories: string[];
  tags: string[];
  wpId?: number;
};
export type ImportBundle = {
  source: "json" | "wxr";
  categories: ImportTerm[];
  tags: ImportTerm[];
  posts: ImportPost[];
  redirects: { source: string; destination: string; code: number; enabled: boolean; note: string }[];
};

const str = (v: unknown) => (v == null ? "" : typeof v === "object" && "#text" in (v as object) ? String((v as { "#text": unknown })["#text"]) : String(v));
const arr = <T,>(v: T | T[] | undefined): T[] => (v == null ? [] : Array.isArray(v) ? v : [v]);

export function parseJsonExport(text: string): ImportBundle {
  const data = JSON.parse(text);
  if (data?.format !== EXPORT_FORMAT) throw new Error("This JSON file is not a Guitar and String export.");
  return {
    source: "json",
    categories: arr(data.categories),
    tags: arr(data.tags),
    posts: arr<ImportPost>(data.posts).map((p) => ({ ...p, categories: arr(p.categories), tags: arr(p.tags) })),
    redirects: arr(data.redirects),
  };
}

/** WordPress eXtended RSS (Tools → Export in WordPress). Posts and pages only; attachments are skipped. */
export function parseWxr(text: string): ImportBundle {
  const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "@", cdataPropName: false, processEntities: true, parseTagValue: false });
  const doc = parser.parse(text);
  const channel = doc?.rss?.channel;
  if (!channel) throw new Error("This XML file is not a WordPress export (WXR).");
  const categories = arr(channel["wp:category"]).map((c: Record<string, unknown>) => ({ slug: str(c["wp:category_nicename"]), name: str(c["wp:cat_name"]), description: str(c["wp:category_description"]) }));
  const tagList = arr(channel["wp:tag"]).map((t: Record<string, unknown>) => ({ slug: str(t["wp:tag_slug"]), name: str(t["wp:tag_name"]), description: str(t["wp:tag_description"]) }));
  const items = arr(channel.item) as Record<string, unknown>[];
  const out: ImportPost[] = [];
  for (const it of items) {
    const type = str(it["wp:post_type"]);
    if (type !== "post" && type !== "page") continue;
    const meta = new Map(arr(it["wp:postmeta"] as Record<string, unknown>[]).map((m) => [str(m["wp:meta_key"]), str(m["wp:meta_value"])]));
    const terms = arr(it.category as Record<string, unknown>[]);
    const date = str(it["wp:post_date_gmt"]);
    const content = str(it["content:encoded"]).replace(/<!--\s*\/?wp:[^>]*-->/g, "");
    out.push({
      wpId: Number(str(it["wp:post_id"])) || undefined,
      type,
      status: str(it["wp:status"]),
      lang: /^es/i.test(meta.get("_locale") ?? "") ? "es" : "en",
      slug: str(it["wp:post_name"]),
      title: str(it.title),
      excerpt: str(it["excerpt:encoded"]),
      // WordPress stores paragraphs as blank-line separated text; wrap them so they render.
      contentHtml: /<p[\s>]/i.test(content) ? content : content.split(/\n\s*\n/).map((b) => (b.trim() ? (/^\s*<(h\d|ul|ol|figure|blockquote|table|div)/i.test(b) ? b : `<p>${b.trim()}</p>`) : "")).join("\n"),
      featuredImage: null,
      seoTitle: meta.get("rank_math_title") || meta.get("_yoast_wpseo_title") || null,
      seoDescription: meta.get("rank_math_description") || meta.get("_yoast_wpseo_metadesc") || null,
      focusKeyword: meta.get("rank_math_focus_keyword") || meta.get("_yoast_wpseo_focuskw") || null,
      publishedAt: date && !date.startsWith("0000") ? new Date(`${date.replace(" ", "T")}Z`).toISOString() : null,
      categories: terms.filter((t) => t["@domain"] === "category").map((t) => str(t["@nicename"])),
      tags: terms.filter((t) => t["@domain"] === "post_tag").map((t) => str(t["@nicename"])),
    });
  }
  // Terms used on posts but missing from the header.
  for (const t of items.flatMap((it) => arr(it.category as Record<string, unknown>[]))) {
    const slug = str(t["@nicename"]);
    const list = t["@domain"] === "category" ? categories : t["@domain"] === "post_tag" ? tagList : null;
    if (list && slug && !list.some((x) => x.slug === slug)) list.push({ slug, name: str(t), description: "" });
  }
  return { source: "wxr", categories, tags: tagList, posts: out, redirects: [] };
}
