/**
 * Automation API (shared across the blog network).
 *
 * A small token-protected JSON API so scheduled jobs can read articles, add
 * affiliate products, update an article body, save a new draft and refresh the
 * cached pages, without going through the /admin screens.
 *
 * This file is the same in every site. Everything site-specific (table and
 * column names, body format, how products are embedded, cache refresh) lives
 * in ./site.ts.
 *
 * Auth: send `Authorization: Bearer <AUTOMATION_TOKEN>`. The API is switched
 * off (503) until AUTOMATION_TOKEN is set to a value of 32+ characters.
 *
 * Routes (all under /api/automation):
 *   GET   /                  site info: body format, product embed syntax
 *   GET   /posts             list articles  ?status=published|draft|all&limit=&offset=
 *   GET   /posts/{slug}      one article, with its body
 *   PATCH /posts/{slug}      { body, expectedUpdatedAt?, allowShrink? }  body only
 *   POST  /posts             { slug, title, body, excerpt?, category? }  always a draft
 *   GET   /products          list products
 *   POST  /products          create a product
 *   PATCH /products/{id}     update a product
 *   POST  /revalidate        { slug? }  refresh cached pages
 *
 * Rules the API enforces:
 *   - It never publishes, unpublishes, deletes or renames anything.
 *   - PATCH /posts changes the body only and returns the previous body, so a
 *     caller can put it back.
 *   - A body that would shrink the article by more than 40% is refused unless
 *     allowShrink is true.
 */
import { createHash, timingSafeEqual } from "node:crypto";

export type PostStatus = "published" | "draft" | "other";

export type AutomationPost = {
  id: string;
  slug: string;
  title: string;
  status: PostStatus;
  /** Path on the public site, e.g. "/best-tents/". */
  path: string;
  publishedAt: string | null;
  updatedAt: string | null;
  excerpt?: string;
  focusKeyword?: string;
  body?: string;
};

export type ProductInput = {
  name: string;
  url: string;
  image?: string;
  imageAlt?: string;
  description?: string;
  badge?: string;
  pros?: string[];
  cons?: string[];
  buttonText?: string;
  /** Only for sites whose products belong to one article. */
  postSlug?: string;
};

export type AutomationProduct = {
  id: string;
  name: string;
  url: string;
  /** What to put in an article body to show this product. Empty when the site shows it automatically. */
  embed: string;
};

export type DraftInput = {
  slug: string;
  title: string;
  body: string;
  excerpt: string;
  category?: string;
};

export type SiteAdapter = {
  site: string;
  bodyFormat: "markdown" | "html";
  /** null when the site has no products table: write product links straight into the body. */
  products: null | {
    embedExample: string;
    notes: string;
    list(): Promise<AutomationProduct[]>;
    create(input: ProductInput): Promise<AutomationProduct>;
    update(id: string, input: Partial<ProductInput>): Promise<AutomationProduct | null>;
  };
  listPosts(opts: { status: "published" | "draft" | "all"; limit: number; offset: number }): Promise<AutomationPost[]>;
  getPost(slug: string): Promise<AutomationPost | null>;
  updateBody(slug: string, body: string): Promise<AutomationPost | null>;
  createDraft(input: DraftInput): Promise<AutomationPost>;
  revalidate(path?: string): void;
};

const MAX_BODY_BYTES = 600_000;
const SLUG_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export class AutomationError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

