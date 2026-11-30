"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";

export function ResetPasswordForm() {
  const router = useRouter();
  const params = useSearchParams();
  const token = params.get("token");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!token || params.get("error")) {
    return (
      <>
        <div id="login_error" role="alert">Your password reset link appears to be invalid or has expired. Please request a new link below.</div>
        <p id="nav"><Link href="/login/lost-password">Get a new password reset link</Link></p>
      </>
    );
  }

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const pass1 = String(form.get("pass1"));
    if (pass1 !== String(form.get("pass2"))) return setError("The passwords do not match.");
    if (pass1.length < 12) return setError("Use at least 12 characters.");
    setPending(true);
    setError(null);
    const { error } = await authClient.resetPassword({ newPassword: pass1, token: token! });
    setPending(false);
    if (error) return setError(error.message || "Could not reset the password. The link may have expired.");
    router.push("/login?reset=1");
  }

  return (
    <>
      <p className="message">Enter your new password below.</p>
      {error ? <div id="login_error" role="alert"><strong>Error:</strong> {error}</div> : null}
      <form onSubmit={onSubmit} name="resetpassform">
        <p>
          <label htmlFor="pass1">New password</label>
          <input id="pass1" name="pass1" type="password" required minLength={12} autoComplete="new-password" autoFocus />
        </p>
        <p>
          <label htmlFor="pass2">Confirm new password</label>
          <input id="pass2" name="pass2" type="password" required minLength={12} autoComplete="new-password" />
        </p>
        <p className="description" style={{ marginBottom: 16 }}>Hint: use at least 12 characters. A short sentence is easy to remember and hard to guess.</p>
        <p className="submit">
          <button type="submit" className="button-primary" disabled={pending}>{pending ? "Saving…" : "Save Password"}</button>
        </p>
      </form>
      <p id="nav"><Link href="/login">Log in</Link></p>
    </>
  );
}
