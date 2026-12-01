import { count, eq, ilike } from "drizzle-orm";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/db";
import { categories, postCategories, postTags, tags } from "@/db/schema";
import { requireCap } from "@/lib/session";
import { addTerm, bulkTerms, deleteTerm, updateTerm } from "../_actions/terms";
import { SelectAll } from "./select-all";
import { Notice, type SP, one } from "./ui";

type Tax = "category" | "tag";
const LABELS = {
  category: { plural: "Categories", singular: "Category", base: "/admin/categories" },
  tag: { plural: "Tags", singular: "Tag", base: "/admin/tags" },
};
const MESSAGES: Record<string, string> = {
  added: "Item added.", updated: "Item updated.", deleted: "Item deleted.", bulk: "Items updated.",
};
const ERRORS: Record<string, string> = {
  name: "A name is required for this term.", exists: "A term with the name provided already exists.", merge: "Pick a different term to merge into.",
};

async function rows(tax: Tax, q: string) {
  const t = tax === "category" ? categories : tags;
  const link = tax === "category" ? postCategories : postTags;
  const col = tax === "category" ? postCategories.categoryId : postTags.tagId;
  const terms = await db.select().from(t).where(q ? ilike(t.name, `%${q}%`) : undefined).orderBy(t.name);
  const counts = await db.select({ id: col, n: count() }).from(link).groupBy(col);
  return terms.map((r) => ({ ...r, count: counts.find((c) => c.id === r.id)?.n ?? 0 }));
}

