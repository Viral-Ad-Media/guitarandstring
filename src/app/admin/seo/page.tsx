import type { Metadata } from "next";
import Link from "next/link";
import { asc, ne } from "drizzle-orm";
import { db } from "@/db";
import { posts } from "@/db/schema";
import { analyze, parseKeywords } from "@/lib/seo/analyzer";
import { requireCap } from "@/lib/session";
import { readSettings } from "@/lib/settings";
import { site } from "@/lib/site";
import { recalculateScores } from "../_actions/posts";
import { Notice, ScoreBadge, type SP, one } from "../_components/ui";

export const metadata: Metadata = { title: "SEO Analyzer" };

export default async function SeoAnalyzer({ searchParams }: { searchParams: SP }) {
  await requireCap("edit_others_posts");
  const sp = await searchParams;
  const settings = await readSettings();
  const rows = await db.select().from(posts).where(ne(posts.status, "trash")).orderBy(asc(posts.title));
  const results = rows.map((p) => {
    const others = rows.filter((o) => o.id !== p.id).map((o) => parseKeywords(o.focusKeyword)[0]).filter(Boolean);
    const r = analyze({ ...p, siteUrl: site.url, otherKeywords: others });
    return { p, r, failing: r.tests.filter((t) => t.status !== "ok") };
  });
  results.sort((a, b) => a.r.score - b.r.score);
  const live = results.filter((x) => x.p.type === "post");
  const passing = live.filter((x) => x.r.score >= settings.seoMinScore).length;
  const avg = live.length ? Math.round(live.reduce((s, x) => s + x.r.score, 0) / live.length) : 0;

  return (
    <div className="wrap">
      <h1 className="wp-heading-inline">SEO Analyzer</h1>
      <form action={recalculateScores} style={{ display: "inline" }}>
        <button className="page-title-action">Recalculate scores</button>
      </form>
      <hr className="wp-header-end" />
      {one(sp.recalculated) ? <Notice>Scores recalculated. {one(sp.recalculated)} changed.</Notice> : null}
      <div className="rm-overview">
        <div><strong>{avg}</strong><span>Average post score</span></div>
        <div><strong>{passing} / {live.length}</strong><span>Posts at {settings.seoMinScore}+</span></div>
        <div><strong>{live.filter((x) => !parseKeywords(x.p.focusKeyword).length).length}</strong><span>Posts without a focus keyword</span></div>
      </div>
      <table className="wp-list-table widefat fixed striped" style={{ marginTop: 16 }}>
        <thead>
          <tr>
            <th className="column-title">Title</th>
            <th className="column-seo">Score</th>
            <th style={{ width: "18%" }}>Focus keyword</th>
            <th>What to fix</th>
          </tr>
        </thead>
        <tbody>
          {results.map(({ p, r, failing }) => (
            <tr key={p.id}>
              <td className="column-title">
                <strong><Link href={`/admin/${p.type === "page" ? "pages" : "posts"}/${p.id}`}>{p.title}</Link></strong>
                <div className="post-state">{p.type === "page" ? "Page" : p.status === "published" ? "Published" : p.status[0].toUpperCase() + p.status.slice(1)}</div>
              </td>
              <td className="column-seo"><ScoreBadge score={r.score} /></td>
              <td>{parseKeywords(p.focusKeyword)[0] ?? <em>Not set</em>}</td>
              <td>
                {failing.length ? (
                  <ul className="rm-failing">
                    {failing.slice(0, 4).map((t) => <li key={t.id}>{t.message}</li>)}
                    {failing.length > 4 ? <li>…and {failing.length - 4} more</li> : null}
                  </ul>
                ) : "All tests pass"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
