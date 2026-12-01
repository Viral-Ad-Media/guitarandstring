import type { Metadata } from "next";
import { can } from "@/lib/roles";
import { requireCap } from "@/lib/session";
import { MediaLibrary } from "../../_components/media-library";
import { listMedia } from "../../_components/media-data";

export const metadata: Metadata = { title: "Upload New Media" };

export default async function NewMediaPage() {
  const session = await requireCap("upload_files");
  return <MediaLibrary startWithUploader initial={await listMedia(can(session.role, "edit_others_posts") ? undefined : session.user.id)} />;
}
