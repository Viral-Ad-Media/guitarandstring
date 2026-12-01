/**
 * WordPress's five default roles and the capabilities this admin checks.
 *
 *   administrator  everything, including users, settings and tools
 *   editor         all posts and pages (anyone's), categories, tags, media, menus, redirects
 *   author         writes, publishes and deletes their own posts, uploads media
 *   contributor    writes their own drafts; an editor publishes them
 *   subscriber     can only edit their own profile
 */
export const ROLES = ["administrator", "editor", "author", "contributor", "subscriber"] as const;
export type Role = (typeof ROLES)[number];

export const ROLE_LABELS: Record<Role, string> = {
  administrator: "Administrator",
  editor: "Editor",
  author: "Author",
  contributor: "Contributor",
  subscriber: "Subscriber",
};

export type Capability =
  | "manage_options" // settings, tools, import/export
  | "list_users" // users screens
  | "edit_theme_options" // menus, widgets
  | "manage_redirects"
  | "edit_pages"
  | "edit_others_posts"
  | "publish_posts"
  | "edit_posts"
  | "upload_files"
  | "manage_categories"
  | "read";

const CAPS: Record<Role, Capability[]> = {
  administrator: ["manage_options", "list_users", "edit_theme_options", "manage_redirects", "edit_pages", "edit_others_posts", "publish_posts", "edit_posts", "upload_files", "manage_categories", "read"],
  editor: ["edit_theme_options", "manage_redirects", "edit_pages", "edit_others_posts", "publish_posts", "edit_posts", "upload_files", "manage_categories", "read"],
  author: ["publish_posts", "edit_posts", "upload_files", "read"],
  contributor: ["edit_posts", "read"],
  subscriber: ["read"],
};

export function toRole(v: unknown): Role {
  return (ROLES as readonly string[]).includes(String(v)) ? (v as Role) : "subscriber";
}

export function can(role: unknown, cap: Capability): boolean {
  return CAPS[toRole(role)].includes(cap);
}