function json(status: number, data: unknown) {
  return Response.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

function digest(value: string) {
  return createHash("sha256").update(value).digest();
}

function authorize(req: Request): Response | null {
  const token = process.env.AUTOMATION_TOKEN ?? "";
  if (token.length < 32) {
    return json(503, { error: "The automation API is off. Set AUTOMATION_TOKEN (32+ characters) to turn it on." });
  }
  const header = req.headers.get("authorization") ?? "";
  const given = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  if (!given || !timingSafeEqual(digest(given), digest(token))) {
    return json(401, { error: "Missing or wrong bearer token." });
  }
  return null;
}

async function readJson(req: Request): Promise<Record<string, unknown>> {
  const text = await req.text();
  if (text.length > MAX_BODY_BYTES) throw new AutomationError(413, "Request body is too large.");
  try {
    const data: unknown = JSON.parse(text || "{}");
    if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("not an object");
    return data as Record<string, unknown>;
  } catch {
    throw new AutomationError(400, "Request body must be a JSON object.");
  }
}

function str(value: unknown, field: string, max: number, required = false): string | undefined {
  if (value === undefined || value === null) {
    if (required) throw new AutomationError(400, `"${field}" is required.`);
    return undefined;
  }
  if (typeof value !== "string") throw new AutomationError(400, `"${field}" must be a string.`);
  const trimmed = value.trim();
  if (required && !trimmed) throw new AutomationError(400, `"${field}" is required.`);
  if (trimmed.length > max) throw new AutomationError(400, `"${field}" is longer than ${max} characters.`);
  return trimmed;
}

function lines(value: unknown, field: string): string[] | undefined {
  if (value === undefined || value === null) return undefined;
  if (!Array.isArray(value) || value.some((v) => typeof v !== "string")) {
    throw new AutomationError(400, `"${field}" must be a list of strings.`);
  }
  return (value as string[]).map((v) => v.replace(/\s+/g, " ").trim()).filter(Boolean).slice(0, 10);
}

function httpsUrl(value: string | undefined, field: string): string | undefined {
  if (value === undefined || value === "") return value;
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new AutomationError(400, `"${field}" must be a full https URL.`);
  }
  if (parsed.protocol !== "https:") throw new AutomationError(400, `"${field}" must be a full https URL.`);
  return parsed.toString();
}

function productInput(data: Record<string, unknown>, partial: boolean): Partial<ProductInput> {
  const input: Partial<ProductInput> = {
    name: str(data.name, "name", 200, !partial),
    url: httpsUrl(str(data.url, "url", 2000, !partial), "url"),
    image: str(data.image, "image", 2000),
    imageAlt: str(data.imageAlt, "imageAlt", 300),
    description: str(data.description, "description", 2000),
    badge: str(data.badge, "badge", 60),
    pros: lines(data.pros, "pros"),
    cons: lines(data.cons, "cons"),
    buttonText: str(data.buttonText, "buttonText", 60),
    postSlug: str(data.postSlug, "postSlug", 200),
  };
  if (input.image && !input.image.startsWith("/")) input.image = httpsUrl(input.image, "image");
  for (const key of Object.keys(input) as (keyof ProductInput)[]) {
    if (input[key] === undefined) delete input[key];
  }
  return input;
}

function withUrl(origin: string, post: AutomationPost) {
  return { ...post, url: origin + post.path };
}

