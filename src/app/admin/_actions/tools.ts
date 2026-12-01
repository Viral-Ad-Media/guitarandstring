"use server";

import { inArray } from "drizzle-orm";
import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { categories, postCategories, posts, postTags, redirects, tags } from "@/db/schema";
import { CONTENT_TAG } from "@/lib/content";
import { REDIRECTS_TAG } from "@/lib/redirect-rules";
import { normalizeSource, validDestination } from "@/lib/redirects";
import { isSafeImagePath, sanitizePostHtml } from "@/lib/sanitize";
import { requireAdministrator } from "@/lib/session";
import { readSettings } from "@/lib/settings";
import { parseKeywords, slugify } from "@/lib/seo/analyzer";
import { scoreContent } from "@/lib/seo/server";
import { parseJsonExport, parseWxr, type ImportBundle } from "@/lib/transfer";

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const RESERVED = new Set(["admin", "login", "api", "blog", "uploads", "media"]);

export async function importContent(form: FormData) {
  const session = await requireAdministrator();
  const settings = await readSettings();
  const file = form.get("import");
  if (!(file instanceof File) || !file.size) redirect("/admin/tools/import?error=nofile");
  const text = await file.text();

  let bundle: ImportBundle;
  try {
    bundle = text.trimStart().startsWith("{") ? parseJsonExport(text) : parseWxr(text);
  } catch (e) {
    redirect(`/admin/tools/import?error=${encodeURIComponent(e instanceof Error ? e.message.slice(0, 160) : "parse")}`);
  }

  for (const c of bundle.categories) {
    const slug = slugify(c.slug || c.name);
    if (slug && c.name) await db.insert(categories).values({ slug, name: c.name, description: c.description ?? "" }).onConflictDoNothing();
  }
  for (const t of bundle.tags) {
    const slug = slugify(t.slug || t.name);
    if (slug && t.name) await db.insert(tags).values({ slug, name: t.name, description: t.description ?? "" }).onConflictDoNothing();
  }
  const catIds = new Map((await db.select({ id: categories.id, slug: categories.slug }).from(categories)).map((c) => [c.slug, c.id]));
  const tagIds = new Map((await db.select({ id: tags.id, slug: tags.slug }).from(tags)).map((t) => [t.slug, t.id]));

  const existing = new Set((await db.select({ slug: posts.slug }).from(posts)).map((p) => p.slug));
  const wpIds = bundle.posts.map((p) => p.wpId).filter((n): n is number => !!n);
  const existingWp = new Set(wpIds.length ? (await db.select({ wpId: posts.wpId }).from(posts).where(inArray(posts.wpId, wpIds))).map((r) => r.wpId) : []);

  let added = 0;
  let skipped = 0;
  let drafted = 0;
  for (const p of bundle.posts) {
    const slug = slugify(p.slug || p.title).slice(0, 120);
    if (!p.title || !SLUG_RE.test(slug) || RESERVED.has(slug) || existing.has(slug) || (p.wpId && existingWp.has(p.wpId))) {
      skipped++;
      continue;
    }
    const contentHtml = sanitizePostHtml(p.contentHtml ?? "");
    const lang = p.lang === "es" ? "es" : "en";
    const focusKeyword = parseKeywords(p.focusKeyword).join(", ") || null;
    const input = { title: p.title, slug, contentHtml, excerpt: p.excerpt ?? "", seoTitle: p.seoTitle, seoDescription: p.seoDescription, focusKeyword, lang } as const;
    const { score } = await scoreContent(null, input);
    let status: "draft" | "pending" | "published" = p.status === "published" || p.status === "publish" ? "published" : p.status === "pending" ? "pending" : "draft";
    // The Rank Math rule applies to imports too: low-scoring posts arrive as drafts.
    if (status === "published" && p.type === "post" && settings.seoEnforce && score < settings.seoMinScore) {
      status = "draft";
      drafted++;
    }
    const [row] = await db
      .insert(posts)
      .values({
        ...input,
        wpId: bundle.source === "wxr" ? p.wpId : undefined,
        type: p.type === "page" ? "page" : "post",
        status,
        featuredImage: p.featuredImage && isSafeImagePath(p.featuredImage) ? p.featuredImage : null,
        seoScore: score,
        authorId: session.user.id,
        editedAt: new Date(),
        publishedAt: status === "published" ? (p.publishedAt ? new Date(p.publishedAt) : new Date()) : null,
      })
      .returning({ id: posts.id });
    existing.add(slug);
    const cIds = [...new Set(p.categories.map((s) => catIds.get(slugify(s))).filter((n): n is number => !!n))];
    const tIds = [...new Set(p.tags.map((s) => tagIds.get(slugify(s))).filter((n): n is number => !!n))];
    if (cIds.length) await db.insert(postCategories).values(cIds.map((categoryId) => ({ postId: row.id, categoryId }))).onConflictDoNothing();
    if (tIds.length) await db.insert(postTags).values(tIds.map((tagId) => ({ postId: row.id, tagId }))).onConflictDoNothing();
    added++;
  }

  let redirectCount = 0;
  for (const r of bundle.redirects) {
    const source = normalizeSource(r.source ?? "");
    if (source === "/" || (r.code !== 410 && !validDestination(r.destination ?? ""))) continue;
    const res = await db
      .insert(redirects)
      .values({ source, destination: r.destination ?? "", code: [301, 302, 307, 308, 410].includes(r.code) ? r.code : 301, enabled: r.enabled !== false, note: r.note ?? "" })
      .onConflictDoNothing()
      .returning({ id: redirects.id });
    redirectCount += res.length;
  }

  updateTag(CONTENT_TAG);
  updateTag(REDIRECTS_TAG);
  redirect(`/admin/tools/import?added=${added}&skipped=${skipped}&drafted=${drafted}&redirects=${redirectCount}`);
}
