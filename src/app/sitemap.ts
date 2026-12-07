import type { MetadataRoute } from "next";
import { getAllPublicSlugs } from "@/lib/content";
import { getRedirectSources } from "@/lib/redirect-rules";
import { legacySlugs } from "@/lib/legacy-urls";
import { site } from "@/lib/site";

/**
 * Every URL here is final: on the production domain (src/lib/site.ts) and never the source of a
 * redirect, so search engines don't spend crawls on URLs that bounce somewhere else.
 */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [{ posts, categories }, managed] = await Promise.all([getAllPublicSlugs(), getRedirectSources()]);
  const redirecting = new Set([...Object.keys(legacySlugs).map((s) => `/${s}`), ...managed]);
  const final = (slug: string) => !redirecting.has(`/${slug.toLowerCase()}`);

  const newest = posts.reduce<Date | undefined>((d, p) => (!d || p.updatedAt > d ? p.updatedAt : d), undefined);
  return [
    { url: `${site.url}/`, lastModified: newest },
    { url: `${site.url}/blog`, lastModified: newest },
    ...posts.filter((p) => final(p.slug)).map((p) => ({ url: `${site.url}/${p.slug}`, lastModified: p.updatedAt })),
    ...categories.filter((c) => final(c.slug)).map((c) => ({ url: `${site.url}/${c.slug}` })),
  ];
}