export async function handleAutomation(req: Request, path: string[], site: SiteAdapter): Promise<Response> {
  const denied = authorize(req);
  if (denied) return denied;

  const origin = (process.env.NEXT_PUBLIC_SITE_URL || new URL(req.url).origin).replace(/\/+$/, "");
  const url = new URL(req.url);
  const [resource, key, extra] = path.map((p) => decodeURIComponent(p));
  const method = req.method;

  try {
    if (extra !== undefined) return json(404, { error: "Not found." });

    if (!resource) {
      if (method !== "GET") return json(405, { error: "Method not allowed." });
      return json(200, {
        site: site.site,
        bodyFormat: site.bodyFormat,
        products: site.products
          ? { supported: true, embedExample: site.products.embedExample, notes: site.products.notes }
          : {
              supported: false,
              notes: "This site has no products table. Write product links directly into the article body.",
            },
      });
    }

    if (resource === "posts" && !key) {
      if (method === "GET") {
        const statusParam = url.searchParams.get("status") ?? "published";
        if (statusParam !== "published" && statusParam !== "draft" && statusParam !== "all") {
          throw new AutomationError(400, `"status" must be published, draft or all.`);
        }
        const limit = Math.min(Math.max(Number(url.searchParams.get("limit")) || 100, 1), 500);
        const offset = Math.max(Number(url.searchParams.get("offset")) || 0, 0);
        const posts = await site.listPosts({ status: statusParam, limit, offset });
        return json(200, { posts: posts.map((p) => withUrl(origin, p)), limit, offset });
      }
      if (method === "POST") {
        const data = await readJson(req);
        const slug = str(data.slug, "slug", 120, true)!;
        if (!SLUG_RE.test(slug)) throw new AutomationError(400, `"slug" must be lowercase letters, numbers and hyphens.`);
        const title = str(data.title, "title", 300, true)!;
        const body = str(data.body, "body", MAX_BODY_BYTES, true)!;
        const excerpt = str(data.excerpt, "excerpt", 600) ?? "";
        const category = str(data.category, "category", 120);
        if (await site.getPost(slug)) throw new AutomationError(409, `An article with the slug "${slug}" already exists.`);
        const post = await site.createDraft({ slug, title, body, excerpt, category });
        return json(201, { post: withUrl(origin, post), note: "Saved as a draft. Publish it from /admin." });
      }
      return json(405, { error: "Method not allowed." });
    }

    if (resource === "posts" && key) {
      if (method === "GET") {
        const post = await site.getPost(key);
        return post ? json(200, { post: withUrl(origin, post) }) : json(404, { error: "Article not found." });
      }
      if (method === "PATCH") {
        const data = await readJson(req);
        const body = str(data.body, "body", MAX_BODY_BYTES, true)!;
        const current = await site.getPost(key);
        if (!current) return json(404, { error: "Article not found." });
        const expected = str(data.expectedUpdatedAt, "expectedUpdatedAt", 40);
        if (expected && current.updatedAt && new Date(expected).getTime() !== new Date(current.updatedAt).getTime()) {
          throw new AutomationError(409, "The article changed since you read it. Read it again and retry.");
        }
        const before = current.body ?? "";
        if (data.allowShrink !== true && before.length > 500 && body.length < before.length * 0.6) {
          throw new AutomationError(
            422,
            "The new body is more than 40% shorter than the current one. Send allowShrink: true if that is intended.",
          );
        }
        const post = await site.updateBody(key, body);
        if (!post) return json(404, { error: "Article not found." });
        site.revalidate(post.path);
        return json(200, { post: withUrl(origin, post), previousBody: before });
      }
      return json(405, { error: "Method not allowed." });
    }

    if (resource === "products") {
      if (!site.products) throw new AutomationError(404, "This site has no products table.");
      if (!key && method === "GET") return json(200, { products: await site.products.list() });
      if (!key && method === "POST") {
        const input = productInput(await readJson(req), false) as ProductInput;
        const product = await site.products.create(input);
        site.revalidate();
        return json(201, { product });
      }
      if (key && method === "PATCH") {
        const input = productInput(await readJson(req), true);
        if (Object.keys(input).length === 0) throw new AutomationError(400, "Nothing to update.");
        const product = await site.products.update(key, input);
        if (!product) return json(404, { error: "Product not found." });
        site.revalidate();
        return json(200, { product });
      }
      return json(405, { error: "Method not allowed." });
    }

    if (resource === "revalidate" && !key) {
      if (method !== "POST") return json(405, { error: "Method not allowed." });
      const data = await readJson(req);
      const slug = str(data.slug, "slug", 200);
      const post = slug ? await site.getPost(slug) : null;
      if (slug && !post) return json(404, { error: "Article not found." });
      site.revalidate(post?.path);
      return json(200, { revalidated: true, path: post?.path ?? "all" });
    }

    return json(404, { error: "Not found." });
  } catch (err) {
    if (err instanceof AutomationError) return json(err.status, { error: err.message });
    console.error("[automation]", err);
    return json(500, { error: "The request failed on the server. Check the function logs." });
  }
}

/** Helpers shared by the site adapters. */
export const iso = (d: Date | string | null | undefined) => (d ? new Date(d).toISOString() : null);
export const joinLines = (list: string[] | undefined) => (list ?? []).join("\n");
