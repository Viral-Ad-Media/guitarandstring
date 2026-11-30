/**
 * Rank Math style content analysis.
 *
 * Mirrors the tests and weights of Rank Math's free SEO analyzer (Basic SEO, Additional, Title
 * Readability and Content Readability), so a score here reads like the score editors know from
 * WordPress. Pure TypeScript with no DOM, so the editor (live) and the server (on save, in the
 * seed and in `pnpm seo:audit`) compute the exact same number.
 *
 * Extra rules from the team's n8n content workflow are applied where Rank Math is silent:
 * paragraphs of at most 120 words, no H1 inside the content, a second focus keyword that should
 * appear in the content and a subheading, SEO title up to 60 characters and meta description up
 * to 160.
 */

export type TestStatus = "ok" | "warn" | "fail";
export type TestGroup = "basic" | "additional" | "title" | "readability";

export type SeoTest = {
  id: string;
  group: TestGroup;
  status: TestStatus;
  message: string;
  weight: number;
  earned: number;
};

export type SeoInput = {
  title: string;
  /** Rank Math "SEO title". Falls back to the post title. */
  seoTitle?: string | null;
  /** Meta description. Falls back to the excerpt. */
  seoDescription?: string | null;
  excerpt?: string | null;
  slug: string;
  contentHtml: string;
  /** Comma-separated focus keywords; the first is the primary. */
  focusKeyword?: string | null;
  siteUrl: string;
  lang?: "en" | "es";
  /** Primary focus keywords already used by other posts (for the "not used before" test). */
  otherKeywords?: string[];
};

export type SecondaryCheck = { keyword: string; count: number; inContent: boolean; inSubheading: boolean };

export type SeoResult = {
  score: number;
  tests: SeoTest[];
  keywords: string[];
  secondary: SecondaryCheck[];
  stats: {
    words: number;
    keywordCount: number;
    density: number;
    longestParagraph: number;
    images: number;
    internalLinks: number;
    externalLinks: number;
    externalFollowLinks: number;
    seoTitleLength: number;
    descriptionLength: number;
    permalinkLength: number;
  };
  /** Content guidance (not part of Rank Math's score). */
  notices: string[];
};

/** Rank Math's default test weights. They add up to 101; the score is scaled to 100. */
export const WEIGHTS = {
  keywordInTitle: 36,
  keywordInMetaDescription: 2,
  keywordInPermalink: 5,
  keywordIn10Percent: 3,
  keywordInContent: 3,
  lengthContent: 8,
  keywordInSubheadings: 3,
  keywordInImageAlt: 2,
  keywordDensity: 6,
  lengthPermalink: 3,
  linksHasExternals: 4,
  linksNotAllExternals: 2,
  linksHasInternal: 5,
  keywordNotUsed: 2,
  titleStartWithKeyword: 3,
  titleSentiment: 1,
  titleHasPowerWords: 1,
  titleHasNumber: 1,
  contentHasTOC: 2,
  contentHasShortParagraphs: 3,
  contentHasAssets: 6,
} as const;

type TestId = keyof typeof WEIGHTS;

const TOTAL_WEIGHT = Object.values(WEIGHTS).reduce((a, b) => a + b, 0);

export const SEO_TITLE_MAX = 60;
export const DESCRIPTION_MAX = 160;
export const DESCRIPTION_MIN = 120;
export const PERMALINK_MAX = 75;
export const PARAGRAPH_MAX_WORDS = 120;

