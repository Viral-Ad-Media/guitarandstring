"use server";

import { eq } from "drizzle-orm";
import { db } from "@/db";
import { media, type Media } from "@/db/schema";
import { imageSize } from "@/lib/image-size";
import { requireCap } from "@/lib/session";
import { slugify } from "@/lib/seo/analyzer";

/** Raster images only. SVG is refused because it can carry script. */
const ALLOWED = new Set(["image/jpeg", "image/png", "image/gif", "image/webp", "image/avif"]);
const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;

export type MediaItem = Omit<Media, "data">;

export type UploadResult = { ok: true; items: MediaItem[] } | { ok: false; error: string; items: MediaItem[] };

export async function uploadMedia(form: FormData): Promise<UploadResult> {
  const session = await requireCap("upload_files");
  const files = form.getAll("files").filter((f): f is File => f instanceof File && f.size > 0);
  const items: MediaItem[] = [];
  for (const file of files) {
    if (!ALLOWED.has(file.type)) return { ok: false, error: `${file.name}: only JPEG, PNG, GIF, WebP and AVIF images can be uploaded.`, items };
    if (file.size > MAX_UPLOAD_BYTES) return { ok: false, error: `${file.name} is larger than 4 MB.`, items };
    const data = Buffer.from(await file.arrayBuffer());
    const dot = file.name.lastIndexOf(".");
    const base = slugify(dot > 0 ? file.name.slice(0, dot) : file.name) || "image";
    const ext = (dot > 0 ? file.name.slice(dot + 1) : file.type.split("/")[1]).toLowerCase().replace(/[^a-z0-9]/g, "");
    const filename = `${base}.${ext}`;
    const size = imageSize(data);
    const [row] = await db
      .insert(media)
      .values({
        url: `/media/pending-${crypto.randomUUID()}`,
        filename,
        mime: file.type,
        size: file.size,
        width: size?.width ?? null,
        height: size?.height ?? null,
        title: base.replace(/-/g, " "),
        data,
        uploadedBy: session.user.id,
      })
      .returning({ id: media.id });
    const [saved] = await db
      .update(media)
      .set({ url: `/media/${row.id}/${filename}` })
      .where(eq(media.id, row.id))
      .returning();
    const { data: _omit, ...rest } = saved;
    void _omit;
    items.push(rest);
  }
  return { ok: true, items };
}

export async function updateMedia(id: number, fields: { title: string; alt: string; caption: string }) {
  await requireCap("upload_files");
  await db
    .update(media)
    .set({ title: fields.title.trim(), alt: fields.alt.trim(), caption: fields.caption.trim() })
    .where(eq(media.id, id));
}

export async function deleteMedia(id: number) {
  await requireCap("upload_files");
  await db.delete(media).where(eq(media.id, id));
}
