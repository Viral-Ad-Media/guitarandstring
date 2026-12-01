import type { Metadata } from "next";
import { requireUser } from "@/lib/session";
import { ProfileForm } from "../_components/profile-form";
import { Notice, type SP, one } from "../_components/ui";
import { userError } from "../_components/user-form";

export const metadata: Metadata = { title: "Profile" };

export default async function ProfilePage({ searchParams }: { searchParams: SP }) {
  const me = await requireUser();
  const sp = await searchParams;
  const err = userError(one(sp.error));
  return (
    <div className="wrap">
      <h1>Profile</h1>
      {one(sp.message) ? <Notice>Profile updated.</Notice> : null}
      {err ? <Notice type="error">{err}</Notice> : null}
      <ProfileForm u={{ ...me.user, role: me.role }} self canChangeRole={false} />
    </div>
  );
}
