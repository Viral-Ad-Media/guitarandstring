"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";

export function LostPasswordForm() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPending(true);
    setError(null);
    const email = String(new FormData(e.currentTarget).get("email"));
    const { error } = await authClient.requestPasswordReset({ email, redirectTo: "/login/reset-password" });
    setPending(false);
    if (error) {
      setError(error.message || "Could not send the email. Try again in a minute.");
      return;
    }
    router.push("/login?checkemail=confirm");
  }

  return (
    <>
      <p className="message">Please enter your email address. You will receive an email message with instructions on how to reset your password.</p>
      {error ? <div id="login_error" role="alert"><strong>Error:</strong> {error}</div> : null}
      <form onSubmit={onSubmit} name="lostpasswordform">
        <p>
          <label htmlFor="user_login">Email Address</label>
          <input id="user_login" name="email" type="email" required autoComplete="username" autoFocus />
        </p>
        <p className="submit">
          <button type="submit" className="button-primary" disabled={pending}>{pending ? "Sending…" : "Get New Password"}</button>
        </p>
      </form>
      <p id="nav"><Link href="/login">Log in</Link></p>
    </>
  );
}
