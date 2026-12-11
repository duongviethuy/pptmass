import { NextResponse } from "next/server";

import { isBunnyStorageConfigured, listBunnyFilesRecursive } from "@/lib/bunny-storage";
import { formatDateTimeVi } from "@/lib/format";
import { createClient } from "@/lib/supabase/server";

export type UserLibraryImageItem = {
  objectPath: string;
  publicUrl: string;
  fileName: string;
  sizeBytes: number;
  lastChanged: string;
  lastChangedLabel: string;
};

/** Trả về danh sách toàn bộ hình ảnh mà người dùng hiện tại đã tải lên trong `mass-images/{userId}/`. */
export async function GET() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "Vui lòng đăng nhập để xem thư viện ảnh." }, { status: 401 });
    }

    if (!isBunnyStorageConfigured()) {
      return NextResponse.json({ images: [] as UserLibraryImageItem[] });
    }

    const rawFiles = await listBunnyFilesRecursive(`mass-images/${user.id}`);
    const avatarPrefix = `mass-images/${user.id}/avatar/`;
    const images: UserLibraryImageItem[] = rawFiles
      .filter((item) => !item.fileName.toLowerCase().endsWith(".pdf") && !item.objectPath.startsWith(avatarPrefix))
      .sort((a, b) => b.lastChanged.localeCompare(a.lastChanged))
      .map((item) => ({
        objectPath: item.objectPath,
        publicUrl: item.publicUrl,
        fileName: item.fileName,
        sizeBytes: item.sizeBytes,
        lastChanged: item.lastChanged,
        lastChangedLabel: item.lastChanged ? formatDateTimeVi(item.lastChanged) : "",
      }));

    return NextResponse.json({ images }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[api/account/images] Failed to list user images:", error);
    return NextResponse.json({ error: "Không thể tải thư viện ảnh của bạn." }, { status: 500 });
  }
}
