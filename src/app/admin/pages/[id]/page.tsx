import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EditorPage } from "../../_editor/editor-page";

export const metadata: Metadata = { title: "Edit Page" };

export default async function EditPage({ params }: { params: Promise<{ id: string }> }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  return <EditorPage type="page" id={id} />;
}
