import { ROLES, ROLE_LABELS, type Role } from "@/lib/roles";

const ERRORS: Record<string, string> = {
  email: "Please enter a valid email address.",
  exists: "That email address is already used by another account.",
  password: "Passwords must be at least 12 characters.",
  mismatch: "The two passwords don't match.",
  current: "Your current password is not correct.",
  name: "Please enter a name.",
  self: "You can't delete your own account.",
};
export const userError = (e?: string) => (e ? ERRORS[e] : undefined);

export function RoleSelect({ value, disabled }: { value: Role; disabled?: boolean }) {
  return (
    <select name="role" id="role" defaultValue={value} disabled={disabled}>
      {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}
    </select>
  );
}

export const ROLE_HELP =
  "Administrator: everything. Editor: all posts, pages, media, categories, menus and redirects. Author: writes and publishes their own posts. Contributor: writes drafts an editor publishes. Subscriber: profile only.";
