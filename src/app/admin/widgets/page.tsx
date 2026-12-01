import type { Metadata } from "next";
import { readMenus } from "@/lib/menus";
import { requireCap } from "@/lib/session";
import { saveWidgets } from "../_actions/settings";
import { Notice, type SP, one } from "../_components/ui";

export const metadata: Metadata = { title: "Widgets" };

export default async function WidgetsPage({ searchParams }: { searchParams: SP }) {
  await requireCap("edit_theme_options");
  const sp = await searchParams;
  const { widgets } = await readMenus();

  return (
    <div className="wrap">
      <h1 className="wp-heading-inline">Widgets</h1>
      <hr className="wp-header-end" />
      {one(sp.updated) ? <Notice>Widgets saved.</Notice> : null}
      <form action={saveWidgets}>
        <div className="menu-columns">
          <div className="postbox">
            <div className="postbox-header"><h2>Footer <span className="menu-location">Text widget</span></h2></div>
            <div className="inside">
              <label className="widget-field">
                About text
                <textarea name="footerAbout" rows={4} className="large-text" defaultValue={widgets.footerAbout} />
              </label>
              <p className="description">Shown under the site name in the footer.</p>
            </div>
          </div>
          <div className="postbox">
            <div className="postbox-header"><h2>After post content <span className="menu-location">Related posts widget</span></h2></div>
            <div className="inside">
              <label>
                <input type="checkbox" name="showRelated" defaultChecked={widgets.showRelated} /> Show “Related guides” under every post
              </label>
            </div>
          </div>
          <div className="postbox">
            <div className="postbox-header"><h2>Before post content <span className="menu-location">Affiliate disclosure</span></h2></div>
            <div className="inside">
              <label className="widget-field">
                Disclosure text
                <textarea name="affiliateDisclosure" rows={3} className="large-text" defaultValue={widgets.affiliateDisclosure} />
              </label>
              <p className="description">Shown at the top of any post that contains an affiliate product box. Leave empty to hide it.</p>
            </div>
          </div>
        </div>
        <p className="submit"><button className="button button-primary">Save widgets</button></p>
      </form>
    </div>
  );
}
