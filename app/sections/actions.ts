"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { getCurrentUser } from "@/lib/auth";
import { deleteDirectoryFromBunnyStorage, deleteFromBunnyStorage } from "@/lib/bunny-storage";
import { formatDateTimeVi, isValidUuid } from "@/lib/format";
import { normalizeSectionForStorage } from "@/lib/payload-normalizer";
import type { MassSection, SavedSection } from "@/lib/pptmass-types";
import { mapSavedSectionRow, type SavedSectionRow } from "@/lib/saved-sections";
import { extractOwnedBunnyPathsFromSections } from "@/lib/slides";
import { isMissingTableError, isSchemaMismatchError } from "@/lib/supabase/errors";
import { createClient } from "@/lib/supabase/server";

type SavedSectionActionResult =
  | { status: "success"; savedSection: SavedSection; updatedAtLabel: string }
  | { status: "deleted"; id: string }
  | { status: "table_missing"; message: string }
  | { status: "error"; message: string };

const titleSchema = z
  .string()
  .trim()
  .min(1, { error: "Vui lòng đặt tên cho mẫu này." })
  .max(160, { error: "Tên mẫu tối đa 160 ký tự." });

const allowedKinds = new Set(["image", "text", "song", "prayer"]);

export async function saveNewSection(input: {
  id?: string;
  title?: string;
  section: MassSection;
}): Promise<SavedSectionActionResult> {
  const effectiveTitle = (input.title ?? input.section.title ?? "").trim() || "Mẫu chưa đặt tên";
  const parsedTitle = titleSchema.safeParse(effectiveTitle);
  if (!parsedTitle.success) {
    return { status: "error", message: parsedTitle.error.issues[0]?.message ?? "Tên mẫu chưa hợp lệ." };
  }

  if (!input.section || !allowedKinds.has(input.section.kind)) {
    return { status: "error", message: "Loại mẫu không hợp lệ." };
  }

  const user = await getCurrentUser();
  if (!user) {
    return { status: "error", message: "Vui lòng đăng nhập để lưu mẫu của bạn." };
  }

  // Giữ nguyên `section.title` (tiêu đề mục) độc lập hoàn toàn với `parsedTitle.data` (tên mẫu đã lưu)
  const cleanSection = normalizeSectionForStorage(input.section);
  const explicitId = isValidUuid(input.id) ? input.id : undefined;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("saved_sections")
    .insert({
      ...(explicitId ? { id: explicitId } : {}),
      title: parsedTitle.data,
      kind: cleanSection.kind,
      section_data: explicitId ? { ...cleanSection, savedSectionId: explicitId } : cleanSection,
      created_by: user.id,
    })
    .select("*")
    .single();

  if (error) {
    if (isSchemaMismatchError(error)) {
      return {
        status: "table_missing",
        message: "Tính năng lưu mẫu đang tạm gián đoạn. Vui lòng thử lại sau hoặc liên hệ quản trị viên.",
      };
    }
    console.error("[saved-sections] Failed to insert saved section:", error.code, error.message);
    return { status: "error", message: "Không thể lưu mẫu. Vui lòng thử lại." };
  }

  revalidatePath("/", "layout");
  const sectionRow = data as SavedSectionRow;
  const savedSection = mapSavedSectionRow(sectionRow, new Map([[user.id, user.name]]));
  return {
    status: "success",
    savedSection,
    updatedAtLabel: formatDateTimeVi(savedSection.updatedAt),
  };
}

