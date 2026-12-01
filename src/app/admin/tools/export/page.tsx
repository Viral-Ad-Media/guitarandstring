import type { Metadata } from "next";
import { requireAdministrator } from "@/lib/session";

export const metadata: Metadata = { title: "Export" };

export default async function ExportPage() {
  await requireAdministrator();
  return (
    <div className="wrap">
      <h1>Export</h1>
      <p>When you click the button below the site will create a JSON file for you to save to your computer.</p>
      <p>
        It contains your posts, pages, categories, tags, Rank Math fields, redirects, menus and settings. Users and passwords are never exported. Uploaded
        images stay on the site; the file lists them by URL.
      </p>
      <p>Once you’ve saved the file, you can use Tools → Import on this or another copy of the site to bring the content back.</p>
      <h2>Choose what to export</h2>
      <form action="/admin/tools/export/download" method="get">
        <fieldset style={{ display: "grid", gap: 8, margin: "12px 0" }}>
          <label><input type="radio" name="content" value="all" defaultChecked /> All content</label>
          <label><input type="radio" name="content" value="post" /> Posts</label>
          <label><input type="radio" name="content" value="page" /> Pages</label>
        </fieldset>
        <p className="submit"><button className="button button-primary">Download Export File</button></p>
      </form>
    </div>
  );
}
