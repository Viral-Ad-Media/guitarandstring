"use server";

import { eq, inArray } from "drizzle-orm";
import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { categories, postCategories, postTags, tags } from "@/db/schema";
import { CONTENT_TAG } from "@/lib/content";
import { requireCap } from "@/lib/session";
import { slugify } from "@/lib/seo/analyzer";

type Taxonomy = "category" | "tag";

const table = (t: Taxonomy) => (t === "category" ? categories : tags);
const base = (t: Taxonomy) => (t === "category" ? "/admin/categories" : "/admin/tags");

function read(form: FormData) {
  const name = String(form.get("name") ?? "").trim();
  const slug = slugify(String(form.get("slug") ?? "").trim() || name);
  const description = String(form.get("description") ?? "").trim();
  return { name, slug, description };
}

function isUnique(e: unknown) {
  return String(e).includes("unique");
}

export async function addTerm(taxonomy: Taxonomy, form: FormData) {
  await requireCap("manage_categories");
  const v = read(form);
  if (!v.name || !v.slug) redirect(`${base(taxonomy)}?error=name`);
  try {
    await db.insert(table(taxonomy)).values(v);
  } catch (e) {
    if (isUnique(e)) redirect(`${base(taxonomy)}?error=exists`);
    throw e;
  }
  updateTag(CONTENT_TAG);
  redirect(`${base(taxonomy)}?message=added`);
}

export async function updateTerm(taxonomy: Taxonomy, id: number, form: FormData) {
  await requireCap("manage_categories");
  const v = read(form);
  if (!v.name || !v.slug) redirect(`${base(taxonomy)}/${id}?error=name`);
  try {
    const t = table(taxonomy);
    await db.update(t).set(v).where(eq(t.id, id));
  } catch (e) {
    if (isUnique(e)) redirect(`${base(taxonomy)}/${id}?error=exists`);
    throw e;
  }
  updateTag(CONTENT_TAG);
  redirect(`${base(taxonomy)}?message=updated`);
}

export async function deleteTerm(taxonomy: Taxonomy, id: number) {
  await requireCap("manage_categories");
  const t = table(taxonomy);
  await db.delete(t).where(eq(t.id, id));
  updateTag(CONTENT_TAG);
  redirect(`${base(taxonomy)}?message=deleted`);
}

/** Bulk actions on the Categories / Tags screens: delete, or merge the selected terms into one. */
export async function bulkTerms(taxonomy: Taxonomy, form: FormData) {
  await requireCap("manage_categories");
  const ids = form.getAll("term").map(Number).filter(Number.isInteger);
  const action = String(form.get("action") ?? "");
  const t = table(taxonomy);
  const link = taxonomy === "category" ? postCategories : postTags;
  const linkCol = taxonomy === "category" ? postCategories.categoryId : postTags.tagId;
  if (!ids.length || !action) redirect(base(taxonomy));
  if (action === "delete") {
    await db.delete(t).where(inArray(t.id, ids));
  } else if (action.startsWith("merge:")) {
    const target = Number(action.slice(6));
    const sources = ids.filter((i) => i !== target);
    if (!Number.isInteger(target) || !sources.length) redirect(`${base(taxonomy)}?error=merge`);
    const rows = await db.select({ postId: link.postId }).from(link).where(inArray(linkCol, sources));
    const postIds = [...new Set(rows.map((r) => r.postId))];
    if (postIds.length) {
      await db
        .insert(link)
        .values(postIds.map((postId) => (taxonomy === "category" ? { postId, categoryId: target } : { postId, tagId: target })) as never)
        .onConflictDoNothing();
    }
    await db.delete(t).where(inArray(t.id, sources));
  }
  updateTag(CONTENT_TAG);
  redirect(`${base(taxonomy)}?message=bulk`);
}
