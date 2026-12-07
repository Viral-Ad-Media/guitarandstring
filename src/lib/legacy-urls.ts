/**
 * Old WordPress URLs and where they live now. Shared by next.config.ts (which turns them into
 * 301/308 redirects) and the sitemap (which must never list a URL that redirects).
 * Keep this file free of imports so next.config.ts can load it.
 */

/** WordPress slugs that moved to a new slug. */
export const legacySlugs: Record<string, string> = {
  "best-guitar-amps-2023": "best-guitar-amps-2026",
  "best-electric-guitars-2023": "best-electric-guitars-2026",
  "best-acoustic-guitars-2023": "best-acoustic-guitars-2026",
  "best-capo-for-guitar-2023": "best-capo-for-guitar-2026",
  "electric-guitar-strings-2023": "electric-guitar-strings-2026",
  "guitar-wireless-systems-2023": "guitar-wireless-systems-202",
  "best-acoustic-bass-guitar": "best-acoustic-bass-guitars",
  "best-acoustic-guitar-strings-for-beginners": "best-acoustic-guitar-strings-2026",
  "mejores-guitarras-acusticas-2023": "mejores-guitarras-acusticas-2026",
};

/**
 * Sitemap URLs the WordPress site published (Rank Math, Yoast, WordPress core and Jetpack), all
 * pointed at the one sitemap this site serves. Search engines still request them, so each answers
 * with a single permanent redirect instead of a 404.
 */
export const legacySitemapSources = [
  // Rank Math / Yoast index: sitemap_index.xml (and the sitemap-index.xml spelling)
  "/sitemap_index.xml",
  "/sitemap-index.xml",
  // Anything ending "-sitemap*.xml": post-sitemap.xml, page-sitemap2.xml, post_tag-sitemap.xml,
  // wp-sitemap.xml (WordPress core), image-sitemap-1.xml and news-sitemap.xml (Jetpack)
  "/:file([a-z0-9_-]+-sitemap[a-z0-9_-]*\\.xml)",
  // "sitemap-*.xml": Jetpack's sitemap-1.xml and sitemap-index-1.xml. Never matches /sitemap.xml itself.
  "/:file(sitemap-[a-z0-9_-]+\\.xml)",
  // XSL stylesheets the old sitemaps referenced: main-sitemap.xsl, wp-sitemap-index.xsl, sitemap.xsl
  "/:file([a-z0-9_-]*sitemap[a-z0-9_-]*\\.xsl)",
];
