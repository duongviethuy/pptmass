"use client";

import {
  ExternalLink,
  FileText,
  Globe,
  Loader2,
  Lock,
  Music2,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useMemo, useState } from "react";

import { adminModerateSong } from "@/app/admin/actions";
import type { AdminModeratedSongItem } from "@/lib/admin";
import { cn } from "@/lib/utils";

export function ContentModerationPanel({
  songs,
  onSongsChange,
  onNotify,
}: {
  songs: AdminModeratedSongItem[];
  onSongsChange: (next: AdminModeratedSongItem[]) => void;
  onNotify: (type: "success" | "error", message: string) => void;
}) {
  const [songQuery, setSongQuery] = useState("");
  const [songVisibilityFilter, setSongVisibilityFilter] = useState<"all" | "public" | "private">("all");
  const [deletingSongTarget, setDeletingSongTarget] = useState<AdminModeratedSongItem | null>(null);
  const [isDeletingSong, setIsDeletingSong] = useState(false);

  const filteredSongs = useMemo(() => {
    const needle = songQuery.trim().toLocaleLowerCase("vi");
    return songs.filter((item) => {
      if (songVisibilityFilter === "public" && !item.isPublic) return false;
      if (songVisibilityFilter === "private" && item.isPublic) return false;
      if (!needle) return true;
      return [item.title, item.author, item.createdByName, item.categories.join(" ")]
        .join(" ")
        .toLocaleLowerCase("vi")
        .includes(needle);
    });
  }, [songs, songQuery, songVisibilityFilter]);

  async function handleConfirmDeleteSong() {
    if (!deletingSongTarget || isDeletingSong) return;
    setIsDeletingSong(true);
    try {
      const res = await adminModerateSong({
        songId: deletingSongTarget.id,
        songTitle: deletingSongTarget.title,
        action: "delete",
      });
      if (res.status === "error") {
        onNotify("error", res.message);
        return;
      }
      onSongsChange(songs.filter((s) => s.id !== deletingSongTarget.id));
      onNotify("success", res.message);
      setDeletingSongTarget(null);
    } catch {
      onNotify("error", "Lỗi kết nối máy chủ khi gỡ bài hát.");
    } finally {
      setIsDeletingSong(false);
    }
  }

  return (
    <div className="space-y-4">
      {/* Song filter bar */}
      <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-slate-200/90 bg-white p-3.5 shadow-2xs">
        <div className="relative min-w-56 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
          <input
            value={songQuery}
            onChange={(e) => setSongQuery(e.target.value)}
            placeholder="Tìm bài hát theo tên, tác giả, người đăng..."
            className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50/70 pr-8 pl-9 text-xs text-slate-900 outline-none placeholder:text-slate-400 focus:border-violet-400 focus:bg-white focus:ring-2 focus:ring-violet-100"
          />
          {songQuery && (
            <button
              type="button"
              onClick={() => setSongQuery("")}
              aria-label="Xóa tìm kiếm"
              className="absolute top-1/2 right-2.5 -translate-y-1/2 text-slate-400 hover:text-slate-700"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {(
            [
              { id: "all", label: `Tất cả (${songs.length})` },
              { id: "public", label: "Công khai" },
              { id: "private", label: "Riêng tư" },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setSongVisibilityFilter(opt.id)}
              className={cn(
                "h-9 rounded-lg border px-3 text-xs font-semibold transition",
                songVisibilityFilter === opt.id
                  ? "border-violet-300 bg-violet-50 text-violet-800"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900",
              )}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200/90 bg-white shadow-2xs">
        {filteredSongs.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
            <Music2 className="size-9 text-slate-300" />
            <p className="mt-2.5 text-sm font-bold text-slate-700">Không tìm thấy bài hát nào</p>
            <p className="mt-1 text-xs text-slate-500">Thử thay đổi bộ lọc hoặc từ khóa tìm kiếm.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  <th className="px-4 py-3">Bài hát</th>
                  <th className="px-3 py-3">Người đăng</th>
                  <th className="px-3 py-3">Chế độ</th>
                  <th className="px-3 py-3">Bản nhạc PDF</th>
                  <th className="px-3 py-3">Cập nhật</th>
                  <th className="px-4 py-3 text-right">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredSongs.map((song) => (
                  <tr key={song.id} className="transition hover:bg-slate-50/80">
                    <td className="px-4 py-3">
                      <p className="font-bold text-slate-900">{song.title}</p>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {song.author || "Chưa rõ tác giả"}
                        {song.categories.length > 0 && ` · ${song.categories.join(", ")}`}
                      </p>
                    </td>
                    <td className="px-3 py-3 font-medium text-slate-700">{song.createdByName}</td>
                    <td className="px-3 py-3">
                      <span
                        className={cn(
                          "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold",
                          song.isPublic
                            ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                            : "border-slate-200 bg-slate-100 text-slate-600",
                        )}
                      >
                        {song.isPublic ? <Globe className="size-3" /> : <Lock className="size-3" />}
                        {song.isPublic ? "Công khai" : "Riêng tư"}
                      </span>
                    </td>
                    <td className="px-3 py-3">
                      {song.hasPdf ? (
                        <a
                          href={`/api/download-song-pdf?id=${encodeURIComponent(song.id)}&inline=1`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 rounded-md border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-700 hover:bg-sky-100"
                        >
                          <FileText className="size-3" /> Xem PDF <ExternalLink className="size-2.5" />
                        </a>
                      ) : (
                        <span className="text-slate-400">Không có</span>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 tabular-nums text-slate-500">
                      {song.updatedAtLabel}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setDeletingSongTarget(song)}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-semibold text-rose-700 transition hover:bg-rose-100"
                      >
                        <Trash2 className="size-3" /> Gỡ bài hát
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Confirm Delete Song Dialog */}
      {deletingSongTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[75] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-2xs"
          onClick={(e) => {
            if (e.target === e.currentTarget && !isDeletingSong) setDeletingSongTarget(null);
          }}
        >
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-rose-200 bg-white text-slate-900 shadow-2xl">
            <div className="p-5 text-xs">
              <div className="flex items-start gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
                  <Trash2 className="size-5" />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Gỡ bài hát khỏi hệ thống?</h3>
                  <p className="mt-1 leading-relaxed text-slate-600">
                    Bài hát <strong className="text-slate-900">{deletingSongTarget.title}</strong> (đăng bởi{" "}
                    <strong className="text-slate-800">{deletingSongTarget.createdByName}</strong>) sẽ bị xóa vĩnh viễn và ghi nhận vào Nhật ký quản trị.
                  </p>
                </div>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-3">
              <button
                type="button"
                disabled={isDeletingSong}
                onClick={() => setDeletingSongTarget(null)}
                className="h-9 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={isDeletingSong}
                onClick={() => void handleConfirmDeleteSong()}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-rose-600 px-4 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {isDeletingSong && <Loader2 className="size-3.5 animate-spin" />}
                Xác nhận gỡ bài hát
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
