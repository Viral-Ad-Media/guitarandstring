"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";

export function LoginForm() {
  const router = useRouter();
  const params = useSearchParams();
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const message = params.get("loggedout")
    ? "You are now logged out."
    : params.get("reset")
      ? "Your password has been reset. You can now log in."
      : params.get("checkemail")
        ? "Check your email for the confirmation link, then visit the login page."
        : null;

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPending(true);
    setError(null);
    const form = new FormData(e.currentTarget);
    const { error } = await authClient.signIn.email({
      email: String(form.get("email")),
      password: String(form.get("password")),
      rememberMe: form.get("rememberme") === "forever",
    });
    setPending(false);
    if (error) {
      setError(error.status === 401 || /invalid/i.test(error.message ?? "") ? "The email address or password you entered is incorrect." : error.message || "Could not log in.");
      return;
    }
    const next = params.get("redirect_to");
    router.push(next && next.startsWith("/admin") ? next : "/admin");
    router.refresh();
  }

  return (
    <>
      {error ? <div id="login_error" role="alert"><strong>Error:</strong> {error} <Link href="/login/lost-password">Lost your password?</Link></div> : null}
      {message && !error ? <p className="message">{message}</p> : null}
      <form onSubmit={onSubmit} name="loginform">
        <p>
          <label htmlFor="user_login">Email Address</label>
          <input id="user_login" name="email" type="email" required autoComplete="username" autoFocus />
        </p>
        <p>
          <label htmlFor="user_pass">Password</label>
          <input id="user_pass" name="password" type="password" required autoComplete="current-password" />
        </p>
        <p className="forgetmenot">
          <label><input name="rememberme" type="checkbox" value="forever" defaultChecked /> Remember Me</label>
        </p>
        <p className="submit">
          <button type="submit" className="button-primary" disabled={pending}>{pending ? "Logging in…" : "Log In"}</button>
        </p>
      </form>
      <p id="nav"><Link href="/login/lost-password">Lost your password?</Link></p>
    </>
  );
}
