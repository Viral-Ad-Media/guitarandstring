import "server-only";
import { and, eq, isNotNull, ne } from "drizzle-orm";
import { db } from "@/db";
import { posts } from "@/db/schema";
import { site } from "@/lib/site";
import { analyze, parseKeywords, type SeoInput } from "./analyzer";

/** Primary focus keywords used by other posts and pages (for Rank Math's "keyword not used before" test). */
export async function otherFocusKeywords(excludeId: number | null) {
  const rows = await db
    .select({ id: posts.id, focusKeyword: posts.focusKeyword })
    .from(posts)
    .where(and(isNotNull(posts.focusKeyword), ne(posts.status, "trash")));
  return rows.filter((r) => r.id !== excludeId).map((r) => parseKeywords(r.focusKeyword)[0]).filter(Boolean);
}

export async function scoreContent(id: number | null, input: Omit<SeoInput, "siteUrl" | "otherKeywords">) {
  return analyze({ ...input, siteUrl: site.url, otherKeywords: await otherFocusKeywords(id) });
}

/** Recompute and store the score of every post and page. Returns how many rows changed. */
export async function recalculateAllScores() {
  const rows = await db.select().from(posts).where(ne(posts.status, "trash"));
  let changed = 0;
  for (const p of rows) {
    const others = rows.filter((o) => o.id !== p.id).map((o) => parseKeywords(o.focusKeyword)[0]).filter(Boolean);
    const { score } = analyze({ ...p, siteUrl: site.url, otherKeywords: others });
    if (score !== p.seoScore) {
      await db.update(posts).set({ seoScore: score, updatedAt: p.updatedAt }).where(eq(posts.id, p.id));
      changed++;
    }
  }
  return changed;
}
