import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { TermEditScreen } from "../../_components/terms-screen";
import type { SP } from "../../_components/ui";

export const metadata: Metadata = { title: "Edit Categories" };

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SP }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  return <TermEditScreen tax="category" id={id} searchParams={searchParams} />;
}
