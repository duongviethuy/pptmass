import type { ZodError } from "zod";

type PostgrestLikeError = { code?: string | null; message?: string | null } | null | undefined;

/** Kiểm tra lỗi Supabase / PostgREST do bảng chưa được tạo (`PGRST205` / `42P01`). */
export function isMissingTableError(error: PostgrestLikeError): boolean {
  return error?.code === "PGRST205" || error?.code === "42P01";
}

/** Kiểm tra lỗi Supabase / PostgREST do cột chưa tồn tại trong schema (`PGRST204` / `42703`). */
export function isMissingColumnError(error: PostgrestLikeError): boolean {
  return error?.code === "PGRST204" || error?.code === "42703";
}

/** Kiểm tra lỗi thiếu bảng, thiếu cột hoặc sai ràng buộc `NOT NULL` do schema chưa cập nhật. */
export function isSchemaMismatchError(error: PostgrestLikeError): boolean {
  return isMissingTableError(error) || isMissingColumnError(error) || error?.code === "23502";
}

/** Kiểm tra lỗi thiếu hàm RPC (`PGRST202`). */
export function isMissingRpcError(error: PostgrestLikeError): boolean {
  return error?.code === "PGRST202";
}

/** Kiểm tra lỗi bị chặn bởi chính sách RLS (`42501`). */
export function isForbiddenRlsError(error: PostgrestLikeError): boolean {
  return error?.code === "42501";
}

/** Rút gọn danh sách lỗi đầu tiên của từng trường từ `ZodError`. */
export function extractZodFieldErrors<TField extends string>(error: ZodError): Partial<Record<TField, string>> {
  const fieldErrors: Partial<Record<TField, string>> = {};
  for (const issue of error.issues) {
    const key = issue.path[0];
    if (typeof key === "string" && !(key in fieldErrors)) {
      fieldErrors[key as TField] = issue.message;
    }
  }
  return fieldErrors;
}

/** Tạo bộ HTTP headers chuẩn cho phản hồi tải tệp đính kèm (hỗ trợ tên UTF-8 tiếng Việt). */
export function buildAttachmentHeaders({
  contentType,
  fileName,
  asciiFallback,
}: {
  contentType: string;
  fileName: string;
  asciiFallback?: string;
}): Record<string, string> {
  const cleanName = fileName.replace(/[\r\n"]/g, "").trim() || "file";
  const safeAscii = (asciiFallback ?? cleanName).replace(/[\r\n"]/g, "").replace(/[^a-zA-Z0-9._-]/g, "_") || "file";
  return {
    "Content-Type": contentType,
    "Content-Disposition": `attachment; filename="${safeAscii}"; filename*=UTF-8''${encodeURIComponent(cleanName)}`,
    "Cache-Control": "no-store",
  };
}
