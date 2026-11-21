import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/**
 * Tạo Supabase Admin Client bằng Service Role / Secret Key (chỉ chạy trên server).
 * Trả về `null` nếu dự án chưa cấu hình `SUPABASE_SERVICE_ROLE_KEY` hoặc `SUPABASE_SECRET_KEY`.
 */
export function createAdminClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const serviceKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || process.env.SUPABASE_SECRET_KEY?.trim() || "";

  if (!url || !serviceKey) return null;

  return createClient(url, serviceKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}

export function isSupabaseAdminKeyConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() &&
      (process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || process.env.SUPABASE_SECRET_KEY?.trim()),
  );
}