export async function updateSavedSection(input: {
  id: string;
  title?: string;
  section: MassSection;
}): Promise<SavedSectionActionResult> {
  const effectiveTitle = (input.title ?? input.section.title ?? "").trim() || "Mẫu chưa đặt tên";
  const parsedTitle = titleSchema.safeParse(effectiveTitle);
  if (!parsedTitle.success) {
    return { status: "error", message: parsedTitle.error.issues[0]?.message ?? "Tên mẫu chưa hợp lệ." };
  }

  if (!input.id || !input.section || !allowedKinds.has(input.section.kind)) {
    return { status: "error", message: "Dữ liệu mẫu cần cập nhật không hợp lệ." };
  }

  const user = await getCurrentUser();
  if (!user) {
    return { status: "error", message: "Vui lòng đăng nhập để cập nhật mẫu." };
  }

  // Giữ nguyên `section.title` (tiêu đề mục) độc lập hoàn toàn với `parsedTitle.data` (tên mẫu đã lưu)
  const cleanSection = normalizeSectionForStorage(input.section);
  const supabase = await createClient();
  const { data: prevRow } = await supabase
    .from("saved_sections")
    .select("section_data")
    .eq("id", input.id)
    .eq("created_by", user.id)
    .maybeSingle();

  const { data, error } = await supabase
    .from("saved_sections")
    .update({
      title: parsedTitle.data,
      kind: cleanSection.kind,
      section_data: { ...cleanSection, savedSectionId: input.id },
    })
    .eq("id", input.id)
    .eq("created_by", user.id)
    .select("*")
    .single();

  if (error) {
    if (isMissingTableError(error)) {
      return {
        status: "table_missing",
        message: "Tính năng lưu mẫu đang tạm gián đoạn. Vui lòng thử lại sau hoặc liên hệ quản trị viên.",
      };
    }
    console.error("[saved-sections] Failed to update saved section:", error.code, error.message);
    return { status: "error", message: "Không thể cập nhật mẫu. Có thể bạn không phải người tạo mẫu này." };
  }

  if (prevRow?.section_data) {
    const sectionPrefixes = [`mass-images/${user.id}/sections/${input.id}/`, `${user.id}/sections/${input.id}/`];
    const oldPaths = extractOwnedBunnyPathsFromSections([prevRow.section_data as MassSection], sectionPrefixes);
    const newPaths = extractOwnedBunnyPathsFromSections([cleanSection], sectionPrefixes);
    for (const oldPath of oldPaths) {
      if (!newPaths.has(oldPath)) {
        await deleteFromBunnyStorage(oldPath).catch(() => false);
      }
    }
  }

  revalidatePath("/", "layout");
  const sectionRow = data as SavedSectionRow;
  const savedSection = mapSavedSectionRow(sectionRow, new Map([[user.id, user.name]]));
  return {
    status: "success",
    savedSection,
    updatedAtLabel: formatDateTimeVi(savedSection.updatedAt),
  };
}

export async function deleteSavedSection(id: string): Promise<SavedSectionActionResult> {
  const user = await getCurrentUser();
  if (!user) {
    return { status: "error", message: "Vui lòng đăng nhập để xóa mẫu." };
  }

  const supabase = await createClient();
  const { data: prevRow } = await supabase
    .from("saved_sections")
    .select("section_data")
    .eq("id", id)
    .eq("created_by", user.id)
    .maybeSingle();

  const { error } = await supabase.from("saved_sections").delete().eq("id", id).eq("created_by", user.id);

  if (error) {
    if (isMissingTableError(error)) {
      return {
        status: "table_missing",
        message: "Tính năng lưu mẫu đang tạm gián đoạn. Vui lòng thử lại sau.",
      };
    }
    console.error("[saved-sections] Failed to delete saved section:", error.code, error.message);
    return { status: "error", message: "Không thể xóa mẫu. Vui lòng thử lại." };
  }

  if (prevRow?.section_data) {
    const mainDir = `mass-images/${user.id}/sections/${id}`;
    const legacyDir = `${user.id}/sections/${id}`;
    const paths = extractOwnedBunnyPathsFromSections([prevRow.section_data as MassSection], [
      `${mainDir}/`,
      `${legacyDir}/`,
    ]);
    for (const objectPath of paths) {
      await deleteFromBunnyStorage(objectPath).catch(() => false);
    }
    await deleteDirectoryFromBunnyStorage(mainDir).catch(() => false);
    if ([...paths].some((p) => p.startsWith(`${legacyDir}/`))) {
      await deleteDirectoryFromBunnyStorage(legacyDir).catch(() => false);
    }
  }

  revalidatePath("/", "layout");
  return { status: "deleted", id };
}
