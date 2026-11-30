"use server";

import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { settings } from "@/db/schema";
import { requireAdministrator } from "@/lib/session";
import { SETTINGS_TAG } from "@/lib/settings";

const KEYS = ["blogname", "blogdescription", "seo_min_score", "seo_enforce", "posts_per_page"] as const;

export async function saveSettings(form: FormData) {
  await requireAdministrator();
  const page = String(form.get("page") ?? "general");
  for (const key of KEYS) {
    if (!form.has(`present_${key}`)) continue; // only fields shown on this settings screen
    let value = String(form.get(key) ?? "").trim();
    if (key === "seo_enforce") value = form.get(key) ? "1" : "0";
    if (key === "seo_min_score") value = String(Math.min(100, Math.max(0, Math.round(Number(value) || 0))));
    if (key === "posts_per_page") value = String(Math.min(200, Math.max(5, Math.round(Number(value) || 20))));
    await db.insert(settings).values({ key, value }).onConflictDoUpdate({ target: settings.key, set: { value } });
  }
  updateTag(SETTINGS_TAG);
  redirect(`/admin/settings${page === "seo" ? "/seo" : ""}?settings-updated=1`);
}
