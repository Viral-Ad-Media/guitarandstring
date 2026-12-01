import { notFound } from "next/navigation";
import { followRedirect } from "@/lib/redirect-rules";

/** Only reached by unknown URLs, so it renders on request (blocking) and can answer with a real redirect status. */
export const instant = false;

/** Deeper paths only exist as redirect sources (e.g. an old /2019/old-post/amp URL). */
export default async function DeepPath({ params }: PageProps<"/[slug]/[...rest]">) {
  const { slug, rest } = await params;
  await followRedirect(`/${[slug, ...rest].join("/")}`);
  notFound();
}
