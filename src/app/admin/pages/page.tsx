import type { Metadata } from "next";
import { PostsList } from "../_components/posts-list";
import type { SP } from "../_components/ui";

export const metadata: Metadata = { title: "Pages" };

export default function PagesPage({ searchParams }: { searchParams: SP }) {
  return <PostsList type="page" searchParams={searchParams} />;
}
