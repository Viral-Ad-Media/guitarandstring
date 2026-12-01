import type { Metadata } from "next";
import Link from "next/link";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { redirects, type Redirect } from "@/db/schema";
import { REDIRECT_CODES } from "@/lib/redirects";
import { requireCap } from "@/lib/session";
import { bulkRedirects, deleteRedirect, saveRedirect } from "../_actions/redirects";
import { SelectAll } from "../_components/select-all";
import { Notice, type SP, one } from "../_components/ui";

export const metadata: Metadata = { title: "Redirections" };

const CODE_LABEL: Record<number, string> = {
  301: "301 Permanent Move",
  302: "302 Temporary Move",
  307: "307 Temporary Redirect",
  308: "308 Permanent Redirect",
  410: "410 Content Deleted",
};
const ERRORS: Record<string, string> = {
  source: "Enter a source path such as /old-post. The home page, /admin and /api can't be redirected.",
  destination: "The destination must be a path on this site (starting with /) or a full https:// address.",
  loop: "A redirect can't point to itself.",
  exists: "A redirect for that source already exists. Edit it instead.",
};

function RedirectForm({ r }: { r?: Redirect }) {
  return (
    <form action={saveRedirect} className="postbox" style={{ padding: "12px 16px", maxWidth: 820 }}>
      {r ? <input type="hidden" name="id" value={r.id} /> : null}
      <h2 style={{ margin: "0 0 8px", fontSize: 14 }}>{r ? "Edit redirect" : "Add New Redirect"}</h2>
      <table className="form-table" role="presentation">
        <tbody>
          <tr>
            <th scope="row"><label htmlFor="source">Source URL</label></th>
            <td><input id="source" name="source" type="text" className="regular-text" required defaultValue={r?.source} placeholder="/old-post" /></td>
          </tr>
          <tr>
            <th scope="row"><label htmlFor="destination">Destination URL</label></th>
            <td><input id="destination" name="destination" type="text" className="regular-text" defaultValue={r?.destination} placeholder="/new-post or https://…" /></td>
          </tr>
          <tr>
            <th scope="row"><label htmlFor="code">Redirection Type</label></th>
            <td>
              <select id="code" name="code" defaultValue={r?.code ?? 301}>
                {REDIRECT_CODES.map((c) => <option key={c} value={c}>{CODE_LABEL[c]}</option>)}
              </select>
            </td>
          </tr>
          <tr>
            <th scope="row"><label htmlFor="note">Note</label></th>
            <td><input id="note" name="note" type="text" className="regular-text" defaultValue={r?.note} /></td>
          </tr>
          <tr>
            <th scope="row">Status</th>
            <td><label><input type="checkbox" name="enabled" defaultChecked={r?.enabled ?? true} /> Active</label></td>
          </tr>
        </tbody>
      </table>
      <p style={{ display: "flex", gap: 8 }}>
        <button className="button button-primary">{r ? "Update Redirect" : "Add Redirect"}</button>
        {r ? <Link href="/admin/redirects" className="button">Cancel</Link> : null}
      </p>
    </form>
  );
}

export default async function RedirectsPage({ searchParams }: { searchParams: SP }) {
  await requireCap("manage_redirects");
  const sp = await searchParams;
  const editId = Number(one(sp.edit)) || null;
  const list = await db.select().from(redirects).orderBy(asc(redirects.source));
  const editing = editId ? (await db.select().from(redirects).where(eq(redirects.id, editId)))[0] : undefined;
  const msg = one(sp.message);
  const err = ERRORS[one(sp.error) ?? ""];

  return (
    <div className="wrap">
      <h1 className="wp-heading-inline">Redirections</h1>
      <hr className="wp-header-end" />
      {msg ? <Notice>{msg === "added" ? "Redirect added." : msg === "updated" ? "Redirect updated." : msg === "deleted" ? "Redirect deleted." : "Redirects updated."}</Notice> : null}
      {err ? <Notice type="error">{err}</Notice> : null}
      <RedirectForm key={editing?.id ?? "new"} r={editing} />
      <p className="description">Old WordPress URLs (dated permalinks, /category/…, the 2023 post slugs) are also redirected in code and don’t need rules here.</p>
      <form action={bulkRedirects}>
        <div className="tablenav top">
          <div className="actions">
            <select name="action" defaultValue="" aria-label="Bulk actions">
              <option value="">Bulk actions</option>
              <option value="activate">Activate</option>
              <option value="deactivate">Deactivate</option>
              <option value="delete">Delete</option>
            </select>
            <button className="button">Apply</button>
          </div>
          <div className="tablenav-pages">{list.length} item{list.length === 1 ? "" : "s"}</div>
        </div>
        <table className="wp-list-table widefat fixed striped">
          <thead>
            <tr>
              <td className="check-column"><input type="checkbox" data-select-all aria-label="Select all" /></td>
              <th className="column-title">From</th>
              <th>To</th>
              <th style={{ width: 170 }}>Type</th>
              <th style={{ width: 90 }}>Status</th>
            </tr>
          </thead>
          <tbody>
            {list.length ? list.map((r) => (
              <tr key={r.id}>
                <th className="check-column"><input type="checkbox" name="ids" value={r.id} aria-label={`Select ${r.source}`} /></th>
                <td className="column-title">
                  <strong><Link href={`/admin/redirects?edit=${r.id}`}>{r.source}</Link></strong>
                  {r.note ? <div className="post-state">{r.note}</div> : null}
                  <div className="row-actions">
                    <span><Link href={`/admin/redirects?edit=${r.id}`}>Edit</Link></span>
                    <span className="trash"><button form={`del-${r.id}`}>Delete</button></span>
                  </div>
                </td>
                <td>{r.code === 410 ? <em>Content deleted</em> : r.destination}</td>
                <td>{CODE_LABEL[r.code] ?? r.code}</td>
                <td>{r.enabled ? "Active" : "Inactive"}</td>
              </tr>
            )) : (
              <tr className="no-items"><td colSpan={5}>No redirections found.</td></tr>
            )}
          </tbody>
        </table>
      </form>
      {list.map((r) => (
        <form key={r.id} id={`del-${r.id}`} action={deleteRedirect} hidden><input type="hidden" name="id" value={r.id} /></form>
      ))}
      <SelectAll />
    </div>
  );
}
