import "server-only";
import { eq } from "drizzle-orm";
import { cacheLife, cacheTag } from "next/cache";
import { permanentRedirect, redirect } from "next/navigation";
import { db } from "@/db";
import { redirects } from "@/db/schema";
import { normalizeSource } from "./redirects";

export const REDIRECTS_TAG = "redirects";

async function enabledRules() {
  "use cache";
  cacheTag(REDIRECTS_TAG);
  cacheLife("days");
  const rows = await db.select().from(redirects).where(eq(redirects.enabled, true));
  return rows.map((r) => ({ source: r.source, destination: r.destination, code: r.code }));
}

/**
 * Redirect manager rules. Checked only when a URL would otherwise be a 404, so normal page
 * views cost nothing extra. Returns when there is no rule (or the rule is "410 deleted").
 */
export async function followRedirect(path: string) {
  const source = normalizeSource(path);
  const rule = (await enabledRules()).find((r) => r.source === source);
  if (!rule || rule.code === 410 || !rule.destination) return;
  if (rule.code === 301 || rule.code === 308) permanentRedirect(rule.destination);
  redirect(rule.destination);
}

/** The enabled rule for a path, or null. Used by the route handler that answers deeper legacy URLs. */
export async function findRedirectRule(path: string) {
  const source = normalizeSource(path);
  return (await enabledRules()).find((r) => r.source === source) ?? null;
}

/** Paths the redirect manager sends elsewhere (or marks 410 gone), so the sitemap can leave them out. */
export async function getRedirectSources() {
  return (await enabledRules()).map((r) => r.source);
}
