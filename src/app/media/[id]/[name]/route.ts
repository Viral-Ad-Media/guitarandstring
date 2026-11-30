import { eq } from "drizzle-orm";
import { db } from "@/db";
import { media } from "@/db/schema";

/** Serves files uploaded through the admin media library. */
export async function GET(_req: Request, ctx: RouteContext<"/media/[id]/[name]">) {
  const { id } = await ctx.params;
  const n = Number(id);
  if (!Number.isInteger(n)) return new Response("Not found", { status: 404 });
  const [row] = await db.select({ data: media.data, mime: media.mime }).from(media).where(eq(media.id, n));
  if (!row?.data) return new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(row.data), {
    headers: {
      "Content-Type": row.mime,
      "Cache-Control": "public, max-age=31536000, immutable",
      "Content-Security-Policy": "default-src 'none'",
    },
  });
}