const POWER_WORDS = new Set(
  (
    // English (from Rank Math's list, abridged)
    "amazing,awesome,best,brilliant,breathtaking,complete,proven,essential,expert,easy,effortless,exclusive,"
    + "fast,free,guaranteed,genius,great,honest,incredible,instant,insider,top,ultimate,unbeatable,"
    + "powerful,premium,quick,remarkable,reliable,secret,simple,smart,stunning,superb,surprising,"
    + "tested,trusted,unique,valuable,vital,wonderful,perfect,definitive,beginner,beginners,step-by-step,"
    + "tips,hacks,mistakes,avoid,must-have,affordable,budget,cheap,pro,professional,favorite,favourite,"
    + "top-rated,reviewed,review,guide,ultimate,new,now,quickly,easily,instantly,"
    // Spanish
    + "mejor,mejores,increíble,increibles,fácil,facil,rápido,rapido,guía,guia,completa,completo,definitiva,"
    + "gratis,secreto,expertos,experto,perfecto,perfecta,imprescindible,económico,economico,barato,"
    + "probado,consejos,trucos,principiantes,top,nuevo,nueva"
  ).split(","),
);

const POSITIVE_WORDS = new Set(
  (
    "best,great,good,easy,love,perfect,top,amazing,awesome,favorite,favourite,brilliant,excellent,"
    + "better,ideal,smart,simple,reliable,trusted,affordable,fun,happy,improve,win,winning,proven,"
    + "mejor,mejores,buena,bueno,buenas,buenos,fácil,facil,ideal,perfecto,perfecta,excelente,increíble,"
    + "favorito,favorita,divertido,económico,economico"
  ).split(","),
);
const NEGATIVE_WORDS = new Set(
  (
    "worst,bad,avoid,mistake,mistakes,never,stop,problem,problems,fail,wrong,terrible,ugly,"
    + "dangerous,warning,cheap,broken,ruin,ruins,hate,"
    + "peor,peores,malo,mala,evita,evitar,errores,error,nunca,problema,problemas"
  ).split(","),
);

// ---------- text helpers ----------

const ENTITIES: Record<string, string> = {
  nbsp: " ", amp: "&", quot: '"', apos: "'", lt: "<", gt: ">", rsquo: "'", lsquo: "'",
  rdquo: '"', ldquo: '"', ndash: "-", mdash: "-", hellip: "...",
};

export function decodeEntities(s: string): string {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(parseInt(d, 10)))
    .replace(/&([a-z]+);/gi, (m, n) => ENTITIES[n.toLowerCase()] ?? m);
}

