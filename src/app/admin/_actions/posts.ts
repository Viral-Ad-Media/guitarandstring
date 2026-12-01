"use server";

import { and, eq, inArray } from "drizzle-orm";
import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { postCategories, postRevisions, posts, postTags, tags } from "@/db/schema";
import { CONTENT_TAG } from "@/lib/content";
import { isSafeImagePath, sanitizePostHtml } from "@/lib/sanitize";
import { can } from "@/lib/roles";
import { requireAdmin, requireCap } from "@/lib/session";
import { readSettings } from "@/lib/settings";
import { parseKeywords, slugify } from "@/lib/seo/analyzer";
import { recalculateAllScores, scoreContent } from "@/lib/seo/server";
import { refreshToc } from "@/lib/toc";

const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const RESERVED = new Set(["admin", "login", "api", "blog", "uploads", "media", "sitemap.xml", "robots.txt"]);

export type PostInput = {
  id: number | null;
  type: "post" | "page";
  title: string;
  slug: string;
  status: "draft" | "pending" | "published";
  lang: "en" | "es";
  excerpt: string;
  contentHtml: string;
  featuredImage: string | null;
  seoTitle: string;
  seoDescription: string;
  focusKeyword: string;
  categoryIds: number[];
  tags: string[];
};

export type SaveResult =
  | { ok: true; id: number; slug: string; status: "draft" | "pending" | "published"; score: number; contentHtml: string }
  | { ok: false; error: string; score?: number; failing?: string[] };

export async function savePost(input: PostInput): Promise<SaveResult> {
  const session = await requireAdmin();
  const settings = await readSettings();

  const title = input.title.trim();
  if (!title) return { ok: false, error: "Add a title before saving." };
  const slug = (input.slug.trim() || slugify(title)).slice(0, 120);
  if (!SLUG_RE.test(slug) || RESERVED.has(slug)) {
    return { ok: false, error: "The permalink must be lowercase words separated by dashes, and not a reserved path." };
  }
  const featuredImage = input.featuredImage?.trim() || null;
  if (featuredImage && !isSafeImagePath(featuredImage)) {
    return { ok: false, error: "The featured image must be a /uploads/…, /media/… or https URL." };
  }
  const type = input.type === "page" ? "page" : "post";
  let status: "draft" | "pending" | "published" =
    input.status === "published" ? "published" : input.status === "pending" ? "pending" : "draft";
  if (type === "page" && !can(session.role, "edit_pages")) return { ok: false, error: "Your role can't edit pages." };
  // Contributors can't publish: their "Publish" becomes "Submit for Review".
  if (status === "published" && !can(session.role, "publish_posts")) status = "pending";
  if (input.id != null) {
    const [owner] = await db.select({ authorId: posts.authorId, status: posts.status }).from(posts).where(eq(posts.id, input.id));
    if (owner && owner.authorId !== session.user.id && !can(session.role, "edit_others_posts")) {
      return { ok: false, error: "You can only edit your own posts." };
    }
    if (owner?.status === "published" && !can(session.role, "publish_posts")) {
      return { ok: false, error: "This post is published. Ask an editor to change it." };
    }
  }
  const lang = input.lang === "es" ? "es" : "en";
  const focusKeyword = parseKeywords(input.focusKeyword).join(", ") || null;
  const contentHtml = sanitizePostHtml(refreshToc(input.contentHtml, lang));
  const seoTitle = input.seoTitle.trim() || null;
  const seoDescription = input.seoDescription.trim() || null;
  const excerpt = input.excerpt.trim();

  const seo = await scoreContent(input.id, { title, seoTitle, seoDescription, excerpt, slug, contentHtml, focusKeyword, lang });

  // Rank Math gate: a post can only go live with a high enough score.
  if (status === "published" && type === "post" && settings.seoEnforce && seo.score < settings.seoMinScore) {
    return {
      ok: false,
      score: seo.score,
      error: `This post scores ${seo.score}/100. Posts need ${settings.seoMinScore}+ to be published. Fix the items below or save it as a draft.`,
      failing: seo.tests.filter((t) => t.status !== "ok").map((t) => t.message),
    };
  }

  const values = {
    title, slug, status, lang, type, excerpt, contentHtml, featuredImage, seoTitle, seoDescription, focusKeyword,
    seoScore: seo.score,
    editedAt: new Date(),
  } as const;

  let id = input.id;
  try {
    id = await db.transaction(async (tx) => {
      let postId: number;
      if (input.id == null) {
        const [row] = await tx
          .insert(posts)
          .values({ ...values, authorId: session.user.id, publishedAt: status === "published" ? new Date() : null })
          .returning({ id: posts.id });
        postId = row.id;
      } else {
        const [existing] = await tx.select().from(posts).where(eq(posts.id, input.id));
        if (!existing) throw new Error("NOT_FOUND");
        postId = existing.id;
        const changed =
          existing.title !== title ||
          existing.contentHtml !== contentHtml ||
          existing.excerpt !== excerpt ||
          existing.seoTitle !== seoTitle ||
          existing.seoDescription !== seoDescription ||
          existing.focusKeyword !== focusKeyword;
        if (changed) {
          await tx.insert(postRevisions).values({
            postId,
            title: existing.title,
            excerpt: existing.excerpt,
            contentHtml: existing.contentHtml,
            seoTitle: existing.seoTitle,
            seoDescription: existing.seoDescription,
            focusKeyword: existing.focusKeyword,
            authorId: existing.authorId,
            note: "Before an edit in the admin",
          });
        }
        await tx
          .update(posts)
          .set({
            ...values,
            publishedAt: status === "published" && !existing.publishedAt ? new Date() : existing.publishedAt,
          })
          .where(eq(posts.id, postId));
      }

      await tx.delete(postCategories).where(eq(postCategories.postId, postId));
      const categoryIds = [...new Set(input.categoryIds.filter(Number.isInteger))];
      if (categoryIds.length) await tx.insert(postCategories).values(categoryIds.map((categoryId) => ({ postId, categoryId })));

      await tx.delete(postTags).where(eq(postTags.postId, postId));
      const tagNames = [...new Map(input.tags.map((t) => t.trim()).filter(Boolean).map((t) => [slugify(t), t])).entries()].filter(([s]) => s);
      if (tagNames.length) {
        await tx
          .insert(tags)
          .values(tagNames.map(([s, name]) => ({ slug: s, name })))
          .onConflictDoNothing({ target: tags.slug });
        const rows = await tx.select({ id: tags.id }).from(tags).where(inArray(tags.slug, tagNames.map(([s]) => s)));
        await tx.insert(postTags).values(rows.map((r) => ({ postId, tagId: r.id })));
      }
      return postId;
    });
  } catch (e) {
    if (String(e).includes("NOT_FOUND")) return { ok: false, error: "This post no longer exists." };
    if (String(e).includes("posts_slug_unique")) return { ok: false, error: "Another post or page already uses that permalink." };
    throw e;
  }

  updateTag(CONTENT_TAG);
  return { ok: true, id: id!, slug, status, score: seo.score, contentHtml };
}

