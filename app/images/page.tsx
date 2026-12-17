import type { Metadata } from "next";
import { Suspense } from "react";

import AppHeader from "@/components/app-header";
import ImageStorage from "@/components/image-storage";

export const metadata: Metadata = {
  title: "Kho ảnh | Pptmass",
  description: "Lưu trữ và quản lý hình ảnh dùng lại trong bài trình chiếu.",
};

export default function ImagesPage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <AppHeader />
      <main>
        <Suspense
          fallback={
            <div className="mx-auto max-w-[1320px] px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
              <div className="skeleton h-16 w-80 rounded-xl" />
            </div>
          }
        >
          <ImageStorage />
        </Suspense>
      </main>
    </div>
  );
}
