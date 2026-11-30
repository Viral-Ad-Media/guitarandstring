import { toRole, type Role } from "@/lib/roles";
import { updateUser } from "../_actions/users";
import { ROLE_HELP, RoleSelect } from "./user-form";

export function ProfileForm({ u, self, canChangeRole }: { u: { id: string; name: string; email: string; role: string | null }; self: boolean; canChangeRole: boolean }) {
  return (
    <form action={updateUser.bind(null, u.id)}>
      <h2>Name</h2>
      <table className="form-table" role="presentation">
        <tbody>
          <tr><th scope="row"><label htmlFor="name">Display name</label></th><td><input id="name" name="name" type="text" className="regular-text" defaultValue={u.name} required /></td></tr>
          <tr>
            <th scope="row"><label htmlFor="role">Role</label></th>
            <td>
              {canChangeRole && !self ? <RoleSelect value={toRole(u.role) as Role} /> : <RoleSelect value={toRole(u.role) as Role} disabled />}
              <p className="description">{self ? "You can't change your own role." : ROLE_HELP}</p>
            </td>
          </tr>
        </tbody>
      </table>
      <h2>Contact Info</h2>
      <table className="form-table" role="presentation">
        <tbody>
          <tr><th scope="row"><label htmlFor="email">Email <span className="required">(required)</span></label></th><td><input id="email" name="email" type="email" className="regular-text" defaultValue={u.email} required /></td></tr>
        </tbody>
      </table>
      <h2>Account Management</h2>
      <table className="form-table" role="presentation">
        <tbody>
          {self ? <tr><th scope="row"><label htmlFor="current">Current password</label></th><td><input id="current" name="current" type="password" className="regular-text" autoComplete="current-password" /><p className="description">Needed only to set a new password.</p></td></tr> : null}
          <tr><th scope="row"><label htmlFor="pass1">New Password</label></th><td><input id="pass1" name="pass1" type="password" className="regular-text" minLength={12} autoComplete="new-password" /><p className="description">Leave blank to keep the current password. At least 12 characters.</p></td></tr>
          <tr><th scope="row"><label htmlFor="pass2">Repeat New Password</label></th><td><input id="pass2" name="pass2" type="password" className="regular-text" autoComplete="new-password" /></td></tr>
        </tbody>
      </table>
      <p className="submit"><button className="button button-primary">{self ? "Update Profile" : "Update User"}</button></p>
    </form>
  );
}
