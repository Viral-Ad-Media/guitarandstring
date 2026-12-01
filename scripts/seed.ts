/**
 * Loads the articles in content/ into the database and registers public/uploads in the media library.
 *
 *   pnpm db:seed           insert missing posts, and update posts whose content/ file has a higher
 *                          `revision` than the database copy, unless someone edited them in /admin
 *   pnpm db:seed --force   overwrite every post with the content/ version
 *
 * Before a post is overwritten its current text is saved as a revision, so the
 * dashboard's Revisions screen can bring it back.
 */
import { config } from "dotenv";
config({ path: ".env.local" });
config();

import fs from "node:fs";
import path from "node:path";
import { eq } from "drizzle-orm";

const CATEGORIES = [
  { slug: "acoustic", name: "Acoustic", description: "Acoustic guitars, strings, capos and basses." },
  { slug: "electric", name: "Electric", description: "Electric guitars, amps, strings and wireless gear." },
  { slug: "reviews", name: "Reviews", description: "Our roundups of the best guitar gear." },
  { slug: "spanish", name: "Español", description: "Guías de guitarras, cuerdas y accesorios en español." },
];

const MIME: Record<string, string> = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".gif": "image/gif", ".webp": "image/webp", ".avif": "image/avif" };

function walk(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : [path.join(dir, e.name)]));
}

async function main() {
  const force = process.argv.includes("--force");
  const { db } = await import("../src/db");
  const { categories, media, postCategories, postRevisions, posts, postTags, tags } = await import("../src/db/schema");
  const { readContentDocs } = await import("../src/lib/content-source");
  const { analyze, parseKeywords, slugify } = await import("../src/lib/seo/analyzer");
  const { imageSize } = await import("../src/lib/image-size");
  const { site } = await import("../src/lib/site");

  for (const c of CATEGORIES) {
    await db.insert(categories).values(c).onConflictDoUpdate({ target: categories.slug, set: { name: c.name, description: c.description } });
  }
  const catId = new Map((await db.select().from(categories)).map((c) => [c.slug, c.id]));

  const docs = readContentDocs();
  const primary = (k: string | null) => parseKeywords(k)[0];
  let inserted = 0, updated = 0, skipped = 0, kept = 0;

  for (const doc of docs) {
    const others = docs.filter((d) => d !== doc).map((d) => primary(d.focusKeyword)).filter(Boolean);
    const { score } = analyze({ ...doc, siteUrl: site.url, otherKeywords: others });
    const values = {
      slug: doc.slug,
      type: doc.type,
      lang: doc.lang,
      title: doc.title,
      excerpt: doc.excerpt,
      contentHtml: doc.contentHtml,
      featuredImage: doc.featuredImage,
      seoTitle: doc.seoTitle,
      seoDescription: doc.seoDescription,
      focusKeyword: doc.focusKeyword,
      seoScore: score,
      sourceRevision: doc.revision,
    };

    const [existing] = await db.select().from(posts).where(eq(posts.slug, doc.slug));
    let id: number;
    if (!existing) {
      [{ id }] = await db.insert(posts).values({ ...values, status: "published", publishedAt: doc.publishedAt }).returning({ id: posts.id });
      inserted++;
    } else if (force || (doc.revision > existing.sourceRevision && !existing.editedAt)) {
      await db.insert(postRevisions).values({
        postId: existing.id,
        title: existing.title,
        excerpt: existing.excerpt,
        contentHtml: existing.contentHtml,
        seoTitle: existing.seoTitle,
        seoDescription: existing.seoDescription,
        focusKeyword: existing.focusKeyword,
        authorId: existing.authorId,
        note: `Before content/ revision ${doc.revision}`,
      });
      // Keep the status (a trashed or drafted post stays that way) and the original publish date.
      await db.update(posts).set(values).where(eq(posts.id, existing.id));
      id = existing.id;
      updated++;
    } else {
      if (doc.revision > existing.sourceRevision) kept++;
      skipped++;
      continue;
    }

    await db.delete(postCategories).where(eq(postCategories.postId, id));
    const ids = doc.categories.map((s) => {
      const cid = catId.get(s);
      if (!cid) throw new Error(`${doc.file}: unknown category "${s}"`);
      return cid;
    });
    if (ids.length) await db.insert(postCategories).values(ids.map((categoryId) => ({ postId: id, categoryId })));

    await db.delete(postTags).where(eq(postTags.postId, id));
    for (const name of doc.tags) {
      const slug = slugify(name);
      if (!slug) continue;
      await db.insert(tags).values({ slug, name }).onConflictDoNothing();
      const [t] = await db.select({ id: tags.id }).from(tags).where(eq(tags.slug, slug));
      await db.insert(postTags).values({ postId: id, tagId: t.id }).onConflictDoNothing();
    }
  }

  // Theme images in public/uploads show up in Media → Library (the files stay where they are).
  let registered = 0;
  for (const file of walk("public/uploads")) {
    const mime = MIME[path.extname(file).toLowerCase()];
    if (!mime) continue;
    const buf = fs.readFileSync(file);
    const dims = imageSize(buf);
    const filename = path.basename(file);
    const res = await db
      .insert(media)
      .values({
        url: `/${path.relative("public", file).split(path.sep).join("/")}`,
        filename,
        mime,
        size: 0, // 0 marks a theme file: shown as "Theme file" and never deleted from the library
        width: dims?.width ?? null,
        height: dims?.height ?? null,
        title: filename.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " "),
      })
      .onConflictDoNothing()
      .returning({ id: media.id });
    registered += res.length;
  }

  console.log(
    `Seed done: ${inserted} inserted, ${updated} updated, ${skipped} unchanged` +
      (kept ? ` (${kept} newer content/ files not applied because the post was edited in /admin)` : "") +
      `. ${registered} images added to the media library.`,
  );
  process.exit(0);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