export function htmlToText(html: string): string {
  return decodeEntities(
    html
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/<(script|style|noscript)\b[\s\S]*?<\/\1>/gi, " ")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/[’‘]/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

/** Lowercase and strip accents so "acústica" matches "acustica". */
export function normalize(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[’‘]/g, "'")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

export function slugify(s: string): string {
  return normalize(s)
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

const WORD_RE = /[\p{L}\p{N}]+(?:['-][\p{L}\p{N}]+)*/gu;

export function countWords(text: string): number {
  return text.match(WORD_RE)?.length ?? 0;
}

function escapeRe(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Whole-phrase, case and accent insensitive occurrences of `keyword` in `text`. */
export function countKeyword(text: string, keyword: string): number {
  const k = normalize(keyword);
  if (!k) return 0;
  const pattern = k.split(" ").map(escapeRe).join("\\s+");
  const re = new RegExp(`(^|[^\\p{L}\\p{N}])${pattern}(?=$|[^\\p{L}\\p{N}])`, "gu");
  return normalize(text).match(re)?.length ?? 0;
}

function contains(text: string, keyword: string) {
  return countKeyword(text, keyword) > 0;
}

export function parseKeywords(value: string | null | undefined): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of (value ?? "").split(",")) {
    const k = raw.replace(/\s+/g, " ").trim();
    if (k && !seen.has(normalize(k))) {
      seen.add(normalize(k));
      out.push(k);
    }
  }
  return out;
}

type Link = { href: string; rel: string };

function extract(html: string) {
  const headings = [...html.matchAll(/<h([2-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi)].map((m) => htmlToText(m[2]));
  const paragraphs = [...html.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)].map((m) => countWords(htmlToText(m[1])));
  const imgs = [...html.matchAll(/<img\b[^>]*>/gi)].map((m) => {
    const alt = m[0].match(/\balt\s*=\s*("([^"]*)"|'([^']*)')/i);
    return decodeEntities(alt?.[2] ?? alt?.[3] ?? "");
  });
  const videos = (html.match(/<(video|iframe)\b/gi) ?? []).length;
  const links: Link[] = [...html.matchAll(/<a\b([^>]*)>/gi)].flatMap((m) => {
    const href = m[1].match(/\bhref\s*=\s*("([^"]*)"|'([^']*)')/i);
    if (!href) return [];
    const rel = m[1].match(/\brel\s*=\s*("([^"]*)"|'([^']*)')/i);
    return [{ href: href[2] ?? href[3] ?? "", rel: (rel?.[2] ?? rel?.[3] ?? "").toLowerCase() }];
  });
  const hasToc = /<nav\b[^>]*class\s*=\s*["'][^"']*\btoc\b/i.test(html) || /\b(ez-toc|rank-math-toc|wp-block-rank-math-toc-block)\b/i.test(html);
  const hasH1 = /<h1\b/i.test(html);
  return { headings, paragraphs, imgs, videos, links, hasToc, hasH1 };
}

function isInternal(href: string, siteHost: string) {
  if (href.startsWith("/") && !href.startsWith("//")) return true;
  if (href.startsWith("#")) return false;
  try {
    const host = new URL(href).hostname.replace(/^www\./, "");
    return host === siteHost;
  } catch {
    return false;
  }
}

function isExternal(href: string, siteHost: string) {
  return /^https?:\/\//i.test(href) && !isInternal(href, siteHost);
}

// ---------- the analysis ----------

export function analyze(input: SeoInput): SeoResult {
  const keywords = parseKeywords(input.focusKeyword);
  const kw = keywords[0] ?? "";
  const seoTitle = (input.seoTitle || input.title || "").trim();
  const description = (input.seoDescription || input.excerpt || "").trim();
  const text = htmlToText(input.contentHtml);
  const words = countWords(text);
  const x = extract(input.contentHtml);
  let siteHost = "";
  try {
    siteHost = new URL(input.siteUrl).hostname.replace(/^www\./, "");
  } catch {}
  const permalink = `${input.siteUrl.replace(/\/$/, "")}/${input.slug}`;
  const keywordCount = kw ? countKeyword(text, kw) : 0;
  const density = words > 0 ? Math.round((keywordCount / words) * 10000) / 100 : 0;
  const internal = x.links.filter((l) => isInternal(l.href, siteHost));
  const external = x.links.filter((l) => isExternal(l.href, siteHost));
  const externalFollow = external.filter((l) => !/\b(nofollow|sponsored|ugc)\b/.test(l.rel));
  const longestParagraph = x.paragraphs.length ? Math.max(...x.paragraphs) : 0;

  const tests: SeoTest[] = [];
  const add = (id: TestId, group: TestGroup, fraction: number, message: string) => {
    const weight = WEIGHTS[id];
    const earned = Math.round(weight * Math.max(0, Math.min(1, fraction)) * 100) / 100;
    tests.push({ id, group, status: fraction >= 1 ? "ok" : fraction > 0 ? "warn" : "fail", message, weight, earned });
  };
  const noKw = "Set a focus keyword for this content.";

  // ----- Basic SEO -----
  add("keywordInTitle", "basic", kw && contains(seoTitle, kw) ? 1 : 0,
    !kw ? noKw : contains(seoTitle, kw) ? "Hurray! You're using the focus keyword in the SEO title." : "Add the focus keyword to the SEO title.");
  add("keywordInMetaDescription", "basic", kw && contains(description, kw) ? 1 : 0,
    !kw ? noKw : contains(description, kw) ? "Focus keyword used inside the SEO meta description." : "Add the focus keyword to your SEO meta description.");
  const inSlug = kw && slugify(input.slug).includes(slugify(kw));
  add("keywordInPermalink", "basic", inSlug ? 1 : 0,
    !kw ? noKw : inSlug ? "Focus keyword used in the URL." : "Use the focus keyword in the URL (slug).");
  const first10 = text.slice(0, Math.max(1, Math.ceil(text.length * 0.1)));
  const inIntro = kw && contains(first10, kw);
  add("keywordIn10Percent", "basic", inIntro ? 1 : 0,
    !kw ? noKw : inIntro ? "Focus keyword appears in the first 10% of the content." : "Use the focus keyword near the beginning of your content (first 10%).");
  add("keywordInContent", "basic", keywordCount > 0 ? 1 : 0,
    !kw ? noKw : keywordCount > 0 ? "Focus keyword found in the content." : "Focus keyword doesn't appear in the content.");
  const lengthFraction = words >= 2500 ? 1 : words >= 2000 ? 0.7 : words >= 1500 ? 0.6 : words >= 1000 ? 0.4 : words >= 600 ? 0.2 : 0;
  add("lengthContent", "basic", lengthFraction,
    lengthFraction >= 1
      ? `Content is ${words} words long. Good job!`
      : `Content is ${words} words long. Consider using at least 600 words; 2,500+ earns the full points.`);

  // ----- Additional -----
  const inSub = kw && x.headings.some((h) => contains(h, kw));
  add("keywordInSubheadings", "additional", inSub ? 1 : 0,
    !kw ? noKw : inSub ? "Focus keyword found in the subheading(s)." : "Use the focus keyword in at least one H2, H3 or H4 subheading.");
  const inAlt = kw && x.imgs.some((alt) => contains(alt, kw));
  add("keywordInImageAlt", "additional", inAlt ? 1 : 0,
    !kw ? noKw : inAlt ? "Focus keyword found in image alt attribute(s)." : "Add an image with your focus keyword as its alt text.");
  const densityFraction = !kw ? 0 : density > 2.5 ? 0 : density >= 1 ? 1 : density >= 0.76 ? 2 / 3 : density >= 0.5 ? 1 / 3 : 0;
  add("keywordDensity", "additional", densityFraction,
    !kw
      ? noKw
      : density > 2.5
        ? `Keyword density is ${density}%, which is too high (keyword stuffing). Aim for 1-2.5%.`
        : `Keyword density is ${density}%. The focus keyword appears ${keywordCount} time${keywordCount === 1 ? "" : "s"}.${densityFraction < 1 ? " Aim for around 1-2.5%." : ""}`);
  add("lengthPermalink", "additional", permalink.length <= PERMALINK_MAX ? 1 : 0,
    `URL is ${permalink.length} characters long.${permalink.length > PERMALINK_MAX ? ` Keep it under ${PERMALINK_MAX}.` : " Kudos!"}`);
  add("linksHasExternals", "additional", external.length > 0 ? 1 : 0,
    external.length > 0 ? "You're linking to external resources." : "Link out to an external resource.");
  add("linksNotAllExternals", "additional", externalFollow.length > 0 ? 1 : 0,
    externalFollow.length > 0 ? "At least one external link is DoFollow." : "Add a DoFollow external link (without rel=\"nofollow\").");
  add("linksHasInternal", "additional", internal.length > 0 ? 1 : 0,
    internal.length > 0 ? "You are linking to other resources on your website." : "Add internal links to other posts or pages on this site.");
  const used = kw && (input.otherKeywords ?? []).some((o) => normalize(o) === normalize(kw));
  add("keywordNotUsed", "additional", kw && !used ? 1 : 0,
    !kw ? noKw : used ? "You've already used this focus keyword on another post." : "You haven't used this focus keyword before.");

  // ----- Title readability -----
  const pos = kw ? normalize(seoTitle).indexOf(normalize(kw)) : -1;
  const starts = pos > -1 && pos <= normalize(seoTitle).length / 2;
  add("titleStartWithKeyword", "title", starts ? 1 : 0,
    !kw ? noKw : starts ? "Focus keyword used at the beginning of the SEO title." : "Use the focus keyword near the beginning of the SEO title.");
  const titleWords = normalize(seoTitle).match(/[a-z0-9]+(?:-[a-z0-9]+)*/g) ?? [];
  const sentiment = titleWords.some((w) => POSITIVE_WORDS.has(w) || NEGATIVE_WORDS.has(w));
  add("titleSentiment", "title", sentiment ? 1 : 0,
    sentiment ? "Your title has a positive or negative sentiment." : "Your title doesn't contain a positive or negative sentiment word.");
  const power = titleWords.some((w) => POWER_WORDS.has(w));
  add("titleHasPowerWords", "title", power ? 1 : 0,
    power ? "Your title contains a power word." : "Your title doesn't contain a power word. Add at least one.");
  const hasNumber = /\d/.test(seoTitle);
  add("titleHasNumber", "title", hasNumber ? 1 : 0,
    hasNumber ? "You are using a number in your SEO title." : "Your SEO title doesn't contain a number.");

  // ----- Content readability -----
  add("contentHasTOC", "readability", x.hasToc ? 1 : 0,
    x.hasToc ? "You seem to be using a Table of Contents to break down your text." : "Add a Table of Contents block to break down your text.");
  add("contentHasShortParagraphs", "readability", longestParagraph <= PARAGRAPH_MAX_WORDS ? 1 : 0,
    longestParagraph <= PARAGRAPH_MAX_WORDS
      ? "You are using short paragraphs."
      : `At least one paragraph is ${longestParagraph} words long. Keep paragraphs under ${PARAGRAPH_MAX_WORDS} words.`);
  const assets = x.imgs.length + x.videos;
  add("contentHasAssets", "readability", assets > 0 ? 1 : 0,
    assets > 0 ? `Your content contains images and/or video(s).` : "Add a few images or a video to your content.");

  const earned = tests.reduce((a, t) => a + t.earned, 0);
  const score = Math.min(100, Math.round((earned / TOTAL_WEIGHT) * 100));

  const secondary = keywords.slice(1).map((k) => ({
    keyword: k,
    count: countKeyword(text, k),
    inContent: contains(text, k),
    inSubheading: x.headings.some((h) => contains(h, k)),
  }));

  const notices: string[] = [];
  if (x.hasH1) notices.push("The content contains an H1. The post title is already the page's H1; use H2-H4 inside the content.");
  if (seoTitle.length > SEO_TITLE_MAX) notices.push(`SEO title is ${seoTitle.length} characters. Search engines show about ${SEO_TITLE_MAX}.`);
  if (!description) notices.push("Add a meta description.");
  else if (description.length > DESCRIPTION_MAX) notices.push(`Meta description is ${description.length} characters. Keep it under ${DESCRIPTION_MAX}.`);
  else if (description.length < DESCRIPTION_MIN) notices.push(`Meta description is ${description.length} characters. ${DESCRIPTION_MIN}-${DESCRIPTION_MAX} uses the space search results give you.`);
  for (const s of secondary) {
    if (!s.inContent) notices.push(`Secondary keyword "${s.keyword}" doesn't appear in the content.`);
    else if (!s.inSubheading) notices.push(`Secondary keyword "${s.keyword}" isn't used in any subheading.`);
  }

  return {
    score,
    tests,
    keywords,
    secondary,
    stats: {
      words,
      keywordCount,
      density,
      longestParagraph,
      images: x.imgs.length,
      internalLinks: internal.length,
      externalLinks: external.length,
      externalFollowLinks: externalFollow.length,
      seoTitleLength: seoTitle.length,
      descriptionLength: description.length,
      permalinkLength: permalink.length,
    },
    notices,
  };
}

/** Rank Math's colour bands: 0-50 red, 51-80 orange, 81-100 green. */
export function scoreBand(score: number | null | undefined): "good" | "ok" | "bad" | "none" {
  if (score == null) return "none";
  if (score > 80) return "good";
  if (score > 50) return "ok";
  return "bad";
}

export const GROUP_LABELS: Record<TestGroup, string> = {
  basic: "Basic SEO",
  additional: "Additional",
  title: "Title Readability",
  readability: "Content Readability",
};
