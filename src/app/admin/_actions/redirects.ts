"use server";

import { eq, inArray } from "drizzle-orm";
import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { redirects } from "@/db/schema";
import { REDIRECTS_TAG } from "@/lib/redirect-rules";
import { REDIRECT_CODES, normalizeSource, validDestination } from "@/lib/redirects";
import { requireCap } from "@/lib/session";

function read(form: FormData) {
  const source = normalizeSource(String(form.get("source") ?? ""));
  const code = Number(form.get("code"));
  const destination = String(form.get("destination") ?? "").trim();
  return {
    source,
    destination: code === 410 ? "" : destination,
    code: (REDIRECT_CODES as readonly number[]).includes(code) ? code : 301,
    enabled: form.get("enabled") !== null,
    note: String(form.get("note") ?? "").trim().slice(0, 200),
  };
}

function problem(r: ReturnType<typeof read>) {
  if (r.source === "/" || r.source.startsWith("/admin") || r.source.startsWith("/api") || r.source.startsWith("/_next")) return "source";
  if (r.code !== 410 && !validDestination(r.destination)) return "destination";
  if (r.code !== 410 && r.destination.toLowerCase() === r.source) return "loop";
  return null;
}

export async function saveRedirect(form: FormData) {
  await requireCap("manage_redirects");
  const id = Number(form.get("id")) || null;
  const r = read(form);
  const bad = problem(r);
  if (bad) redirect(`/admin/redirects?${id ? `edit=${id}&` : ""}error=${bad}`);
  const [clash] = await db.select({ id: redirects.id }).from(redirects).where(eq(redirects.source, r.source));
  if (clash && clash.id !== id) redirect(`/admin/redirects?${id ? `edit=${id}&` : ""}error=exists`);
  if (id) await db.update(redirects).set(r).where(eq(redirects.id, id));
  else await db.insert(redirects).values(r);
  updateTag(REDIRECTS_TAG);
  redirect(`/admin/redirects?message=${id ? "updated" : "added"}`);
}

export async function bulkRedirects(form: FormData) {
  await requireCap("manage_redirects");
  const ids = form.getAll("ids").map(Number).filter(Boolean);
  const action = String(form.get("action") ?? "");
  if (ids.length) {
    if (action === "delete") await db.delete(redirects).where(inArray(redirects.id, ids));
    if (action === "activate" || action === "deactivate") await db.update(redirects).set({ enabled: action === "activate" }).where(inArray(redirects.id, ids));
  }
  updateTag(REDIRECTS_TAG);
  redirect("/admin/redirects?message=bulk");
}

export async function deleteRedirect(form: FormData) {
  await requireCap("manage_redirects");
  await db.delete(redirects).where(eq(redirects.id, Number(form.get("id"))));
  updateTag(REDIRECTS_TAG);
  redirect("/admin/redirects?message=deleted");
}
