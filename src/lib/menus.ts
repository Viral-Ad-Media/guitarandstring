import "server-only";
import { cacheLife, cacheTag } from "next/cache";
import { inArray } from "drizzle-orm";
import { db } from "@/db";
import { settings } from "@/db/schema";
import { site } from "./site";
import { SETTINGS_TAG } from "./settings";

export type MenuLink = { label: string; href: string };
export type FooterColumn = { title: string; links: MenuLink[] };
export type Widgets = {
  /** Footer "About" text widget. */
  footerAbout: string;
  /** Show the "Related guides" block under posts. */
  showRelated: boolean;
  /** Affiliate disclosure shown above every post that has an affiliate box. */
  affiliateDisclosure: string;
};
export type Menus = { header: MenuLink[]; footer: FooterColumn[]; widgets: Widgets };

export const DEFAULT_MENUS: Menus = {
  header: site.nav.map((n) => ({ label: n.label, href: n.href })),
  footer: [
    { title: "Topics", links: [{ href: "/acoustic", label: "Acoustic" }, { href: "/electric", label: "Electric" }, { href: "/reviews", label: "Reviews" }, { href: "/spanish", label: "Español" }] },
    { title: "String care", links: [{ href: "/how-to-change-guitar-strings", label: "Change your strings" }, { href: "/how-to-choose-guitar-string-gauge", label: "Choose a string gauge" }, { href: "/coated-vs-uncoated-guitar-strings", label: "Coated or uncoated" }] },
    { title: "Site", links: [{ href: "/blog", label: "All guides" }, { href: "/about-author", label: "About" }] },
  ],
  widgets: {
    footerAbout: site.description,
    showRelated: true,
    affiliateDisclosure: "This guide contains affiliate links. If you buy through them we may earn a small commission, at no extra cost to you.",
  },
};

const isLink = (l: unknown): l is MenuLink =>
  !!l && typeof (l as MenuLink).label === "string" && typeof (l as MenuLink).href === "string" && /^(\/|https:\/\/)/.test((l as MenuLink).href);

export function parseMenus(rows: { key: string; value: string }[]): Menus {
  const m = new Map(rows.map((r) => [r.key, r.value]));
  const json = <T,>(k: string): T | undefined => {
    try {
      return m.has(k) ? (JSON.parse(m.get(k)!) as T) : undefined;
    } catch {
      return undefined;
    }
  };
  const header = json<unknown[]>("menu_header")?.filter(isLink) ?? DEFAULT_MENUS.header;
  const footer =
    json<FooterColumn[]>("menu_footer")
      ?.filter((c) => c && typeof c.title === "string" && Array.isArray(c.links))
      .map((c) => ({ title: c.title, links: c.links.filter(isLink) })) ?? DEFAULT_MENUS.footer;
  const w = json<Partial<Widgets>>("widgets") ?? {};
  return {
    header,
    footer,
    widgets: {
      footerAbout: typeof w.footerAbout === "string" ? w.footerAbout : DEFAULT_MENUS.widgets.footerAbout,
      showRelated: typeof w.showRelated === "boolean" ? w.showRelated : DEFAULT_MENUS.widgets.showRelated,
      affiliateDisclosure: typeof w.affiliateDisclosure === "string" ? w.affiliateDisclosure : DEFAULT_MENUS.widgets.affiliateDisclosure,
    },
  };
}

const KEYS = ["menu_header", "menu_footer", "widgets"];

export async function readMenus() {
  return parseMenus(await db.select().from(settings).where(inArray(settings.key, KEYS)));
}

/** Cached for the public site; saving menus or widgets refreshes it. */
export async function getMenus(): Promise<Menus> {
  "use cache";
  cacheTag(SETTINGS_TAG);
  cacheLife("hours");
  return parseMenus(await db.select().from(settings).where(inArray(settings.key, KEYS)));
}
