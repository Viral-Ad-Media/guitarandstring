import "server-only";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { media } from "@/db/schema";

/** Media rows without the file bytes. `ownerId` limits authors to their own uploads. */
export async function listMedia(ownerId?: string) {
  return db
    .select({
      id: media.id, url: media.url, filename: media.filename, mime: media.mime, size: media.size, width: media.width, height: media.height,
      title: media.title, alt: media.alt, caption: media.caption, external: media.external, uploadedBy: media.uploadedBy, createdAt: media.createdAt,
    })
    .from(media)
    .where(ownerId ? eq(media.uploadedBy, ownerId) : undefined)
    .orderBy(desc(media.createdAt), desc(media.id));
}
