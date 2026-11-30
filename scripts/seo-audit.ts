/**
 * Scores every article in content/ with the Rank Math style analyzer and fails when a post is below
 * the minimum. Needs no database.
 *
 *   pnpm seo:audit              table of scores
 *   pnpm seo:audit --verbose    also list every failing test
 *   pnpm seo:audit --min 85     change the minimum (default 80)
 */
import { analyze, parseKeywords } from "../src/lib/seo/analyzer";
import { readContentDocs } from "../src/lib/content-source";

const argMin = process.argv.indexOf("--min");
const min = argMin > -1 ? Number(process.argv[argMin + 1]) : 80;
const verbose = process.argv.includes("--verbose");
const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "https://guitarandstring.com";

const docs = readContentDocs().filter((d) => d.type === "post");
let failed = 0;
for (const d of docs) {
  const others = docs.filter((o) => o.slug !== d.slug).map((o) => parseKeywords(o.focusKeyword)[0]).filter(Boolean);
  const r = analyze({ ...d, siteUrl, otherKeywords: others });
  const ok = r.score >= min;
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"} ${String(r.score).padStart(3)}  ${String(r.stats.words).padStart(4)}w  ${d.slug}  [${r.keywords.join(", ") || "no focus keyword"}]`);
  if (verbose || !ok) {
    for (const t of r.tests.filter((t) => t.status !== "ok")) console.log(`        - ${t.id}: ${t.message}`);
    for (const n of r.notices) console.log(`        * ${n}`);
  }
}
console.log(`\n${docs.length - failed}/${docs.length} posts score ${min}+.`);
process.exit(failed ? 1 : 0);
