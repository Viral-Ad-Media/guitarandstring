/**
 * Reads the articles in content/ (Markdown with front matter). Shared by the seed and `pnpm seo:audit`.
 *
 * Front matter fields: title, lang, categories, tags, excerpt, featuredImage, seoTitle,
 * seoDescription, focusKeyword (comma-separated, first is primary), publishedAt, toc (default true
 * for posts) and revision. Bump `revision` when you change a file so the seed updates the database
 * copy (unless someone has edited that post in /admin since).
 */
import fs from "node:fs";
import path from "node:path";
import matter from "gray-matter";
import { markdownToSafeHtml } from "./markdown";
import { insertToc } from "./toc";

export type SourceDoc = {
  file: string;
  slug: string;
  type: "post" | "page";
  lang: "en" | "es";
  title: string;
  excerpt: string;
  contentHtml: string;
  featuredImage: string | null;
  seoTitle: string | null;
  seoDescription: string | null;
  focusKeyword: string | null;
  categories: string[];
  tags: string[];
  publishedAt: Date;
  revision: number;
};

export function readContentDocs(root = "content"): SourceDoc[] {
  const sources = [
    { dir: path.join(root, "posts"), type: "post" as const },
    { dir: path.join(root, "pages"), type: "page" as const },
  ];
  const docs: SourceDoc[] = [];
  for (const { dir, type } of sources) {
    for (const file of fs.readdirSync(dir).filter((f) => f.endsWith(".md")).sort()) {
      const { data, content } = matter(fs.readFileSync(path.join(dir, file), "utf8"));
      const lang = data.lang === "es" ? "es" : "en";
      let html = markdownToSafeHtml(content);
      if (data.toc ?? type === "post") html = insertToc(html, lang);
      docs.push({
        file: path.join(dir, file),
        slug: path.basename(file, ".md"),
        type,
        lang,
        title: String(data.title),
        excerpt: String(data.excerpt ?? ""),
        contentHtml: html,
        featuredImage: data.featuredImage ?? null,
        seoTitle: data.seoTitle ?? null,
        seoDescription: data.seoDescription ?? null,
        focusKeyword: data.focusKeyword ?? null,
        categories: (data.categories as string[]) ?? [],
        tags: (data.tags as string[]) ?? [],
        publishedAt: data.publishedAt ? new Date(data.publishedAt) : new Date(),
        revision: Number(data.revision ?? 0),
      });
    }
  }
  return docs;
}
