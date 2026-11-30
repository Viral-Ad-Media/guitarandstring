import type { Metadata } from "next";
import { PostsList } from "../_components/posts-list";
import type { SP } from "../_components/ui";

export const metadata: Metadata = { title: "Posts" };

export default function PostsPage({ searchParams }: { searchParams: SP }) {
  return <PostsList type="post" searchParams={searchParams} />;
}
