import type { Metadata } from "next";
import Link from "next/link";
import { requireAdministrator } from "@/lib/session";
import { readSettings } from "@/lib/settings";
import { saveSettings } from "../../_actions/settings";
import { Notice, type SP, one } from "../../_components/ui";

export const metadata: Metadata = { title: "Rank Math SEO Settings" };

export default async function SeoSettings({ searchParams }: { searchParams: SP }) {
  await requireAdministrator();
  const sp = await searchParams;
  const s = await readSettings();
  return (
    <div className="wrap">
      <h1>Rank Math SEO: Titles &amp; Publishing</h1>
      {one(sp["settings-updated"]) ? <Notice>Settings saved. Use the <Link href="/admin/seo">SEO Analyzer</Link> to see which posts are below the new score.</Notice> : null}
      <form action={saveSettings}>
        <input type="hidden" name="page" value="seo" />
        <input type="hidden" name="present_seo_min_score" value="1" />
        <input type="hidden" name="present_seo_enforce" value="1" />
        <table className="form-table" role="presentation">
          <tbody>
            <tr>
              <th scope="row"><label htmlFor="seo_min_score">Minimum score to publish</label></th>
              <td>
                <input id="seo_min_score" name="seo_min_score" type="number" min={0} max={100} className="small-text" defaultValue={s.seoMinScore} /> / 100
                <p className="description">Rank Math shows green from 81. The default of 80 keeps every published post in the green zone.</p>
              </td>
            </tr>
            <tr>
              <th scope="row">Enforcement</th>
              <td>
                <label>
                  <input type="checkbox" name="seo_enforce" defaultChecked={s.seoEnforce} /> Block publishing posts below the minimum score
                </label>
                <p className="description">When off, the editor only warns. Pages are never blocked.</p>
              </td>
            </tr>
          </tbody>
        </table>
        <p className="submit"><button className="button button-primary">Save Changes</button></p>
      </form>
    </div>
  );
}
