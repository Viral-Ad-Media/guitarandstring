import { findRedirectRule } from "@/lib/redirect-rules";

/**
 * Deeper paths (/a/b, /2019/old-post/amp) are not pages on this site. They only exist as
 * redirect manager sources. This used to be a page, which streams its answer: the browser
 * got a 200 and the redirect or "not found" arrived inside the HTML, so search engines saw
 * neither. A route handler answers with the real status, and lets the CDN keep the answer
 * for an hour so repeat requests (mostly crawlers and bots) don't start a function.
 */
const CACHE = "public, max-age=0, s-maxage=3600";

const page = (title: string, text: string) =>
  `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="robots" content="noindex"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${title}</title></head><body style="font-family:system-ui,sans-serif;max-width:40rem;margin:15vh auto;padding:0 1rem"><h1>${title}</h1><p>${text} <a href="/">Go to the home page</a>.</p></body></html>`;

const html = (status: number, title: string, text: string) =>
  new Response(page(title, text), {
    status,
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": CACHE, "X-Robots-Tag": "noindex" },
  });

export async function GET(request: Request, { params }: RouteContext<"/[slug]/[...rest]">) {
  const { slug, rest } = await params;
  const rule = await findRedirectRule(`/${[slug, ...rest].join("/")}`);
  if (rule?.code === 410) return html(410, "Page removed", "This page has been permanently removed.");
  if (rule?.destination) {
    return new Response(null, {
      status: rule.code,
      headers: { Location: new URL(rule.destination, request.url).toString(), "Cache-Control": CACHE },
    });
  }
  return html(404, "Page not found", "That page doesn't exist.");
}
