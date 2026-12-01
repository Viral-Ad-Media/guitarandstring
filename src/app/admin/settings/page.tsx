import type { Metadata } from "next";
import { requireAdministrator } from "@/lib/session";
import { readSettings } from "@/lib/settings";
import { site } from "@/lib/site";
import { saveSettings } from "../_actions/settings";
import { Notice, type SP, one } from "../_components/ui";

export const metadata: Metadata = { title: "General Settings" };

export default async function GeneralSettings({ searchParams }: { searchParams: SP }) {
  await requireAdministrator();
  const sp = await searchParams;
  const s = await readSettings();
  return (
    <div className="wrap">
      <h1>General Settings</h1>
      {one(sp["settings-updated"]) ? <Notice>Settings saved.</Notice> : null}
      <form action={saveSettings}>
        <input type="hidden" name="page" value="general" />
        {["blogname", "blogdescription", "posts_per_page"].map((k) => <input key={k} type="hidden" name={`present_${k}`} value="1" />)}
        <table className="form-table" role="presentation">
          <tbody>
            <tr>
              <th scope="row"><label htmlFor="blogname">Site Title</label></th>
              <td><input id="blogname" name="blogname" type="text" className="regular-text" defaultValue={s.blogname} /></td>
            </tr>
            <tr>
              <th scope="row"><label htmlFor="blogdescription">Tagline</label></th>
              <td>
                <input id="blogdescription" name="blogdescription" type="text" className="large-text" defaultValue={s.blogdescription} />
                <p className="description">In a few words, explain what this site is about. Used in the footer and search results.</p>
              </td>
            </tr>
            <tr>
              <th scope="row">Site Address (URL)</th>
              <td>
                <code>{site.url}</code>
                <p className="description">Set by the <code>NEXT_PUBLIC_SITE_URL</code> environment variable.</p>
              </td>
            </tr>
            <tr>
              <th scope="row"><label htmlFor="posts_per_page">Blog pages show at most</label></th>
              <td><input id="posts_per_page" name="posts_per_page" type="number" min={5} max={200} className="small-text" defaultValue={s.postsPerPage} /> posts (admin lists)</td>
            </tr>
            <tr>
              <th scope="row">Timezone</th>
              <td><span>UTC</span><p className="description">Dates in the dashboard are shown in UTC.</p></td>
            </tr>
          </tbody>
        </table>
        <p className="submit"><button className="button button-primary">Save Changes</button></p>
      </form>
    </div>
  );
}
