"use server";

import { revalidatePath } from "next/cache";
import { randomUUID } from "node:crypto";
import { z } from "zod";

import { getCurrentUser } from "@/lib/auth";
import {
  deleteDirectoryFromR2Storage,
  deleteFromR2Storage,
  downloadFromR2Storage,
  extractR2ObjectPathFromUrl,
  uploadToR2Storage,
} from "@/lib/r2-storage";
import { formatDateTimeVi, isValidUuid } from "@/lib/format";
import { extractLibraryImageIdFromUrl } from "@/lib/library-images";
import { normalizeSectionForStorage } from "@/lib/payload-normalizer";
import type { MassSection, SavedSection } from "@/lib/pptmass-types";
import { mapSavedSectionRow, type SavedSectionRow } from "@/lib/saved-sections";
import { collectImageUrlsFromSections, replaceImageUrlsInSections } from "@/lib/section-media";
import { extractOwnedR2PathsFromSections } from "@/lib/slides";
import { cloneSectionWithNewId, unifyLegacySections } from "@/lib/slide-utils";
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
  const cleanSection = normalizeSectionForStorage(unifyLegacySections([input.section])[0]);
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

/** Nhân bản slide thuộc người dùng, cấp ID mới và sao chép các ảnh R2 thuộc thư mục riêng của slide gốc. */
export async function duplicateSavedSection(input: { id: string; title: string }): Promise<SavedSectionActionResult> {
  const parsedTitle = titleSchema.safeParse(input.title);
  if (!parsedTitle.success) {
    return { status: "error", message: parsedTitle.error.issues[0]?.message ?? "Tên slide chưa hợp lệ." };
  }
  if (!isValidUuid(input.id)) {
    return { status: "error", message: "Slide cần nhân bản không hợp lệ." };
  }

  const user = await getCurrentUser();
  if (!user) return { status: "error", message: "Vui lòng đăng nhập để nhân bản slide." };

  const supabase = await createClient();
  const { data: sourceRow, error: sourceError } = await supabase
    .from("saved_sections")
    .select("*")
    .eq("id", input.id)
    .eq("created_by", user.id)
    .maybeSingle();

  if (sourceError) {
    if (isMissingTableError(sourceError)) {
      return { status: "table_missing", message: "Danh sách slide đã lưu hiện chưa sẵn sàng." };
    }
    console.error("[saved-sections] Failed to read slide for duplication:", sourceError.code, sourceError.message);
    return { status: "error", message: "Không thể đọc slide cần nhân bản. Vui lòng thử lại." };
  }
  if (!sourceRow) return { status: "error", message: "Không tìm thấy slide hoặc bạn không có quyền truy cập." };

  const source = sourceRow as SavedSectionRow;
  if (!allowedKinds.has(source.section_data?.kind) || source.kind !== source.section_data.kind) {
    return { status: "error", message: "Dữ liệu slide cần nhân bản không hợp lệ." };
  }

  const newId = randomUUID();
  const sourcePrefixes = [`users/${user.id}/sections/${source.id}/`];
  const ownedPaths = extractOwnedR2PathsFromSections([source.section_data], sourcePrefixes);
  const uploadedPaths: string[] = [];
  let rowSaved = false;

  try {
    let duplicatedSection = cloneSectionWithNewId(
      unifyLegacySections([source.section_data])[0],
      newId,
      { overrideSavedSectionId: newId },
    );
    if (ownedPaths.size > 0) {
      const urlMap = new Map<string, string>();
      const sourceUrls = collectImageUrlsFromSections([source.section_data]);

      for (const sourcePath of ownedPaths) {
        const sourcePrefix = sourcePrefixes.find((prefix) => sourcePath.startsWith(prefix));
        const sourceUrl = sourceUrls.find((url) => extractR2ObjectPathFromUrl(url) === sourcePath);
        const relativePath = sourcePrefix ? sourcePath.slice(sourcePrefix.length) : "";
        if (!sourcePrefix || !relativePath || !sourceUrl) {
          throw new Error("Không thể xác định đường dẫn ảnh của slide cần nhân bản.");
        }
        if (!relativePath.split("/").every((segment) => /^[\p{L}\p{N}._-]+$/u.test(segment) && segment !== "." && segment !== "..")) {
          throw new Error("Đường dẫn ảnh của slide cần nhân bản không hợp lệ.");
        }

        const downloaded = await downloadFromR2Storage(sourcePath);
        if (!downloaded) throw new Error("Không thể tải ảnh của slide để nhân bản.");

        const destinationPrefix = `users/${user.id}/sections/${newId}/`;
        const uploaded = await uploadToR2Storage({
          buffer: downloaded.buffer,
          objectPath: `${destinationPrefix}${relativePath}`,
          contentType: downloaded.contentType,
        });
        uploadedPaths.push(uploaded.objectPath);
        for (const matchingUrl of sourceUrls.filter((url) => extractR2ObjectPathFromUrl(url) === sourcePath)) {
          urlMap.set(matchingUrl, uploaded.publicUrl);
        }
      }

      duplicatedSection = replaceImageUrlsInSections([duplicatedSection], urlMap)[0] ?? duplicatedSection;
    }

    const cleanSection = normalizeSectionForStorage(duplicatedSection);
    const { data, error } = await supabase
      .from("saved_sections")
      .insert({
        id: newId,
        title: parsedTitle.data,
        kind: cleanSection.kind,
        section_data: { ...cleanSection, savedSectionId: newId },
        created_by: user.id,
      })
      .select("*")
      .single();

    if (error) {
      if (isSchemaMismatchError(error)) {
        await Promise.all(uploadedPaths.map((path) => deleteFromR2Storage(path).catch(() => false)));
        return { status: "table_missing", message: "Danh sách slide đã lưu hiện chưa sẵn sàng." };
      }
      console.error("[saved-sections] Failed to save duplicated slide:", error.code, error.message);
      await Promise.all(uploadedPaths.map((path) => deleteFromR2Storage(path).catch(() => false)));
      return { status: "error", message: "Không thể nhân bản slide. Vui lòng thử lại." };
    }

    rowSaved = true;
    const savedSection = mapSavedSectionRow(data as SavedSectionRow, new Map([[user.id, user.name]]));
    revalidatePath("/", "layout");
    return { status: "success", savedSection, updatedAtLabel: formatDateTimeVi(savedSection.updatedAt) };
  } catch (error) {
    if (!rowSaved) {
      await Promise.all(uploadedPaths.map((path) => deleteFromR2Storage(path).catch(() => false)));
    }
    console.error("[saved-sections] Failed to duplicate slide assets:", error);
    return {
      status: "error",
      message: error instanceof Error && error.message.startsWith("Không thể")
        ? error.message
        : "Không thể nhân bản slide. Vui lòng thử lại.",
    };
  }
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
  const cleanSection = normalizeSectionForStorage(unifyLegacySections([input.section])[0]);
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
    const sectionPrefixes = [`users/${user.id}/sections/${input.id}/`];
    const [oldPaths, newPaths] = await Promise.all([
      resolveSectionObjectPaths(supabase, user.id, [prevRow.section_data as MassSection], sectionPrefixes),
      resolveSectionObjectPaths(supabase, user.id, [cleanSection], sectionPrefixes),
    ]);
    const deletedPaths: string[] = [];
    for (const oldPath of oldPaths) {
      if (!newPaths.has(oldPath)) {
        const ok = await deleteFromR2Storage(oldPath).catch(() => false);
        if (ok) deletedPaths.push(oldPath);
      }
    }
    if (deletedPaths.length > 0) {
      await supabase
        .from("library_images")
        .delete()
        .eq("owner_id", user.id)
        .in("object_path", deletedPaths);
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
    const mainDir = `users/${user.id}/sections/${id}`;
    const paths = await resolveSectionObjectPaths(supabase, user.id, [prevRow.section_data as MassSection], [`${mainDir}/`]);
    const deletedPaths: string[] = [];
    for (const objectPath of paths) {
      const ok = await deleteFromR2Storage(objectPath).catch(() => false);
      if (ok) deletedPaths.push(objectPath);
    }
    const dirDeleted = await deleteDirectoryFromR2Storage(mainDir).catch(() => false);
    if (deletedPaths.length > 0) {
      await supabase
        .from("library_images")
        .delete()
        .eq("owner_id", user.id)
        .in("object_path", deletedPaths);
    }
    if (dirDeleted) {
      await supabase
        .from("library_images")
        .delete()
        .eq("owner_id", user.id)
        .like("object_path", `${mainDir}/%`);
    }
  }

  revalidatePath("/", "layout");
  return { status: "deleted", id };
}

async function resolveSectionObjectPaths(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userId: string,
  sections: MassSection[],
  ownedPrefixes: string[],
): Promise<Set<string>> {
  const paths = new Set<string>();
  const libraryIds = new Set<string>();

  for (const url of collectImageUrlsFromSections(sections)) {
    const directPath = extractR2ObjectPathFromUrl(url);
    if (directPath) {
      paths.add(directPath);
      continue;
    }
    const libId = extractLibraryImageIdFromUrl(url);
    if (libId) libraryIds.add(libId);
  }

  if (libraryIds.size > 0) {
    const { data, error } = await supabase
      .from("library_images")
      .select("object_path")
      .eq("owner_id", userId)
      .in("id", [...libraryIds]);
    if (!error && Array.isArray(data)) {
      for (const row of data as Array<{ object_path?: string | null }>) {
        if (row.object_path) paths.add(row.object_path);
      }
    }
  }

  const filtered = new Set<string>();
  for (const p of paths) {
    if (ownedPrefixes.some((prefix) => p.startsWith(prefix))) filtered.add(p);
  }
  return filtered;
}
