"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { resolveProfileDisplayNames } from "@/lib/auth";
import { formatDateTimeVi } from "@/lib/format";
import { normalizePrayerPayload } from "@/lib/payload-normalizer";
import type { Prayer } from "@/lib/pptmass-types";
import { mapPrayerRow, type PrayerRow } from "@/lib/prayers";
import { requireAuthorizedUser } from "@/lib/server-actions";
import { extractZodFieldErrors, isForbiddenRlsError, isSchemaMismatchError } from "@/lib/supabase/errors";
import { createClient } from "@/lib/supabase/server";

type PrayerActionResult =
  | { status: "success"; prayer: Prayer; updatedAtLabel: string }
  | { status: "deleted"; id: string }
  | { status: "table_missing"; message: string }
  | { status: "forbidden"; message: string }
  | { status: "error"; message: string; fieldErrors?: { title?: string; content?: string } };

const prayerSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, { error: "Vui lòng nhập tên kinh." })
    .max(160, { error: "Tên kinh tối đa 160 ký tự." }),
  content: z
    .string()
    .trim()
    .min(1, { error: "Vui lòng nhập nội dung kinh." })
    .max(10000, { error: "Nội dung kinh tối đa 10.000 ký tự." }),
});

export async function createPrayer(input: { title: string; content: string }): Promise<PrayerActionResult> {
  const parsed = prayerSchema.safeParse(normalizePrayerPayload(input));
  if (!parsed.success) {
    return {
      status: "error",
      message: parsed.error.issues[0]?.message ?? "Dữ liệu kinh chưa hợp lệ.",
      fieldErrors: extractZodFieldErrors<"title" | "content">(parsed.error),
    };
  }

  const user = await requireAuthorizedUser(["admin", "moderator"]);
  if (!user) {
    return {
      status: "forbidden",
      message: "Chỉ Admin hoặc Quản trị viên mới có quyền thêm kinh mới.",
    };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("prayers")
    .insert({
      title: parsed.data.title,
      content: parsed.data.content,
      created_by: user.id,
    })
    .select("*")
    .single();

  if (error) {
    if (isSchemaMismatchError(error)) {
      return {
        status: "table_missing",
        message: "Bảng prayers chưa được tạo hoặc chưa đồng bộ cấu trúc mới. Hãy chạy lại file supabase/schema.sql trong SQL Editor.",
      };
    }
    if (isForbiddenRlsError(error)) {
      return { status: "forbidden", message: "Tài khoản của bạn chưa được cấp quyền quản lý kinh." };
    }
    console.error("[prayers] Failed to create prayer:", error.code, error.message);
    return { status: "error", message: "Không thể lưu kinh mới. Vui lòng thử lại." };
  }

  revalidatePath("/", "layout");
  const prayerRow = data as PrayerRow;
  const prayer = mapPrayerRow(prayerRow, new Map([[user.id, user.name]]));
  return { status: "success", prayer, updatedAtLabel: formatDateTimeVi(prayer.updatedAt) };
}

export async function updatePrayer(input: { id: string; title: string; content: string }): Promise<PrayerActionResult> {
  const parsed = prayerSchema.safeParse(normalizePrayerPayload(input));
  if (!parsed.success) {
    return {
      status: "error",
      message: parsed.error.issues[0]?.message ?? "Dữ liệu kinh chưa hợp lệ.",
      fieldErrors: extractZodFieldErrors<"title" | "content">(parsed.error),
    };
  }

  const user = await requireAuthorizedUser(["admin", "moderator"]);
  if (!user) {
    return { status: "forbidden", message: "Chỉ Admin hoặc Quản trị viên mới có quyền chỉnh sửa kinh." };
  }

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("prayers")
    .update({ title: parsed.data.title, content: parsed.data.content })
    .eq("id", input.id)
    .select("*")
    .single();

  if (error) {
    if (isForbiddenRlsError(error)) {
      return { status: "forbidden", message: "Tài khoản của bạn chưa có quyền quản lý kinh." };
    }
    console.error("[prayers] Failed to update prayer:", error.code, error.message);
    return { status: "error", message: "Không thể cập nhật kinh. Vui lòng thử lại." };
  }

  revalidatePath("/", "layout");
  const prayerRow = data as PrayerRow;
  const displayNames =
    prayerRow.created_by === user.id
      ? new Map([[user.id, user.name]])
      : await resolveProfileDisplayNames([prayerRow.created_by], [user]);
  const prayer = mapPrayerRow(prayerRow, displayNames);
  return { status: "success", prayer, updatedAtLabel: formatDateTimeVi(prayer.updatedAt) };
}

export async function deletePrayer(id: string): Promise<PrayerActionResult> {
  const user = await requireAuthorizedUser(["admin", "moderator"]);
  if (!user) {
    return { status: "forbidden", message: "Chỉ Admin hoặc Quản trị viên mới có quyền xóa kinh." };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("prayers").delete().eq("id", id);

  if (error) {
    console.error("[prayers] Failed to delete prayer:", error.code, error.message);
    return { status: "error", message: "Không thể xóa kinh. Vui lòng thử lại." };
  }

  revalidatePath("/", "layout");
  return { status: "deleted", id };
}
