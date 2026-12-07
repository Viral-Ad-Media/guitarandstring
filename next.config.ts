import type { NextConfig } from "next";
import { legacySitemapSources, legacySlugs } from "./src/lib/legacy-urls";
import { site } from "./src/lib/site";

/**
 * Rules from the dashboard's redirect manager, read once per build so they answer with a real
 * HTTP 301/302 at the edge. Rules added after a deploy work straight away too: the site checks
 * them whenever a URL would otherwise 404 (src/lib/redirect-rules.ts).
 */
async function managedRedirects() {
  const url = process.env.DATABASE_URL;
  if (!url) return [];
  const { Pool } = await import("pg");
  const pool = new Pool({ connectionString: url, max: 1 });
  try {
    const { rows } = await pool.query<{ source: string; destination: string; code: number }>(
      "select source, destination, code from redirects where enabled and code <> 410",
    );
    return rows
      .filter((r) => /^\/[a-z0-9/._~%-]*$/i.test(r.source) && r.destination)
      .map((r) => ({
        source: r.source,
        destination: r.destination,
        ...(r.code === 301 || r.code === 308 ? { permanent: true } : { permanent: false }),
      }));
  } catch {
    return []; // table not created yet, or the database is unreachable during this build
  } finally {
    await pool.end().catch(() => {});
  }
}

const nextConfig: NextConfig = {
  cacheComponents: true,
  experimental: {
    // Media uploads (up to 4 MB after in-browser resizing) and import files go through Server
    // Actions. Vercel caps a request body at 4.5 MB, so this matches it.
    serverActions: { bodySizeLimit: "4.5mb" },
  },
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async redirects() {
    return [
      // WordPress date permalinks: /2023/01/13/slug/ -> /slug
      { source: "/:y(\\d{4})/:m(\\d{2})/:d(\\d{2})/:slug", destination: "/:slug", permanent: true },
      { source: "/category/:slug", destination: "/:slug", permanent: true },
      { source: "/wp-content/uploads/:path*", destination: "/uploads/:path*", permanent: true },
      { source: "/feed", destination: "/blog", permanent: false },
      // Old WordPress / Rank Math sitemaps all point at the one sitemap this site serves.
      ...legacySitemapSources.map((source) => ({ source, destination: "/sitemap.xml", permanent: true })),
      // The vercel.app address serves the same pages as the real domain. Send readers and crawlers to
      // the real domain so only one copy gets indexed. Sign-in and the dashboard keep working there.
      {
        source: "/:path((?!admin|login|api|_next|media).*)",
        has: [{ type: "host" as const, value: "guitarandstring.vercel.app" }],
        destination: `${site.url}/:path`,
        permanent: true,
      },
      ...Object.entries(legacySlugs).map(([from, to]) => ({ source: `/${from}`, destination: `/${to}`, permanent: true })),
      ...(await managedRedirects()),
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
        ],
      },
    ];
  },
};

export default nextConfig;
