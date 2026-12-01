import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { sendMail } from "@/lib/mail";
import { site } from "@/lib/site";

/**
 * BETTER_AUTH_URL wins. On Vercel without it, previews use their own deployment URL and production
 * uses the project's production domain, so sign-in works before a custom domain is attached.
 */
function authBaseURL() {
  if (process.env.BETTER_AUTH_URL) return process.env.BETTER_AUTH_URL;
  if (process.env.VERCEL_ENV === "preview" && process.env.VERCEL_URL) return `https://${process.env.VERCEL_URL}`;
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  return site.url;
}

export const auth = betterAuth({
  // Set BETTER_AUTH_SECRET (openssl rand -hex 32) in .env.local and in Vercel. Better Auth refuses
  // to sign anyone in on a production server without it.
  secret: process.env.BETTER_AUTH_SECRET,
  // The public origin used for callbacks and redirects.
  baseURL: authBaseURL(),
  database: drizzleAdapter(db, { provider: "pg", schema }),
  emailAndPassword: {
    enabled: true,
    // Only admins created with `pnpm admin:create` can sign in. No public sign-up.
    disableSignUp: true,
    minPasswordLength: 12,
    // "Lost your password?" Links expire after an hour and sign the user out everywhere once used.
    resetPasswordTokenExpiresIn: 60 * 60,
    revokeSessionsOnPasswordReset: true,
    sendResetPassword: async ({ user, url }) => {
      const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);
      await sendMail({
        to: user.email,
        subject: `[${site.name}] Password Reset`,
        text: `Someone has requested a password reset for the following account:\n\nSite Name: ${site.name}\nUsername: ${user.email}\n\nIf this was a mistake, ignore this email and nothing will happen.\n\nTo reset your password, visit the following address (valid for one hour):\n\n${url}\n`,
        html: `<p>Someone has requested a password reset for the following account:</p><p>Site Name: ${esc(site.name)}<br>Username: ${esc(user.email)}</p><p>If this was a mistake, ignore this email and nothing will happen.</p><p>To reset your password, visit the following address (valid for one hour):</p><p><a href="${esc(url)}">${esc(url)}</a></p>`,
      });
    },
  },
  user: {
    additionalFields: {
      // WordPress role (src/lib/roles.ts). Set in /admin/users, never by the person signing in.
      role: { type: "string", required: false, defaultValue: "subscriber", input: false },
    },
  },
  plugins: [nextCookies()],
});
