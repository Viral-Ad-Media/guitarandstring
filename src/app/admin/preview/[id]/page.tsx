import type { Metadata } from "next";
import { eq } from "drizzle-orm";
import { notFound, redirect } from "next/navigation";
import { db } from "@/db";
import { posts } from "@/db/schema";
import { can } from "@/lib/roles";
import { requireAdmin } from "@/lib/session";

export const metadata: Metadata = { title: "Preview", robots: { index: false } };

/** Draft preview, styled like the public article. Only signed-in editors can see it. */
export default async function PreviewPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await requireAdmin();
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const [post] = await db.select().from(posts).where(eq(posts.id, id));
  if (!post) notFound();
  if (post.authorId !== session.user.id && !can(session.role, "edit_others_posts")) redirect("/admin?error=forbidden");
  return (
    <div style={{ background: "var(--background)", minHeight: "100vh", position: "fixed", inset: 0, overflow: "auto", zIndex: 100000 }}>
      <div style={{ background: "#1d2327", color: "#fff", padding: "8px 16px", fontSize: 13 }}>Preview of a {post.status} {post.type}. Changes are not live until published.</div>
      <article lang={post.lang} className="wrap" style={{ paddingTop: 48, paddingBottom: 96 }}>
        <h1 className="font-serif text-4xl font-semibold tracking-tight md:text-5xl" style={{ maxWidth: "20ch" }}>{post.title}</h1>
        {post.featuredImage ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={post.featuredImage} alt="" style={{ marginTop: 32, maxHeight: 420, width: "100%", objectFit: "cover", borderRadius: 20 }} />
        ) : null}
        <div className="prose prose-stone mt-10 max-w-[70ch] dark:prose-invert prose-lg" dangerouslySetInnerHTML={{ __html: post.contentHtml }} />
      </article>
    </div>
  );
}
