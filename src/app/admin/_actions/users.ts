"use server";

import { and, eq, inArray, ne } from "drizzle-orm";
import { hashPassword, verifyPassword } from "better-auth/crypto";
import { redirect } from "next/navigation";
import { db } from "@/db";
import { account, session as sessions, user } from "@/db/schema";
import { can, toRole } from "@/lib/roles";
import { requireCap, requireUser } from "@/lib/session";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function role(v: FormDataEntryValue | null) {
  return toRole(v);
}

export async function addUser(form: FormData) {
  await requireCap("list_users");
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const name = String(form.get("name") ?? "").trim() || email.split("@")[0];
  const password = String(form.get("password") ?? "");
  if (!EMAIL_RE.test(email)) redirect("/admin/users/new?error=email");
  if (password.length < 12) redirect("/admin/users/new?error=password");
  const [exists] = await db.select({ id: user.id }).from(user).where(eq(user.email, email));
  if (exists) redirect("/admin/users/new?error=exists");

  const id = crypto.randomUUID().replace(/-/g, "");
  await db.transaction(async (tx) => {
    await tx.insert(user).values({ id, name, email, emailVerified: true, role: role(form.get("role")) });
    await tx.insert(account).values({
      id: crypto.randomUUID().replace(/-/g, ""),
      accountId: id,
      providerId: "credential",
      userId: id,
      password: await hashPassword(password),
      updatedAt: new Date(),
    });
  });
  redirect("/admin/users?message=added");
}

export async function updateUser(id: string, form: FormData) {
  const me = await requireUser();
  const self = me.user.id === id;
  const isAdmin = can(me.role, "list_users");
  if (!self && !isAdmin) redirect("/admin?error=forbidden");
  const back = self ? "/admin/profile" : `/admin/users/${id}`;

  const name = String(form.get("name") ?? "").trim();
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  if (!name) redirect(`${back}?error=name`);
  if (!EMAIL_RE.test(email)) redirect(`${back}?error=email`);
  const [clash] = await db.select({ id: user.id }).from(user).where(and(eq(user.email, email), ne(user.id, id)));
  if (clash) redirect(`${back}?error=exists`);

  const patch: { name: string; email: string; role?: string } = { name, email };
  // Administrators can change other people's role, never their own (so the site always keeps one).
  if (isAdmin && !self && form.get("role")) patch.role = role(form.get("role"));
  await db.update(user).set(patch).where(eq(user.id, id));

  const password = String(form.get("pass1") ?? "");
  if (password) {
    if (password.length < 12) redirect(`${back}?error=password`);
    if (password !== String(form.get("pass2") ?? "")) redirect(`${back}?error=mismatch`);
    if (self) {
      const [acc] = await db.select().from(account).where(and(eq(account.userId, id), eq(account.providerId, "credential")));
      const current = String(form.get("current") ?? "");
      if (!acc?.password || !(await verifyPassword({ hash: acc.password, password: current }))) redirect(`${back}?error=current`);
    }
    const hash = await hashPassword(password);
    const updated = await db
      .update(account)
      .set({ password: hash })
      .where(and(eq(account.userId, id), eq(account.providerId, "credential")))
      .returning({ id: account.id });
    if (!updated.length) {
      await db.insert(account).values({
        id: crypto.randomUUID().replace(/-/g, ""),
        accountId: id,
        providerId: "credential",
        userId: id,
        password: hash,
        updatedAt: new Date(),
      });
    }
    // Sign the user out everywhere else after a password change.
    if (!self) await db.delete(sessions).where(eq(sessions.userId, id));
  }
  redirect(`${back}?message=updated`);
}

export async function deleteUser(id: string) {
  const me = await requireCap("list_users");
  if (me.user.id === id) redirect("/admin/users?error=self");
  await db.delete(user).where(eq(user.id, id));
  redirect("/admin/users?message=deleted");
}

/** Users list bulk actions: change role or delete. Never touches the current user. */
export async function bulkUsers(form: FormData) {
  const me = await requireCap("list_users");
  const ids = form.getAll("users").map(String).filter((id) => id && id !== me.user.id);
  const action = String(form.get("action") ?? "");
  if (ids.length && action.startsWith("role:")) {
    await db.update(user).set({ role: toRole(action.slice(5)) }).where(inArray(user.id, ids));
  } else if (ids.length && action === "delete") {
    await db.delete(user).where(inArray(user.id, ids));
  }
  redirect("/admin/users?message=bulk");
}