export async function TermsScreen({ tax, searchParams }: { tax: Tax; searchParams: SP }) {
  await requireCap("manage_categories");
  const sp = await searchParams;
  const L = LABELS[tax];
  const q = one(sp.s)?.trim() ?? "";
  const list = await rows(tax, q);
  const msg = one(sp.message);
  const err = one(sp.error);
  const postsBase = `/admin/posts?${tax === "category" ? "cat" : "tag"}=`;

  return (
    <div className="wrap">
      <h1 className="wp-heading-inline">{L.plural}</h1>
      {q ? <span className="subtitle">Search results for: <strong>{q}</strong></span> : null}
      <hr className="wp-header-end" />
      {msg && MESSAGES[msg] ? <Notice>{MESSAGES[msg]}</Notice> : null}
      {err && ERRORS[err] ? <Notice type="error">{ERRORS[err]}</Notice> : null}
      <form className="search-box" action={L.base}>
        <input type="search" name="s" defaultValue={q} aria-label={`Search ${L.plural}`} />
        <button className="button">Search {L.plural}</button>
      </form>
      <div id="col-container" style={{ clear: "both" }}>
        <div id="col-left">
          <h2>Add New {L.singular}</h2>
          <form action={addTerm.bind(null, tax)}>
            <div className="form-field">
              <label htmlFor="tag-name">Name</label>
              <input id="tag-name" name="name" type="text" required />
              <p className="description">The name is how it appears on your site.</p>
            </div>
            <div className="form-field">
              <label htmlFor="tag-slug">Slug</label>
              <input id="tag-slug" name="slug" type="text" />
              <p className="description">The &ldquo;slug&rdquo; is the URL-friendly version of the name. Lowercase letters, numbers and hyphens.</p>
            </div>
            <div className="form-field">
              <label htmlFor="tag-description">Description</label>
              <textarea id="tag-description" name="description" rows={5} />
              <p className="description">Shown on the {L.singular.toLowerCase()} page and used as its meta description.</p>
            </div>
            <p className="submit"><button className="button button-primary">Add New {L.singular}</button></p>
          </form>
        </div>
        <div id="col-right">
          <form action={bulkTerms.bind(null, tax)}>
            <div className="tablenav top">
              <div className="actions">
                <select name="action" defaultValue="" aria-label="Bulk actions">
                  <option value="">Bulk actions</option>
                  <option value="delete">Delete</option>
                  <optgroup label="Merge selected into…">
                    {list.map((t) => <option key={t.id} value={`merge:${t.id}`}>{t.name}</option>)}
                  </optgroup>
                </select>
                <button className="button">Apply</button>
              </div>
              <div className="tablenav-pages">{list.length} item{list.length === 1 ? "" : "s"}</div>
            </div>
            <table className="wp-list-table widefat fixed striped">
              <thead>
                <tr>
                  <td className="check-column"><input type="checkbox" aria-label="Select all" data-select-all /></td>
                  <th className="column-name">Name</th>
                  <th className="hide-mobile">Description</th>
                  <th className="hide-mobile">Slug</th>
                  <th className="column-count">Count</th>
                </tr>
              </thead>
              <tbody>
                {list.length === 0 ? <tr className="no-items"><td colSpan={5}>No {L.plural.toLowerCase()} found.</td></tr> : null}
                {list.map((t) => (
                  <tr key={t.id}>
                    <th className="check-column" scope="row"><input type="checkbox" name="term" value={t.id} aria-label={`Select ${t.name}`} /></th>
                    <td className="column-name">
                      <strong><Link href={`${L.base}/${t.id}`}>{t.name}</Link></strong>
                      <div className="row-actions">
                        <span><Link href={`${L.base}/${t.id}`}>Edit</Link></span>
                        <span className="delete"><button form={`del-${t.id}`}>Delete</button></span>
                        <span><Link href={`/${t.slug}`} target="_blank">View</Link></span>
                      </div>
                    </td>
                    <td className="hide-mobile">{t.description || <span aria-label="No description">—</span>}</td>
                    <td className="hide-mobile">{t.slug}</td>
                    <td className="column-count"><Link href={`${postsBase}${t.id}`}>{t.count}</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </form>
          {list.map((t) => (
            <form key={t.id} id={`del-${t.id}`} action={deleteTerm.bind(null, tax, t.id)} hidden />
          ))}
          <p className="description" style={{ marginTop: 12 }}>
            Deleting a {L.singular.toLowerCase()} does not delete the posts in it. Merging moves every post from the selected {L.plural.toLowerCase()} into the one you pick, then deletes the others.
          </p>
        </div>
      </div>
      <SelectAll />
    </div>
  );
}

export async function TermEditScreen({ tax, id, searchParams }: { tax: Tax; id: number; searchParams: SP }) {
  await requireCap("manage_categories");
  const sp = await searchParams;
  const L = LABELS[tax];
  const t = tax === "category" ? categories : tags;
  const [term] = await db.select().from(t).where(eq(t.id, id));
  if (!term) notFound();
  const err = one(sp.error);
  return (
    <div className="wrap">
      <h1>Edit {L.singular}</h1>
      {err && ERRORS[err] ? <Notice type="error">{ERRORS[err]}</Notice> : null}
      <p><Link href={L.base}>← Go to {L.plural}</Link></p>
      <form action={updateTerm.bind(null, tax, id)}>
        <table className="form-table" role="presentation">
          <tbody>
            <tr><th scope="row"><label htmlFor="name">Name</label></th><td><input id="name" name="name" type="text" className="regular-text" defaultValue={term.name} required /><p className="description">The name is how it appears on your site.</p></td></tr>
            <tr><th scope="row"><label htmlFor="slug">Slug</label></th><td><input id="slug" name="slug" type="text" className="regular-text" defaultValue={term.slug} /><p className="description">Changing a slug changes the URL. Add a redirect for the old one under Rank Math SEO → Redirections.</p></td></tr>
            <tr><th scope="row"><label htmlFor="description">Description</label></th><td><textarea id="description" name="description" rows={5} className="large-text" defaultValue={term.description} /></td></tr>
          </tbody>
        </table>
        <p className="submit" style={{ display: "flex", gap: 16, alignItems: "center" }}>
          <button className="button button-primary">Update</button>
          <button className="submitdelete" formAction={deleteTerm.bind(null, tax, id)}>Delete</button>
        </p>
      </form>
    </div>
  );
}
