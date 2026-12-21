import type { Metadata } from "next";

import ResetPasswordForm from "@/components/reset-password-form";

export const metadata: Metadata = {
  title: "Đặt lại mật khẩu | PPTMass",
};

export default function ResetPasswordPage() {
  return <ResetPasswordForm />;
}
