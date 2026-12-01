import type { Metadata } from "next";
import { eq } from "drizzle-orm";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { db } from "@/db";
import { user } from "@/db/schema";
import { requireCap } from "@/lib/session";
import { ProfileForm } from "../../_components/profile-form";
import { Notice, type SP, one } from "../../_components/ui";
import { userError } from "../../_components/user-form";

export const metadata: Metadata = { title: "Edit User" };

export default async function EditUserPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SP }) {
  const me = await requireCap("list_users");
  const { id } = await params;
  if (id === me.user.id) redirect("/admin/profile");
  const [u] = await db.select().from(user).where(eq(user.id, id));
  if (!u) notFound();
  const sp = await searchParams;
  const err = userError(one(sp.error));
  return (
    <div className="wrap">
      <h1>Edit User {u.name}</h1>
      <p><Link href="/admin/users">← Go to Users</Link></p>
      {one(sp.message) ? <Notice>User updated.</Notice> : null}
      {err ? <Notice type="error">{err}</Notice> : null}
      <ProfileForm u={u} self={false} canChangeRole />
    </div>
  );
}
