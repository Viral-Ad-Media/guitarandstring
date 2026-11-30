import type { Metadata } from "next";
import { readMenus, type MenuLink } from "@/lib/menus";
import { requireCap } from "@/lib/session";
import { resetMenus, saveMenus } from "../_actions/settings";
import { Notice, type SP, one } from "../_components/ui";

export const metadata: Metadata = { title: "Menus" };

/** Existing rows plus three blank ones; empty rows are dropped on save. */
function LinkRows({ prefix, links }: { prefix: string; links: MenuLink[] }) {
  const rows = [...links, { label: "", href: "" }, { label: "", href: "" }, { label: "", href: "" }];
  return (
    <ol className="menu-rows">
      {rows.map((l, i) => (
        <li key={i} className={l.label ? "menu-item-bar" : "menu-item-bar empty"}>
          <label>
            <span className="screen-reader-text">Navigation label</span>
            <input type="text" name={`${prefix}_label`} defaultValue={l.label} placeholder="Navigation Label" />
          </label>
          <label>
            <span className="screen-reader-text">URL</span>
            <input type="text" name={`${prefix}_href`} defaultValue={l.href} placeholder="/page-slug or https://…" />
          </label>
        </li>
      ))}
    </ol>
  );
}

export default async function MenusPage({ searchParams }: { searchParams: SP }) {
  await requireCap("edit_theme_options");
  const sp = await searchParams;
  const menus = await readMenus();
  const footer = [0, 1, 2].map((i) => menus.footer[i] ?? { title: "", links: [] });

  return (
    <div className="wrap">
      <h1 className="wp-heading-inline">Menus</h1>
      <hr className="wp-header-end" />
      {one(sp.updated) ? <Notice>Menus updated. The live site shows the change right away.</Notice> : null}
      {one(sp.reset) ? <Notice>Menus reset to the theme defaults.</Notice> : null}
      <p className="description">
        Edit the links in the site header and footer. Clear a label to remove a link, and use the blank rows to add new ones. Links must start with
        <code>/</code> (a page on this site) or <code>https://</code>.
      </p>
      <form action={saveMenus}>
        <div className="menu-columns">
          <div className="postbox">
            <div className="postbox-header"><h2>Primary Menu <span className="menu-location">Header</span></h2></div>
            <div className="inside"><LinkRows prefix="header" links={menus.header} /></div>
          </div>
          {footer.map((col, i) => (
            <div className="postbox" key={i}>
              <div className="postbox-header"><h2>Footer column {i + 1} <span className="menu-location">Footer</span></h2></div>
              <div className="inside">
                <label className="menu-title-field">
                  Column heading
                  <input type="text" name={`footer${i}_title`} defaultValue={col.title} className="regular-text" />
                </label>
                <LinkRows prefix={`footer${i}`} links={col.links} />
              </div>
            </div>
          ))}
        </div>
        <p className="submit">
          <button className="button button-primary">Save Menu</button>
        </p>
      </form>
      <form action={resetMenus}>
        <button className="button-link-delete">Reset to theme defaults</button>
      </form>
    </div>
  );
}
