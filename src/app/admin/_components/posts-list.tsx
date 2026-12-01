import { and, count, desc, eq, ilike, inArray, ne, or, type SQL } from "drizzle-orm";
import Link from "next/link";
import { db } from "@/db";
import { categories, postCategories, posts, postTags, tags, user } from "@/db/schema";
import { can } from "@/lib/roles";
import { requireCap } from "@/lib/session";
import { readSettings } from "@/lib/settings";
import { parseKeywords } from "@/lib/seo/analyzer";
import { bulkPostAction } from "../_actions/posts";
import { SelectAll } from "./select-all";
import { Notice, ScoreBadge, type SP, one, wpDate } from "./ui";

const STATUS_LABEL = { published: "Published", draft: "Draft", pending: "Pending", trash: "Trash" } as const;

export async function PostsList({ type, searchParams }: { type: "post" | "page"; searchParams: SP }) {
  const session = await requireCap(type === "page" ? "edit_pages" : "edit_posts");
  const sp = await searchParams;
  const settings = await readSettings();
  const status = one(sp.post_status) as keyof typeof STATUS_LABEL | undefined;
  const q = one(sp.s)?.trim() ?? "";
  const cat = Number(one(sp.cat)) || 0;
  const tag = Number(one(sp.tag)) || 0;
  const seo = one(sp.seo);
  const page = Math.max(1, Number(one(sp.paged)) || 1);
  const per = settings.postsPerPage;
  const base = type === "page" ? "/admin/pages" : "/admin/posts";
  const mineOnly = !can(session.role, "edit_others_posts");

  const scope: SQL[] = [eq(posts.type, type)];
  if (mineOnly) scope.push(eq(posts.authorId, session.user.id));
  const counts = await db.select({ status: posts.status, n: count() }).from(posts).where(and(...scope)).groupBy(posts.status);
  const c = (s: string) => counts.find((r) => r.status === s)?.n ?? 0;
  const allCount = counts.filter((r) => r.status !== "trash").reduce((a, r) => a + r.n, 0);

  const where: SQL[] = [...scope, status ? eq(posts.status, status) : ne(posts.status, "trash")];
  if (q) where.push(or(ilike(posts.title, `%${q}%`), ilike(posts.slug, `%${q}%`), ilike(posts.focusKeyword, `%${q}%`))!);
  if (cat) where.push(inArray(posts.id, db.select({ id: postCategories.postId }).from(postCategories).where(eq(postCategories.categoryId, cat))));
  if (tag) where.push(inArray(posts.id, db.select({ id: postTags.postId }).from(postTags).where(eq(postTags.tagId, tag))));

  let rows = await db
    .select({
      id: posts.id, title: posts.title, slug: posts.slug, status: posts.status, lang: posts.lang, seoScore: posts.seoScore,
      focusKeyword: posts.focusKeyword, publishedAt: posts.publishedAt, updatedAt: posts.updatedAt, authorId: posts.authorId, author: user.name,
    })
    .from(posts)
    .leftJoin(user, eq(user.id, posts.authorId))
    .where(and(...where))
    .orderBy(desc(posts.publishedAt), desc(posts.updatedAt));
  if (seo === "low") rows = rows.filter((r) => (r.seoScore ?? 0) < settings.seoMinScore);
  if (seo === "nokw") rows = rows.filter((r) => !r.focusKeyword);
  const total = rows.length;
  const pages = Math.max(1, Math.ceil(total / per));
  rows = rows.slice((page - 1) * per, page * per);

  const ids = rows.map((r) => r.id);
  const catLinks = ids.length
    ? await db.select({ postId: postCategories.postId, id: categories.id, name: categories.name }).from(postCategories).innerJoin(categories, eq(categories.id, postCategories.categoryId)).where(inArray(postCategories.postId, ids))
    : [];
  const tagLinks = ids.length
    ? await db.select({ postId: postTags.postId, id: tags.id, name: tags.name }).from(postTags).innerJoin(tags, eq(tags.id, postTags.tagId)).where(inArray(postTags.postId, ids))
    : [];
  const allCats = type === "post" ? await db.select().from(categories).orderBy(categories.name) : [];

  const qs = (patch: Record<string, string | number | undefined>) => {
    const p = new URLSearchParams();
    const cur: Record<string, string | undefined> = { post_status: status, s: q || undefined, cat: cat ? String(cat) : undefined, seo, paged: undefined };
    for (const [k, v] of Object.entries({ ...cur, ...patch })) if (v !== undefined && v !== "") p.set(k, String(v));
    const s = p.toString();
    return s ? `${base}?${s}` : base;
  };
  const back = qs({ paged: page > 1 ? page : undefined });
  const label = type === "page" ? "Pages" : "Posts";
  const trashView = status === "trash";

  return (
    <div className="wrap">
      <h1 className="wp-heading-inline">{label}</h1>
      <Link href={`${base}/new`} className="page-title-action">Add New {type === "page" ? "Page" : "Post"}</Link>
      {q ? <span className="subtitle">Search results for: <strong>{q}</strong></span> : null}
      <hr className="wp-header-end" />
      {one(sp.trashed) ? <Notice>1 {type} moved to the Trash.</Notice> : null}
      {one(sp.done) ? <Notice>{one(sp.done)}</Notice> : null}

      <ul className="subsubsub">
        <li><Link href={base} className={!status && !seo ? "current" : undefined}>All <span className="count">({allCount})</span></Link></li>
        {(["published", "draft", "pending"] as const).filter((s) => c(s) > 0).map((s) => (
          <li key={s}><Link href={qs({ post_status: s, seo: undefined })} className={status === s ? "current" : undefined}>{s === "draft" ? "Drafts" : STATUS_LABEL[s]} <span className="count">({c(s)})</span></Link></li>
        ))}
        {type === "post" ? (
          <li><Link href={qs({ post_status: undefined, seo: "low" })} className={seo === "low" ? "current" : undefined}>Below {settings.seoMinScore} SEO</Link></li>
        ) : null}
        {c("trash") > 0 ? <li><Link href={qs({ post_status: "trash", seo: undefined })} className={trashView ? "current" : undefined}>Trash <span className="count">({c("trash")})</span></Link></li> : null}
      </ul>
      <form className="search-box" action={base}>
        {status ? <input type="hidden" name="post_status" value={status} /> : null}
        <label className="screen-reader-text" htmlFor="post-search-input" style={{ position: "absolute", left: -9999 }}>Search {label}</label>
        <input type="search" id="post-search-input" name="s" defaultValue={q} />
        <button className="button">Search {label}</button>
      </form>

      <form action={bulkPostAction} id="posts-filter">
        <input type="hidden" name="back" value={back} />
        <div className="tablenav top">
          <div className="actions">
            <select name="action" defaultValue="" aria-label="Bulk actions">
              <option value="">Bulk actions</option>
              {trashView ? (
                <>
                  <option value="untrash">Restore</option>
                  <option value="delete">Delete permanently</option>
                </>
              ) : (
                <>
                  <option value="trash">Move to Trash</option>
                  {type === "post" && can(session.role, "manage_categories") ? (
                    <>
                      <optgroup label="Add to category">
                        {allCats.map((c) => <option key={c.id} value={`addcat:${c.id}`}>+ {c.name}</option>)}
                      </optgroup>
                      <optgroup label="Remove from category">
                        {allCats.map((c) => <option key={c.id} value={`rmcat:${c.id}`}>− {c.name}</option>)}
                      </optgroup>
                      <option value="addtags">Add the tags typed here →</option>
                    </>
                  ) : null}
                </>
              )}
            </select>
            {type === "post" && !trashView && can(session.role, "manage_categories") ? (
              <input type="text" name="bulk_tags" placeholder="tag one, tag two" aria-label="Tags to add to the selected posts" style={{ width: 150 }} />
            ) : null}
            <button className="button">Apply</button>
            {type === "post" ? (
              <FilterByCategory categories={allCats} current={cat} />
            ) : null}
          </div>
          <Pager page={page} pages={pages} total={total} href={(p) => qs({ paged: p })} />
        </div>

        <table className="wp-list-table widefat fixed striped">
          <thead>
            <tr>
              <td className="check-column"><input type="checkbox" aria-label="Select all" data-select-all /></td>
              <th className="column-title">Title</th>
              <th className="column-author hide-mobile">Author</th>
              {type === "post" ? <th className="column-categories hide-mobile">Categories</th> : null}
              {type === "post" ? <th className="column-tags hide-mobile">Tags</th> : null}
              <th className="column-seo">SEO Details</th>
              <th className="column-lang hide-mobile">Lang</th>
              <th className="column-date hide-mobile">Date</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr className="no-items"><td colSpan={8}>No {label.toLowerCase()} found{trashView ? " in Trash" : ""}.</td></tr>
            ) : (
              rows.map((r) => {
                const editable = !mineOnly || r.authorId === session.user.id;
                const states = [r.status === "draft" ? "Draft" : null, r.status === "pending" ? "Pending" : null].filter(Boolean);
                return (
                  <tr key={r.id}>
                    <th className="check-column" scope="row"><input type="checkbox" name="post" value={r.id} aria-label={`Select ${r.title}`} /></th>
                    <td className="column-title">
                      <strong>
                        {trashView || !editable ? <span>{r.title}</span> : <Link href={`${base}/${r.id}`}>{r.title}</Link>}
                        {states.length ? <span className="post-state"> — {states.join(", ")}</span> : null}
                      </strong>
                      <div className="row-actions">
                        {trashView ? (
                          <>
                            <span><button form={`row-${r.id}-untrash`}>Restore</button></span>
                            <span className="delete"><button form={`row-${r.id}-delete`}>Delete Permanently</button></span>
                          </>
                        ) : (
                          <>
                            {editable ? <span><Link href={`${base}/${r.id}`}>Edit</Link></span> : null}
                            {editable ? <span><Link href={`/admin/posts/${r.id}/revisions`}>Revisions</Link></span> : null}
                            {editable ? <span className="trash"><button form={`row-${r.id}-trash`}>Trash</button></span> : null}
                            <span>
                              {r.status === "published" ? (
                                <Link href={`/${r.slug}`} target="_blank">View</Link>
                              ) : (
                                <Link href={`/admin/preview/${r.id}`} target="_blank">Preview</Link>
                              )}
                            </span>
                          </>
                        )}
                      </div>
                    </td>
                    <td className="column-author hide-mobile">{r.author ?? "—"}</td>
                    {type === "post" ? (
                      <td className="column-categories hide-mobile">
                        {catLinks.filter((l) => l.postId === r.id).map((l, i) => (
                          <span key={l.id}>{i ? ", " : ""}<Link href={qs({ cat: l.id, paged: undefined })}>{l.name}</Link></span>
                        ))}
                        {catLinks.some((l) => l.postId === r.id) ? null : "—"}
                      </td>
                    ) : null}
                    {type === "post" ? (
                      <td className="column-tags hide-mobile">
                        {tagLinks.filter((l) => l.postId === r.id).map((l, i) => (
                          <span key={l.id}>{i ? ", " : ""}<Link href={`${base}?tag=${l.id}`}>{l.name}</Link></span>
                        ))}
                        {tagLinks.some((l) => l.postId === r.id) ? null : "—"}
                      </td>
                    ) : null}
                    <td className="column-seo">
                      <ScoreBadge score={r.seoScore} />
                      <span className="rm-keyword">
                        <strong>Keyword:</strong> {parseKeywords(r.focusKeyword)[0] ?? <em>Not set</em>}
                      </span>
                    </td>
                    <td className="column-lang hide-mobile" style={{ textTransform: "uppercase" }}>{r.lang}</td>
                    <td className="column-date hide-mobile">
                      {r.status === "published" ? "Published" : "Last Modified"}
                      <br />
                      {wpDate(r.status === "published" ? r.publishedAt : r.updatedAt)}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
        <div className="tablenav bottom">
          <div />
          <Pager page={page} pages={pages} total={total} href={(p) => qs({ paged: p })} />
        </div>
      </form>

      {rows.map((r) => (
        <div key={r.id} hidden>
          {(trashView ? ["untrash", "delete"] : ["trash"]).map((a) => (
            <form key={a} id={`row-${r.id}-${a}`} action={bulkPostAction}>
              <input type="hidden" name="action" value={a} />
              <input type="hidden" name="post" value={r.id} />
              <input type="hidden" name="back" value={back} />
            </form>
          ))}
        </div>
      ))}
      <form id="filter-cat" action={base} method="get" hidden>
        {status ? <input type="hidden" name="post_status" value={status} /> : null}
      </form>
      <SelectAll />
    </div>
  );
}

function FilterByCategory({ categories: cats, current }: { categories: { id: number; name: string }[]; current: number }) {
  return (
    <>
      <select form="filter-cat" name="cat" defaultValue={current || ""} aria-label="Filter by category">
        <option value="">All Categories</option>
        {cats.map((c) => (
          <option key={c.id} value={c.id}>{c.name}</option>
        ))}
      </select>
      <button className="button" form="filter-cat">Filter</button>
    </>
  );
}

export function Pager({ page, pages, total, href }: { page: number; pages: number; total: number; href: (p: number) => string }) {
  return (
    <div className="tablenav-pages">
      <span>{total} item{total === 1 ? "" : "s"}</span>
      {pages > 1 ? (
        <>
          {page > 1 ? <Link href={href(1)} aria-label="First page">«</Link> : <span className="disabled">«</span>}
          {page > 1 ? <Link href={href(page - 1)} aria-label="Previous page">‹</Link> : <span className="disabled">‹</span>}
          <span>{page} of {pages}</span>
          {page < pages ? <Link href={href(page + 1)} aria-label="Next page">›</Link> : <span className="disabled">›</span>}
          {page < pages ? <Link href={href(pages)} aria-label="Last page">»</Link> : <span className="disabled">»</span>}
        </>
      ) : null}
    </div>
  );
}

