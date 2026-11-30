import type { Metadata } from "next";
import { desc, eq } from "drizzle-orm";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { db } from "@/db";
import { postRevisions, posts, user } from "@/db/schema";
import { can } from "@/lib/roles";
import { requireAdmin } from "@/lib/session";
import { htmlToText } from "@/lib/seo/analyzer";
import { restoreRevision } from "../../../_actions/posts";
import { Notice, wpDate } from "../../../_components/ui";

export const metadata: Metadata = { title: "Revisions" };

function diffWords(a: string, b: string) {
  const aw = new Set(a.split(/\s+/));
  const bw = new Set(b.split(/\s+/));
  return { added: [...bw].filter((w) => w && !aw.has(w)).length, removed: [...aw].filter((w) => w && !bw.has(w)).length };
}

export default async function RevisionsPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireAdmin();
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const [post] = await db.select().from(posts).where(eq(posts.id, id));
  if (!post) notFound();
  if (post.authorId !== session.user.id && !can(session.role, "edit_others_posts")) redirect("/admin?error=forbidden");
  const revs = await db
    .select({ r: postRevisions, author: user.name })
    .from(postRevisions)
    .leftJoin(user, eq(user.id, postRevisions.authorId))
    .where(eq(postRevisions.postId, id))
    .orderBy(desc(postRevisions.createdAt));
  const currentText = htmlToText(post.contentHtml);

  return (
    <div className="wrap">
      <h1>Compare Revisions of &ldquo;<Link href={`/admin/${post.type}s/${post.id}`}>{post.title}</Link>&rdquo;</h1>
      <p><Link href={`/admin/${post.type}s/${post.id}`}>← Go to editor</Link></p>
      <Notice type="info">Every save keeps the previous version here. Restoring one saves the current version as a revision first, so nothing is lost.</Notice>
      {revs.length === 0 ? <p>No revisions yet. They appear after the first time this {post.type} is changed.</p> : null}
      {revs.map(({ r, author }) => {
        const text = htmlToText(r.contentHtml);
        const d = diffWords(text, currentText);
        return (
          <div key={r.id} className="postbox">
            <div className="postbox-header">
              <h2>{wpDate(r.createdAt)} by {author ?? "Unknown"} <span style={{ fontWeight: 400, color: "var(--wp-muted)" }}>· {r.note}</span></h2>
              <form action={restoreRevision} style={{ paddingRight: 12 }}>
                <input type="hidden" name="revision" value={r.id} />
                <button className="button">Restore This Revision</button>
              </form>
            </div>
            <div className="inside">
              <p><strong>Title:</strong> {r.title}{r.title !== post.title ? <em style={{ color: "var(--wp-muted)" }}> (now &ldquo;{post.title}&rdquo;)</em> : null}</p>
              <p><strong>Focus keyword:</strong> {r.focusKeyword ?? "—"} · <strong>Changes since:</strong> <span style={{ color: "var(--wp-green)" }}>+{d.added}</span> / <span style={{ color: "var(--wp-red)" }}>−{d.removed}</span> words</p>
              <details>
                <summary style={{ cursor: "pointer" }}>Show content ({text.split(/\s+/).length} words)</summary>
                <div className="prose" style={{ maxWidth: "70ch", marginTop: 12 }} dangerouslySetInnerHTML={{ __html: r.contentHtml }} />
              </details>
            </div>
          </div>
        );
      })}
    </div>
  );
}
