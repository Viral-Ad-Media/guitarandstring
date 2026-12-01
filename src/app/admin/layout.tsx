import type { Metadata } from "next";
import { and, eq, lt, or, isNull } from "drizzle-orm";
import { Suspense } from "react";
import { db } from "@/db";
import { posts } from "@/db/schema";
import { requireUser } from "@/lib/session";
import { readSettings } from "@/lib/settings";
import { AdminFrame } from "./_components/admin-frame";
import "./admin.css";
import "../content-blocks.css";

export const metadata: Metadata = { title: { default: "Dashboard", template: "%s ‹ Admin" }, robots: { index: false } };

async function Chrome({ children }: { children: React.ReactNode }) {
  const session = await requireUser();
  const settings = await readSettings();
  const low = await db
    .select({ id: posts.id })
    .from(posts)
    .where(and(eq(posts.type, "post"), eq(posts.status, "published"), or(isNull(posts.seoScore), lt(posts.seoScore, settings.seoMinScore))));
  return (
    <AdminFrame
      user={{ name: session.user.name, email: session.user.email }}
      role={session.role}
      siteName={settings.blogname}
      belowThreshold={low.length}
    >
      {children}
    </AdminFrame>
  );
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <Suspense fallback={<div className="wp-admin" />}>
      <Chrome>{children}</Chrome>
    </Suspense>
  );
}
