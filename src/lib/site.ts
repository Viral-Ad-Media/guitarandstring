/**
 * The address search engines should index: every canonical URL, the sitemap and robots.txt use it.
 * Vercel serves www.guitarandstring.com and 308-redirects the bare domain to it, so www is the
 * default. Set NEXT_PUBLIC_SITE_URL only if the primary domain changes in Vercel.
 */
const PRODUCTION_URL = "https://www.guitarandstring.com";

function siteUrl() {
  const raw = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (!raw) return PRODUCTION_URL;
  try {
    const u = new URL(raw);
    // A *.vercel.app address is never the public site: it would put the deployment URL in the sitemap.
    if (u.hostname.endsWith(".vercel.app")) return PRODUCTION_URL;
    return u.origin;
  } catch {
    return PRODUCTION_URL;
  }
}

export const site = {
  name: "Guitar and String",
  url: siteUrl(),
  description:
    "Guitar gear guides, string advice and how-tos for players of every level.",
  logo: "/uploads/2023/01/guitarandstring.png",
  /** Default link-preview image (Facebook, X, Slack, iMessage…). Source: scripts/brand/og.html. */
  shareImage: {
    url: "/og-default.png",
    width: 1200,
    height: 630,
    alt: "Guitar and String: gear guides and how-tos for guitar players",
  },
  nav: [
    { href: "/acoustic", label: "Acoustic" },
    { href: "/electric", label: "Electric" },
    { href: "/reviews", label: "Reviews" },
    { href: "/blog", label: "Blog" },
    { href: "/spanish", label: "Español" },
  ],
} as const;

/** The string-care how-tos, in the order a new player should read them. */
export const stringCareSlugs = [
  "how-to-change-guitar-strings-beginners",
  "how-to-change-guitar-strings",
  "how-to-choose-guitar-string-gauge",
  "coated-vs-uncoated-guitar-strings",
];