/** Ids the current user may change: everything for editors, only their own posts otherwise. */
async function allowedIds(ids: number[]) {
  const session = await requireAdmin();
  if (!ids.length || can(session.role, "edit_others_posts")) return ids;
  const rows = await db.select({ id: posts.id, authorId: posts.authorId, status: posts.status }).from(posts).where(inArray(posts.id, ids));
  return rows
    .filter((r) => r.authorId === session.user.id && (r.status !== "published" || can(session.role, "publish_posts")))
    .map((r) => r.id);
}

async function setStatus(input: number[], status: "draft" | "trash") {
  const ids = await allowedIds(input);
  if (!ids.length) return;
  await db.update(posts).set({ status, editedAt: new Date() }).where(inArray(posts.id, ids));
  updateTag(CONTENT_TAG);
}

export async function trashPosts(ids: number[]) {
  await requireAdmin();
  await setStatus(ids, "trash");
}

/** Restored posts come back as drafts, like WordPress. */
export async function restorePosts(ids: number[]) {
  await requireAdmin();
  await setStatus(ids, "draft");
}

export async function deletePostsPermanently(input: number[]) {
  const ids = await allowedIds(input);
  if (!ids.length) return;
  await db.delete(posts).where(and(inArray(posts.id, ids), eq(posts.status, "trash")));
  updateTag(CONTENT_TAG);
}

export async function trashPostAndExit(id: number, type: "post" | "page") {
  await trashPosts([id]);
  redirect(type === "page" ? "/admin/pages?trashed=1" : "/admin/posts?trashed=1");
}

