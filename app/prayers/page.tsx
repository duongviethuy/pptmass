import { redirect } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";

import { getCurrentUser, isModeratorOrAdmin } from "@/lib/auth";

export default function PrayersPage() {
  return (
    <Suspense fallback={null}>
      <PrayersRedirect />
    </Suspense>
  );
}

/**
 * Thư viện kinh không còn hiển thị công khai để xem trước.
 * Chỉ Admin và Quản trị viên mới được truy cập quản lý kinh ngay trong trang `/admin?tab=prayers`.
 */
async function PrayersRedirect(): Promise<null> {
  await connection();
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }

  const canManage = await isModeratorOrAdmin(user.id);
  redirect(canManage ? "/admin?tab=prayers" : "/");
}
