import type { Metadata } from "next";
import { EditorPage } from "../../_editor/editor-page";

export const metadata: Metadata = { title: "Add New Post" };

export default function NewPage() {
  return <EditorPage type="post" id={null} />;
}
