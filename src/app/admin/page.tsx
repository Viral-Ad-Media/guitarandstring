import { and, count, desc, eq, ne } from "drizzle-orm";
import Link from "next/link";
import { db } from "@/db";
import { categories, media, posts, tags } from "@/db/schema";
import { can } from "@/lib/roles";
import { requireUser } from "@/lib/session";
import { readSettings } from "@/lib/settings";
import { Icon } from "./_components/icons";
import { Notice, ScoreBadge, type SP, one, wpDate } from "./_components/ui";
import { quickDraft } from "./_actions/posts";

export default async function Dashboard({ searchParams }: { searchParams: SP }) {
  const session = await requireUser();
  const sp = await searchParams;
  const settings = await readSettings();
  const role = session.role;

  const all = await db
    .select({ id: posts.id, title: posts.title, type: posts.type, status: posts.status, seoScore: posts.seoScore, focusKeyword: posts.focusKeyword, publishedAt: posts.publishedAt, updatedAt: posts.updatedAt, authorId: posts.authorId })
    .from(posts)
    .where(ne(posts.status, "trash"))
    .orderBy(desc(posts.updatedAt));
  const published = all.filter((p) => p.status === "published");
  const livePosts = published.filter((p) => p.type === "post");
  const [{ n: catCount }] = await db.select({ n: count() }).from(categories);
  const [{ n: tagCount }] = await db.select({ n: count() }).from(tags);
  const [{ n: mediaCount }] = await db.select({ n: count() }).from(media);
  const pending = all.filter((p) => p.status === "pending");
  const myDrafts = (await db
    .select({ id: posts.id, title: posts.title, updatedAt: posts.updatedAt })
    .from(posts)
    .where(and(eq(posts.status, "draft"), eq(posts.authorId, session.user.id)))
    .orderBy(desc(posts.updatedAt))
    .limit(4));

  const scored = livePosts.filter((p) => p.seoScore != null);
  const avg = scored.length ? Math.round(scored.reduce((a, p) => a + (p.seoScore ?? 0), 0) / scored.length) : 0;
  const good = scored.filter((p) => (p.seoScore ?? 0) > 80).length;
  const ok = scored.filter((p) => (p.seoScore ?? 0) > 50 && (p.seoScore ?? 0) <= 80).length;
  const bad = livePosts.length - good - ok;
  const below = livePosts.filter((p) => (p.seoScore ?? 0) < settings.seoMinScore);
  const noKeyword = livePosts.filter((p) => !p.focusKeyword);

  return (
    <div className="wrap">
      <h1>Dashboard</h1>
      {one(sp.error) === "forbidden" ? <Notice type="error">Sorry, you are not allowed to access that page.</Notice> : null}
      {one(sp.drafted) ? <Notice>Draft saved. <Link href="/admin/posts?post_status=draft">See your drafts</Link>.</Notice> : null}

      <div className="welcome-panel">
        <div className="welcome-panel-header">
          <h2>Welcome to {settings.blogname}!</h2>
          <p>Write guides, manage media and keep every post SEO approved with a Rank Math score of {settings.seoMinScore}+.</p>
        </div>
        <div className="welcome-panel-column-container">
          <div className="welcome-panel-column">
            <h3>Author rich content with blocks</h3>
            <p>Headings, images, galleries, columns, buttons, video embeds, a table of contents and affiliate product boxes.</p>
            {can(role, "edit_posts") ? <Link href="/admin/posts/new">Add a new post</Link> : null}
          </div>
          <div className="welcome-panel-column">
            <h3>Rank Math checks every post</h3>
            <p>Set a focus keyword and the editor scores the post live. Posts below {settings.seoMinScore} can&apos;t be published.</p>
            {can(role, "edit_others_posts") ? <Link href="/admin/seo">Open the SEO Analyzer</Link> : null}
          </div>
          <div className="welcome-panel-column">
            <h3>Manage your site</h3>
            <p>Menus and widgets, redirects for old URLs, users and roles, and import or export your content.</p>
            {can(role, "edit_theme_options") ? <Link href="/admin/menus">Edit menus</Link> : <Link href="/admin/profile">Edit your profile</Link>}
          </div>
        </div>
      </div>

      <div className="dashboard-widgets">
        <div>
          <div className="postbox at-a-glance">
            <div className="postbox-header"><h2>At a Glance</h2></div>
            <div className="inside">
              <ul>
                <li><Link href="/admin/posts"><Icon.posts />{livePosts.length} Posts</Link></li>
                <li><Link href="/admin/pages"><Icon.pages />{published.filter((p) => p.type === "page").length} Pages</Link></li>
                <li><Link href="/admin/categories"><Icon.posts />{catCount} Categories</Link></li>
                <li><Link href="/admin/tags"><Icon.posts />{tagCount} Tags</Link></li>
                <li><Link href="/admin/media"><Icon.media />{mediaCount} Media items</Link></li>
                <li><Link href="/admin/posts?post_status=draft"><Icon.pages />{all.filter((p) => p.status === "draft").length} Drafts</Link></li>
              </ul>
              {pending.length ? <p style={{ marginTop: 12 }}><Link href="/admin/posts?post_status=pending">{pending.length} post{pending.length > 1 ? "s" : ""} pending review</Link></p> : null}
            </div>
          </div>

          <div className="postbox">
            <div className="postbox-header"><h2>Activity</h2></div>
            <div className="inside">
              <div className="activity-block">
                <h3>Recently Published</h3>
                <ul>
                  {[...published].sort((a, b) => (b.publishedAt?.getTime() ?? 0) - (a.publishedAt?.getTime() ?? 0)).slice(0, 5).map((p) => (
                    <li key={p.id}><span>{wpDate(p.publishedAt)}</span><Link href={`/admin/${p.type}s/${p.id}`}>{p.title}</Link></li>
                  ))}
                </ul>
              </div>
              <div className="activity-block" style={{ border: 0 }}>
                <h3>Recently Edited</h3>
                <ul>
                  {all.slice(0, 5).map((p) => (
                    <li key={p.id}><span>{wpDate(p.updatedAt)}</span><Link href={`/admin/${p.type}s/${p.id}`}>{p.title}</Link></li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>

        <div>
          <div className="postbox">
            <div className="postbox-header"><h2>Rank Math Overview</h2></div>
            <div className="inside">
              <div className="rm-overview">
                <div><strong>{avg}</strong><span>Average score</span></div>
                <div><strong style={{ color: "var(--rm-good)" }}>{good}</strong><span>Great (81+)</span></div>
                <div><strong style={{ color: "var(--rm-ok)" }}>{ok}</strong><span>Good (51-80)</span></div>
                <div><strong style={{ color: "var(--rm-bad)" }}>{bad}</strong><span>Needs work</span></div>
              </div>
              <div className="rm-bar" aria-hidden="true">
                <span className="good" style={{ width: `${(good / Math.max(1, livePosts.length)) * 100}%` }} />
                <span className="ok" style={{ width: `${(ok / Math.max(1, livePosts.length)) * 100}%` }} />
                <span className="bad" style={{ width: `${(bad / Math.max(1, livePosts.length)) * 100}%` }} />
              </div>
              {below.length === 0 && noKeyword.length === 0 ? (
                <p>All {livePosts.length} published posts are SEO approved ({settings.seoMinScore}+ with a focus keyword).</p>
              ) : (
                <>
                  <p><strong>{below.length}</strong> published post{below.length === 1 ? "" : "s"} below {settings.seoMinScore}:</p>
                  <ul style={{ margin: 0, paddingLeft: 18, listStyle: "disc" }}>
                    {below.slice(0, 6).map((p) => (
                      <li key={p.id}><Link href={`/admin/posts/${p.id}`}>{p.title}</Link> <ScoreBadge score={p.seoScore} /></li>
                    ))}
                  </ul>
                </>
              )}
              {can(role, "edit_others_posts") ? <p><Link href="/admin/seo">Open the SEO Analyzer →</Link></p> : null}
            </div>
          </div>

          {can(role, "edit_posts") ? (
            <div className="postbox quick-draft">
              <div className="postbox-header"><h2>Quick Draft</h2></div>
              <div className="inside">
                <form action={quickDraft}>
                  <label htmlFor="qd-title">Title</label>
                  <input id="qd-title" name="post_title" type="text" autoComplete="off" />
                  <label htmlFor="qd-content">Content</label>
                  <textarea id="qd-content" name="content" rows={3} placeholder="What's on your mind?" />
                  <button className="button button-primary">Save Draft</button>
                </form>
                {myDrafts.length ? (
                  <div className="drafts-list">
                    <h3 style={{ fontSize: 14, fontWeight: 400, color: "var(--wp-muted)", margin: "0 0 6px" }}>Your Recent Drafts</h3>
                    <ul style={{ margin: 0, padding: 0, listStyle: "none" }}>
                      {myDrafts.map((d) => (
                        <li key={d.id} style={{ padding: "3px 0" }}><Link href={`/admin/posts/${d.id}`}>{d.title}</Link> <span style={{ color: "var(--wp-muted)" }}>{wpDate(d.updatedAt).split(" at")[0]}</span></li>
                      ))}
                    </ul>
                  </div>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
