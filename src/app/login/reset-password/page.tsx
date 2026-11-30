import type { Metadata } from "next";
import { Suspense } from "react";
import { ResetPasswordForm } from "./form";

export const metadata: Metadata = { title: "Reset Password", robots: { index: false } };

export default function ResetPassword() {
  return (
    <Suspense>
      <ResetPasswordForm />
    </Suspense>
  );
}
