import type { Metadata } from "next";
import { Suspense } from "react";

import AppHeader from "@/components/app-header";
import ImageStorage from "@/components/image-storage";

export const metadata: Metadata = {
  title: "Thư viện hình ảnh | Pptmass",
  description: "Hệ thống quản lý hình ảnh, thư mục và tài nguyên dùng lại trong bài trình chiếu.",
};

export default function ImagesPage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <AppHeader />
      <main>
        <Suspense fallback={<ImagesPageSkeleton />}>
          <ImageStorage />
        </Suspense>
      </main>
    </div>
  );
}

function ImagesPageSkeleton() {
  return (
    <div className="mx-auto max-w-[1440px] px-4 py-5 sm:px-6 lg:px-8">
      <div className="mb-5 h-12 w-64 rounded-xl skeleton" />
      <div className="flex items-start gap-5">
        <div className="hidden h-[460px] w-60 shrink-0 rounded-2xl skeleton lg:block" />
        <div className="flex-1 space-y-4">
          <div className="h-16 rounded-2xl skeleton" />
          <div className="h-14 rounded-2xl skeleton" />
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5">
            {Array.from({ length: 10 }, (_, idx) => (
              <div key={idx} className="h-44 rounded-xl skeleton" />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
