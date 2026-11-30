import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "./auth";
import { can, toRole, type Capability } from "./roles";

/** Read the session for this request. Call only from dynamic (request-time) code. */
export async function getSession() {
  return auth.api.getSession({ headers: await headers() });
}

/** Any signed-in user. Redirects to /login otherwise. */
export async function requireUser() {
  const session = await getSession();
  if (!session) redirect("/login");
  return { ...session, role: toRole(session.user.role) };
}

/** Signed-in user with a capability, or a redirect to the dashboard. */
export async function requireCap(cap: Capability) {
  const session = await requireUser();
  if (!can(session.role, cap)) redirect("/admin?error=forbidden");
  return session;
}

/** Anyone who can write posts (contributor and up). */
export async function requireAdmin() {
  return requireCap("edit_posts");
}

/** Users, settings and tools: administrators only, like `manage_options` in WordPress. */
export async function requireAdministrator() {
  return requireCap("manage_options");
}
