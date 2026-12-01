import type { Metadata } from "next";
import Link from "next/link";
import { requireAdministrator } from "@/lib/session";
import { readSettings } from "@/lib/settings";
import { importContent } from "../../_actions/tools";
import { Notice, type SP, one } from "../../_components/ui";

export const metadata: Metadata = { title: "Import" };

export default async function ImportPage({ searchParams }: { searchParams: SP }) {
  await requireAdministrator();
  const sp = await searchParams;
  const settings = await readSettings();
  const added = one(sp.added);
  const error = one(sp.error);

  return (
    <div className="wrap">
      <h1>Import</h1>
      {added != null ? (
        <Notice>
          <p>
            All done. {added} item{added === "1" ? "" : "s"} imported, {one(sp.skipped)} skipped because a post with the same permalink already exists
            {Number(one(sp.redirects)) ? `, ${one(sp.redirects)} redirects added` : ""}. <Link href="/admin/posts">Go to Posts</Link>
          </p>
          {Number(one(sp.drafted)) ? <p>{one(sp.drafted)} post{one(sp.drafted) === "1" ? " was" : "s were"} saved as draft because the Rank Math score is below {settings.seoMinScore}. Open the <Link href="/admin/seo">SEO Analyzer</Link> to fix them.</p> : null}
        </Notice>
      ) : null}
      {error ? <Notice type="error">{error === "nofile" ? "Choose a file to import." : decodeURIComponent(error)}</Notice> : null}
      <p>Bring content in from a WordPress site or from another copy of this site.</p>
      <table className="wp-list-table widefat fixed striped" style={{ maxWidth: 820, margin: "16px 0" }}>
        <thead><tr><th style={{ width: 200 }}>Importer</th><th>Description</th></tr></thead>
        <tbody>
          <tr>
            <td><strong>WordPress</strong></td>
            <td>Posts, pages, categories and tags from a WordPress export file (WordPress → Tools → Export → All content). Rank Math and Yoast titles, descriptions and focus keywords come along. Images keep their original URLs.</td>
          </tr>
          <tr>
            <td><strong>Guitar and String (JSON)</strong></td>
            <td>A file from <Link href="/admin/tools/export">Tools → Export</Link>, including redirects.</td>
          </tr>
        </tbody>
      </table>
      <form action={importContent} className="postbox" style={{ padding: "12px 16px", maxWidth: 820 }}>
        <p><label htmlFor="upload">Choose a file from your computer:</label> (Maximum size: 4 MB)</p>
        <p><input type="file" id="upload" name="import" accept=".xml,.json,application/xml,text/xml,application/json" required /></p>
        <p className="description">Existing posts are never overwritten: anything whose permalink is already used is skipped. Published posts that score below {settings.seoMinScore} arrive as drafts.</p>
        <p className="submit"><button className="button button-primary">Upload file and import</button></p>
      </form>
    </div>
  );
}
