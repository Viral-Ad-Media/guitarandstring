import type { Metadata } from "next";
import { LostPasswordForm } from "./form";

export const metadata: Metadata = { title: "Lost Password", robots: { index: false } };

export default function LostPassword() {
  return <LostPasswordForm />;
}
