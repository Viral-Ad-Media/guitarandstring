import type { Metadata } from "next";
import { TermsScreen } from "../_components/terms-screen";
import type { SP } from "../_components/ui";

export const metadata: Metadata = { title: "Tags" };

export default function Page({ searchParams }: { searchParams: SP }) {
  return <TermsScreen tax="tag" searchParams={searchParams} />;
}
