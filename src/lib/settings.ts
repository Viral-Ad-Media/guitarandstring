import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { db } from "@/db";
import { settings } from "@/db/schema";
import { site } from "./site";

export const SETTINGS_TAG = "settings";

export type SiteSettings = {
  blogname: string;
  blogdescription: string;
  /** Posts need at least this Rank Math score to be published. */
  seoMinScore: number;
  /** When false, a low score only warns. */
  seoEnforce: boolean;
  postsPerPage: number;
};

export const DEFAULT_SETTINGS: SiteSettings = {
  blogname: site.name,
  blogdescription: site.description,
  seoMinScore: 80,
  seoEnforce: true,
  postsPerPage: 20,
};

export function parseSettings(rows: { key: string; value: string }[]): SiteSettings {
  const map = new Map(rows.map((r) => [r.key, r.value]));
  const num = (k: string, d: number, lo: number, hi: number) => {
    const n = Number(map.get(k));
    return Number.isFinite(n) && map.has(k) ? Math.min(hi, Math.max(lo, Math.round(n))) : d;
  };
  return {
    blogname: map.get("blogname") || DEFAULT_SETTINGS.blogname,
    blogdescription: map.get("blogdescription") ?? DEFAULT_SETTINGS.blogdescription,
    seoMinScore: num("seo_min_score", DEFAULT_SETTINGS.seoMinScore, 0, 100),
    seoEnforce: map.has("seo_enforce") ? map.get("seo_enforce") === "1" : DEFAULT_SETTINGS.seoEnforce,
    postsPerPage: num("posts_per_page", DEFAULT_SETTINGS.postsPerPage, 5, 200),
  };
}

/** Uncached read, for /admin and server actions. */
export async function readSettings(): Promise<SiteSettings> {
  return parseSettings(await db.select().from(settings));
}

/** Cached read for the public site. */
export async function getSiteSettings(): Promise<SiteSettings> {
  "use cache";
  cacheTag(SETTINGS_TAG);
  cacheLife("hours");
  return parseSettings(await db.select().from(settings));
}