/** Bulk actions form on the posts and pages lists. */
export async function bulkPostAction(form: FormData) {
  await requireAdmin();
  const action = String(form.get("action") ?? "");
  const ids = form.getAll("post").map(Number).filter(Number.isInteger);
  const back = String(form.get("back") ?? "/admin/posts");
  if (action.startsWith("addcat:") || action.startsWith("rmcat:") || action === "addtags") {
    // Bulk edit, like WordPress: add or remove a category, or add tags, on every selected post.
    const allowed = await allowedIds(ids);
    if (allowed.length && action === "addtags") {
      const names = String(form.get("bulk_tags") ?? "").split(",").map((t) => t.trim()).filter(Boolean);
      const vals = [...new Map(names.map((n) => [slugify(n), n])).entries()].filter(([s]) => s);
      if (vals.length) {
        await db.insert(tags).values(vals.map(([slug, name]) => ({ slug, name }))).onConflictDoNothing({ target: tags.slug });
        const tagRows = await db.select({ id: tags.id }).from(tags).where(inArray(tags.slug, vals.map(([s]) => s)));
        await db.insert(postTags).values(allowed.flatMap((postId) => tagRows.map((t) => ({ postId, tagId: t.id })))).onConflictDoNothing();
      }
    } else if (allowed.length) {
      const categoryId = Number(action.split(":")[1]);
      if (action.startsWith("addcat:")) {
        await db.insert(postCategories).values(allowed.map((postId) => ({ postId, categoryId }))).onConflictDoNothing();
      } else {
        await db.delete(postCategories).where(and(eq(postCategories.categoryId, categoryId), inArray(postCategories.postId, allowed)));
      }
    }
    updateTag(CONTENT_TAG);
  } else if (action === "trash") await trashPosts(ids);
  else if (action === "untrash") await restorePosts(ids);
  else if (action === "delete") await deletePostsPermanently(ids);
  redirect(back.startsWith("/admin") ? back : "/admin/posts");
}

/** Dashboard "Quick Draft" widget. */
export async function quickDraft(form: FormData) {
  const session = await requireAdmin();
  const title = String(form.get("post_title") ?? "").trim() || "(no title)";
  const content = String(form.get("content") ?? "").trim();
  const html = content
    .split(/\n{2,}/)
    .map((p) => `<p>${p.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\n/g, "<br>")}</p>`)
    .join("");
  await db.insert(posts).values({
    title,
    slug: `${slugify(title) || "draft"}-${Date.now().toString(36)}`,
    status: "draft",
    contentHtml: sanitizePostHtml(html),
    authorId: session.user.id,
    editedAt: new Date(),
  });
  redirect("/admin?drafted=1");
}

export async function recalculateScores() {
  await requireCap("edit_others_posts");
  const changed = await recalculateAllScores();
  updateTag(CONTENT_TAG);
  redirect(`/admin/seo?recalculated=${changed}`);
}

export async function restoreRevision(form: FormData) {
  const session = await requireAdmin();
  const revisionId = Number(form.get("revision"));
  const [rev] = await db.select().from(postRevisions).where(eq(postRevisions.id, revisionId));
  if (!rev || !(await allowedIds([rev.postId])).length) redirect("/admin/posts");
  const [current] = await db.select().from(posts).where(eq(posts.id, rev.postId));
  if (!current) redirect("/admin/posts");
  await db.transaction(async (tx) => {
    await tx.insert(postRevisions).values({
      postId: current.id,
      title: current.title,
      excerpt: current.excerpt,
      contentHtml: current.contentHtml,
      seoTitle: current.seoTitle,
      seoDescription: current.seoDescription,
      focusKeyword: current.focusKeyword,
      authorId: session.user.id,
      note: `Before restoring the revision from ${rev.createdAt.toISOString().slice(0, 16).replace("T", " ")}`,
    });
    const seo = await scoreContent(current.id, { ...current, ...rev, slug: current.slug, lang: current.lang });
    // A restored revision that scores too low goes back to draft rather than live.
    const settings = await readSettings();
    const tooLow = current.type === "post" && settings.seoEnforce && seo.score < settings.seoMinScore;
    await tx
      .update(posts)
      .set({
        title: rev.title,
        excerpt: rev.excerpt,
        contentHtml: rev.contentHtml,
        seoTitle: rev.seoTitle,
        seoDescription: rev.seoDescription,
        focusKeyword: rev.focusKeyword,
        seoScore: seo.score,
        status: tooLow && current.status === "published" ? "draft" : current.status,
        editedAt: new Date(),
      })
      .where(eq(posts.id, current.id));
  });
  updateTag(CONTENT_TAG);
  redirect(`/admin/posts/${current.id}?restored=1`);
}
