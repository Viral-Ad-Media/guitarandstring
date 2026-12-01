import "server-only";

/**
 * Transactional email through Resend's HTTP API (https://resend.com). Set RESEND_API_KEY and
 * MAIL_FROM (an address on a domain verified in Resend, e.g. "Guitar and String <no-reply@guitarandstring.com>").
 * Without a key the message is not sent; in development the content is printed to the server log instead.
 */
export async function sendMail({ to, subject, text, html }: { to: string; subject: string; text: string; html?: string }) {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.MAIL_FROM;
  if (!key || !from) {
    if (process.env.NODE_ENV !== "production") console.info(`[mail] RESEND_API_KEY/MAIL_FROM not set. Would send to ${to}: ${subject}\n${text}`);
    else console.error("[mail] RESEND_API_KEY or MAIL_FROM is not set, so password reset emails can't be sent.");
    return false;
  }
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to: [to], subject, text, html }),
  });
  if (!res.ok) console.error(`[mail] Resend returned ${res.status}: ${await res.text().catch(() => "")}`);
  return res.ok;
}

export const mailConfigured = () => !!(process.env.RESEND_API_KEY && process.env.MAIL_FROM);
