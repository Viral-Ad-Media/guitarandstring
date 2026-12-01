import type { Metadata } from "next";
import { requireCap } from "@/lib/session";
import { addUser } from "../../_actions/users";
import { Notice, type SP, one } from "../../_components/ui";
import { ROLE_HELP, RoleSelect, userError } from "../../_components/user-form";

export const metadata: Metadata = { title: "Add New User" };

export default async function NewUserPage({ searchParams }: { searchParams: SP }) {
  await requireCap("list_users");
  const err = userError(one((await searchParams).error));
  return (
    <div className="wrap">
      <h1>Add New User</h1>
      {err ? <Notice type="error">{err}</Notice> : null}
      <p>Create a brand new user and add them to this site. Share the password with them privately; they can change it under Profile.</p>
      <form action={addUser}>
        <table className="form-table" role="presentation">
          <tbody>
            <tr><th scope="row"><label htmlFor="email">Email <span className="required">(required)</span></label></th><td><input id="email" name="email" type="email" className="regular-text" required autoComplete="off" /></td></tr>
            <tr><th scope="row"><label htmlFor="name">Name</label></th><td><input id="name" name="name" type="text" className="regular-text" /></td></tr>
            <tr><th scope="row"><label htmlFor="password">Password <span className="required">(required)</span></label></th><td><input id="password" name="password" type="password" className="regular-text" minLength={12} required autoComplete="new-password" /><p className="description">At least 12 characters.</p></td></tr>
            <tr><th scope="row"><label htmlFor="role">Role</label></th><td><RoleSelect value="author" /><p className="description">{ROLE_HELP}</p></td></tr>
          </tbody>
        </table>
        <p className="submit"><button className="button button-primary">Add New User</button></p>
      </form>
    </div>
  );
}
