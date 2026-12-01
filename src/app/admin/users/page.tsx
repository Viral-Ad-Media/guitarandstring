import type { Metadata } from "next";
import { count, desc, eq } from "drizzle-orm";
import Link from "next/link";
import { db } from "@/db";
import { posts, user } from "@/db/schema";
import { ROLES, ROLE_LABELS, toRole } from "@/lib/roles";
import { requireCap } from "@/lib/session";
import { bulkUsers, deleteUser } from "../_actions/users";
import { SelectAll } from "../_components/select-all";
import { Notice, type SP, one } from "../_components/ui";
import { userError } from "../_components/user-form";

export const metadata: Metadata = { title: "Users" };

export default async function UsersPage({ searchParams }: { searchParams: SP }) {
  const me = await requireCap("list_users");
  const sp = await searchParams;
  const roleFilter = one(sp.role);
  const q = one(sp.s)?.trim().toLowerCase() ?? "";
  const all = await db.select().from(user).orderBy(desc(user.createdAt));
  const postCounts = await db.select({ id: posts.authorId, n: count() }).from(posts).where(eq(posts.type, "post")).groupBy(posts.authorId);
  const list = all.filter((u) => (!roleFilter || toRole(u.role) === roleFilter) && (!q || `${u.name} ${u.email}`.toLowerCase().includes(q)));
  const msg = one(sp.message);

  return (
    <div className="wrap">
      <h1 className="wp-heading-inline">Users</h1>
      <Link href="/admin/users/new" className="page-title-action">Add New User</Link>
      <hr className="wp-header-end" />
      {msg ? <Notice>{msg === "added" ? "New user created." : msg === "deleted" ? "User deleted." : "Users updated."}</Notice> : null}
      {userError(one(sp.error)) ? <Notice type="error">{userError(one(sp.error))}</Notice> : null}
      <ul className="subsubsub">
        <li><Link href="/admin/users" className={!roleFilter ? "current" : undefined}>All <span className="count">({all.length})</span></Link></li>
        {ROLES.filter((r) => all.some((u) => toRole(u.role) === r)).map((r) => (
          <li key={r}><Link href={`/admin/users?role=${r}`} className={roleFilter === r ? "current" : undefined}>{ROLE_LABELS[r]} <span className="count">({all.filter((u) => toRole(u.role) === r).length})</span></Link></li>
        ))}
      </ul>
      <form className="search-box" action="/admin/users">
        <input type="search" name="s" defaultValue={q} aria-label="Search Users" />
        <button className="button">Search Users</button>
      </form>
      <form action={bulkUsers}>
        <div className="tablenav top">
          <div className="actions">
            <select name="action" defaultValue="" aria-label="Bulk actions">
              <option value="">Bulk actions</option>
              <option value="delete">Delete</option>
              <optgroup label="Change role to…">
                {ROLES.map((r) => <option key={r} value={`role:${r}`}>{ROLE_LABELS[r]}</option>)}
              </optgroup>
            </select>
            <button className="button">Apply</button>
          </div>
          <div className="tablenav-pages">{list.length} item{list.length === 1 ? "" : "s"}</div>
        </div>
        <table className="wp-list-table widefat fixed striped">
          <thead>
            <tr>
              <td className="check-column"><input type="checkbox" data-select-all aria-label="Select all" /></td>
              <th className="column-name">Username</th>
              <th className="hide-mobile">Email</th>
              <th className="column-role">Role</th>
              <th className="column-posts">Posts</th>
            </tr>
          </thead>
          <tbody>
            {list.map((u) => (
              <tr key={u.id}>
                <th className="check-column" scope="row">{u.id === me.user.id ? null : <input type="checkbox" name="users" value={u.id} aria-label={`Select ${u.name}`} />}</th>
                <td className="column-name">
                  <strong><Link href={u.id === me.user.id ? "/admin/profile" : `/admin/users/${u.id}`}>{u.name}</Link></strong>
                  <div className="row-actions">
                    <span><Link href={u.id === me.user.id ? "/admin/profile" : `/admin/users/${u.id}`}>Edit</Link></span>
                    {u.id !== me.user.id ? <span className="delete"><button form={`del-${u.id}`}>Delete</button></span> : null}
                  </div>
                </td>
                <td className="hide-mobile"><a href={`mailto:${u.email}`}>{u.email}</a></td>
                <td className="column-role">{ROLE_LABELS[toRole(u.role)]}</td>
                <td className="column-posts">{postCounts.find((c) => c.id === u.id)?.n ?? 0}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </form>
      {list.filter((u) => u.id !== me.user.id).map((u) => (
        <form key={u.id} id={`del-${u.id}`} action={deleteUser.bind(null, u.id)} hidden />
      ))}
      <SelectAll />
    </div>
  );
}
