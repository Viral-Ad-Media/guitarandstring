"use server";

import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { settings } from "@/db/schema";
import { inArray } from "drizzle-orm";
import { requireAdministrator, requireCap } from "@/lib/session";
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

function links(form: FormData, prefix: string) {
  const labels = form.getAll(`${prefix}_label`).map(String);
  const hrefs = form.getAll(`${prefix}_href`).map(String);
  return labels
    .map((label, i) => ({ label: label.trim(), href: (hrefs[i] ?? "").trim() }))
    .filter((l) => l.label && /^(\/|https:\/\/)/.test(l.href));
}

async function put(key: string, value: string) {
  await db.insert(settings).values({ key, value }).onConflictDoUpdate({ target: settings.key, set: { value } });
}

/** Appearance → Menus: the header menu and the three footer columns. */
export async function saveMenus(form: FormData) {
  await requireCap("edit_theme_options");
  await put("menu_header", JSON.stringify(links(form, "header")));
  const footer = [0, 1, 2].map((i) => ({ title: String(form.get(`footer${i}_title`) ?? "").trim(), links: links(form, `footer${i}`) })).filter((c) => c.title || c.links.length);
  await put("menu_footer", JSON.stringify(footer));
  updateTag(SETTINGS_TAG);
  redirect("/admin/menus?updated=1");
}

/** Appearance → Widgets. */
export async function saveWidgets(form: FormData) {
  await requireCap("edit_theme_options");
  await put(
    "widgets",
    JSON.stringify({
      footerAbout: String(form.get("footerAbout") ?? "").trim(),
      showRelated: !!form.get("showRelated"),
      affiliateDisclosure: String(form.get("affiliateDisclosure") ?? "").trim(),
    }),
  );
  updateTag(SETTINGS_TAG);
  redirect("/admin/widgets?updated=1");
}

export async function resetMenus() {
  await requireCap("edit_theme_options");
  await db.delete(settings).where(inArray(settings.key, ["menu_header", "menu_footer"]));
  updateTag(SETTINGS_TAG);
  redirect("/admin/menus?reset=1");
}
