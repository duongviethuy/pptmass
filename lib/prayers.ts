import { getCurrentUser, resolveProfileDisplayNames } from "@/lib/auth";
import type { Prayer } from "@/lib/pptmass-types";
import { isMissingTableError } from "@/lib/supabase/errors";
import { createClient } from "@/lib/supabase/server";

export type PrayerRow = {
  id: string;
  title: string;
  content: string;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type ListPrayersResult = {
  prayers: Prayer[];
  tableMissing: boolean;
  error?: string;
};

export function mapPrayerRow(row: PrayerRow, displayNames?: ReadonlyMap<string, string>): Prayer {
  return {
    id: row.id,
    title: row.title,
    content: row.content,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    createdBy: row.created_by ?? undefined,
    createdByName: row.created_by ? displayNames?.get(row.created_by) : undefined,
  };
}

/** Lấy danh sách các kinh từ Supabase (gọi bên trong <Suspense>). */
export async function listPrayers(limit = 200): Promise<ListPrayersResult> {
  "use cache: private";

  const user = await getCurrentUser();
  const supabase = await createClient();
  const { data, error } = await supabase.from("prayers").select("*").order("title", { ascending: true }).limit(limit);

  if (error) {
    if (isMissingTableError(error)) {
      return { prayers: [], tableMissing: true };
    }
    console.error("[prayers] Failed to list prayers:", error.code, error.message);
    return { prayers: [], tableMissing: false, error: error.message };
  }

  const rows = (data ?? []) as PrayerRow[];
  const displayNames = await resolveProfileDisplayNames(
    rows.map((row) => row.created_by),
    user ? [user] : undefined,
  );

  return {
    prayers: rows.map((row) => mapPrayerRow(row, displayNames)),
    tableMissing: false,
  };
}
