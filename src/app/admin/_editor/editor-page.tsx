import { count, eq } from "drizzle-orm";
import { notFound, redirect } from "next/navigation";
import { db } from "@/db";
import { categories, postCategories, postRevisions, posts, postTags, tags, user } from "@/db/schema";
import { can } from "@/lib/roles";
import { requireCap } from "@/lib/session";
import { readSettings } from "@/lib/settings";
import { site } from "@/lib/site";
import { otherFocusKeywords } from "@/lib/seo/server";
import { listMedia } from "../_components/media-data";
import { BlockEditor, type EditorPost } from "./editor";

/** Loads everything the block editor needs. `id` null means a new post or page. */
export async function EditorPage({ type, id }: { type: "post" | "page"; id: number | null }) {
  const session = await requireCap(type === "page" ? "edit_pages" : "edit_posts");
  const settings = await readSettings();

  let post: EditorPost = {
    id: null, type, title: "", slug: "", status: "draft", lang: "en", excerpt: "", contentHtml: "", featuredImage: null,
    seoTitle: null, seoDescription: null, focusKeyword: null, updatedAt: null, publishedAt: null, authorName: session.user.name,
  };
  let selectedCategoryIds: number[] = [];
  let postTagNames: string[] = [];
  let revisionCount = 0;

  if (id != null) {
    const [row] = await db.select({ p: posts, authorName: user.name }).from(posts).leftJoin(user, eq(user.id, posts.authorId)).where(eq(posts.id, id));
    if (!row) notFound();
    const p = row.p;
    if (p.type !== type) redirect(`/admin/${p.type}s/${p.id}`);
    if (p.authorId !== session.user.id && !can(session.role, "edit_others_posts")) redirect("/admin?error=forbidden");
    post = {
      id: p.id, type: p.type, title: p.title, slug: p.slug, status: p.status, lang: p.lang, excerpt: p.excerpt, contentHtml: p.contentHtml,
      featuredImage: p.featuredImage, seoTitle: p.seoTitle, seoDescription: p.seoDescription, focusKeyword: p.focusKeyword,
      updatedAt: p.updatedAt.toISOString(), publishedAt: p.publishedAt?.toISOString() ?? null, authorName: row.authorName,
    };
    selectedCategoryIds = (await db.select({ id: postCategories.categoryId }).from(postCategories).where(eq(postCategories.postId, id))).map((r) => r.id);
    postTagNames = (await db.select({ name: tags.name }).from(postTags).innerJoin(tags, eq(tags.id, postTags.tagId)).where(eq(postTags.postId, id))).map((r) => r.name);
    [{ n: revisionCount }] = await db.select({ n: count() }).from(postRevisions).where(eq(postRevisions.postId, id));
  }

  const allCategories = await db.select().from(categories).orderBy(categories.name);
  const allTags = (await db.select({ name: tags.name }).from(tags).orderBy(tags.name)).map((t) => t.name);
  const library = await listMedia(can(session.role, "edit_others_posts") ? undefined : session.user.id);

  return (
    <BlockEditor
      post={post}
      categories={allCategories}
      selectedCategoryIds={selectedCategoryIds}
      tags={postTagNames}
      allTags={allTags}
      library={library}
      minScore={settings.seoMinScore}
      enforce={settings.seoEnforce}
      canPublish={can(session.role, "publish_posts")}
      siteUrl={site.url}
      otherKeywords={await otherFocusKeywords(id)}
      revisions={revisionCount}
    />
  );
}
