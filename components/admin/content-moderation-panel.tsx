"use client";

import {
  AlertTriangle,
  BookHeart,
  ExternalLink,
  FileText,
  Globe,
  Loader2,
  Lock,
  Music2,
  Pencil,
  Plus,
  Save,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";

import { adminModerateSong } from "@/app/admin/actions";
import { createPrayer, deletePrayer, updatePrayer } from "@/app/prayers/actions";
import type { AdminPrayerItem, AdminPublicSongItem } from "@/lib/admin";
import { cn } from "@/lib/utils";

export type ModerationSubTab = "prayers" | "songs";

export function ContentModerationPanel({
  initialSubTab = "prayers",
  prayers,
  songs,
  onPrayersChange,
  onSongsChange,
  onNotify,
}: {
  initialSubTab?: ModerationSubTab;
  prayers: AdminPrayerItem[];
  songs: AdminPublicSongItem[];
  onPrayersChange: (next: AdminPrayerItem[]) => void;
  onSongsChange: (next: AdminPublicSongItem[]) => void;
  onNotify: (type: "success" | "error", message: string) => void;
}) {
  const [subTab, setSubTab] = useState<ModerationSubTab>(initialSubTab);

  // Prayers state
  const [prayerQuery, setPrayerQuery] = useState("");
  const [prayerFormOpen, setPrayerFormOpen] = useState(false);
  const [editingPrayer, setEditingPrayer] = useState<AdminPrayerItem | null>(null);
  const [prayerTitle, setPrayerTitle] = useState("");
  const [prayerContent, setPrayerContent] = useState("");
  const [prayerError, setPrayerError] = useState<string | null>(null);
  const [isSavingPrayer, setIsSavingPrayer] = useState(false);
  const [deletingPrayerTarget, setDeletingPrayerTarget] = useState<AdminPrayerItem | null>(null);
  const [isDeletingPrayer, setIsDeletingPrayer] = useState(false);

  // Songs state
  const [songQuery, setSongQuery] = useState("");
  const [songVisibilityFilter, setSongVisibilityFilter] = useState<"all" | "public" | "private">("all");
  const [deletingSongTarget, setDeletingSongTarget] = useState<AdminPublicSongItem | null>(null);
  const [isDeletingSong, setIsDeletingSong] = useState(false);

  const filteredPrayers = useMemo(() => {
    const needle = prayerQuery.trim().toLocaleLowerCase("vi");
    if (!needle) return prayers;
    return prayers.filter((item) =>
      [item.title, item.content, item.createdByName ?? ""]
        .join(" ")
        .toLocaleLowerCase("vi")
        .includes(needle),
    );
  }, [prayers, prayerQuery]);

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

  function openCreatePrayer() {
    setEditingPrayer(null);
    setPrayerTitle("");
    setPrayerContent("");
    setPrayerError(null);
    setPrayerFormOpen(true);
  }

  function openEditPrayer(item: AdminPrayerItem) {
    setEditingPrayer(item);
    setPrayerTitle(item.title);
    setPrayerContent(item.content);
    setPrayerError(null);
    setPrayerFormOpen(true);
  }

  async function handleSavePrayer(e: FormEvent) {
    e.preventDefault();
    if (isSavingPrayer) return;
    setIsSavingPrayer(true);
    setPrayerError(null);

    try {
      const res = editingPrayer
        ? await updatePrayer({ id: editingPrayer.id, title: prayerTitle, content: prayerContent })
        : await createPrayer({ title: prayerTitle, content: prayerContent });

      if (res.status !== "success") {
        setPrayerError("message" in res ? res.message : "Không thể lưu kinh phụng vụ.");
        return;
      }

      const nextItem: AdminPrayerItem = {
        ...res.prayer,
        updatedAtLabel: res.updatedAtLabel,
      };

      if (editingPrayer) {
        onPrayersChange(prayers.map((p) => (p.id === nextItem.id ? nextItem : p)));
        onNotify("success", `Đã cập nhật kinh "${nextItem.title}".`);
      } else {
        onPrayersChange([nextItem, ...prayers]);
        onNotify("success", `Đã thêm kinh "${nextItem.title}" vào kho dùng chung.`);
      }
      setPrayerFormOpen(false);
    } catch {
      setPrayerError("Lỗi kết nối máy chủ khi lưu kinh.");
    } finally {
      setIsSavingPrayer(false);
    }
  }

  async function handleConfirmDeletePrayer() {
    if (!deletingPrayerTarget || isDeletingPrayer) return;
    setIsDeletingPrayer(true);
    try {
      const res = await deletePrayer(deletingPrayerTarget.id);
      if (res.status !== "deleted") {
        onNotify("error", "message" in res ? res.message : "Không thể xóa kinh phụng vụ.");
        return;
      }
      onPrayersChange(prayers.filter((p) => p.id !== deletingPrayerTarget.id));
      onNotify("success", `Đã xóa kinh "${deletingPrayerTarget.title}".`);
      setDeletingPrayerTarget(null);
    } catch {
      onNotify("error", "Lỗi kết nối máy chủ khi xóa kinh.");
    } finally {
      setIsDeletingPrayer(false);
    }
  }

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
      {/* Sub-tab switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800/90 bg-[#0f1624] p-3">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSubTab("prayers")}
            className={cn(
              "inline-flex h-9 items-center gap-2 rounded-lg border px-3.5 text-xs font-bold transition",
              subTab === "prayers"
                ? "border-violet-500/40 bg-violet-500/20 text-violet-200"
                : "border-slate-800 bg-slate-900/70 text-slate-400 hover:border-slate-700 hover:text-slate-200",
            )}
          >
            <BookHeart className="size-3.5" />
            Kinh phụng vụ ({prayers.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab("songs")}
            className={cn(
              "inline-flex h-9 items-center gap-2 rounded-lg border px-3.5 text-xs font-bold transition",
              subTab === "songs"
                ? "border-violet-500/40 bg-violet-500/20 text-violet-200"
                : "border-slate-800 bg-slate-900/70 text-slate-400 hover:border-slate-700 hover:text-slate-200",
            )}
          >
            <Music2 className="size-3.5" />
            Kiểm duyệt Bài hát ({songs.length})
          </button>
        </div>

        {subTab === "prayers" && (
          <button
            type="button"
            onClick={openCreatePrayer}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-violet-600 px-3.5 text-xs font-bold text-white transition hover:bg-violet-500"
          >
            <Plus className="size-3.5" /> Thêm Kinh mới
          </button>
        )}
      </div>

      {subTab === "prayers" ? (
        <div className="space-y-3.5">
          {/* Search bar */}
          <div className="rounded-xl border border-slate-800/90 bg-[#0f1624] p-3.5">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-500" />
              <input
                value={prayerQuery}
                onChange={(e) => setPrayerQuery(e.target.value)}
                placeholder="Tìm kinh theo tiêu đề, nội dung hoặc người tạo..."
                className="h-9 w-full rounded-lg border border-slate-800 bg-slate-900/90 pr-8 pl-9 text-xs text-slate-100 outline-none placeholder:text-slate-500 focus:border-violet-500"
              />
              {prayerQuery && (
                <button
                  type="button"
                  onClick={() => setPrayerQuery("")}
                  aria-label="Xóa tìm kiếm"
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 text-slate-500 hover:text-slate-200"
                >
                  <X className="size-3.5" />
                </button>
              )}
            </div>
          </div>

          {filteredPrayers.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-slate-800/90 bg-[#0f1624] px-6 py-14 text-center">
              <BookHeart className="size-9 text-slate-600" />
              <p className="mt-2.5 text-sm font-bold text-slate-300">
                {prayers.length === 0 ? "Kho Kinh phụng vụ chưa có dữ liệu" : "Không tìm thấy kinh phù hợp"}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Các kinh dùng chung tại đây sẽ xuất hiện trực tiếp trong nút &ldquo;+ Chèn Kinh có sẵn&rdquo; của trình soạn slide.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {filteredPrayers.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-col justify-between rounded-xl border border-slate-800/90 bg-[#0f1624] p-4 transition hover:border-slate-700"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <h3 className="text-sm font-bold text-white">{item.title}</h3>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditPrayer(item)}
                          title="Chỉnh sửa kinh"
                          className="inline-flex size-7 items-center justify-center rounded-lg border border-slate-700 bg-slate-800/80 text-slate-300 hover:bg-slate-700 hover:text-white"
                        >
                          <Pencil className="size-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingPrayerTarget(item)}
                          title="Xóa kinh"
                          className="inline-flex size-7 items-center justify-center rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      </div>
                    </div>
                    <p className="mt-2 line-clamp-3 whitespace-pre-line text-xs leading-relaxed text-slate-400">
                      {item.content}
                    </p>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-800/80 pt-2.5 text-[11px] text-slate-500">
                    <span>Người tạo: {item.createdByName || "Quản trị viên"}</span>
                    <span className="tabular-nums">{item.updatedAtLabel}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-3.5">
          {/* Song filter bar */}
          <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-slate-800/90 bg-[#0f1624] p-3.5">
            <div className="relative min-w-56 flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-500" />
              <input
                value={songQuery}
                onChange={(e) => setSongQuery(e.target.value)}
                placeholder="Tìm bài hát theo tên, tác giả, người đăng..."
                className="h-9 w-full rounded-lg border border-slate-800 bg-slate-900/90 pr-8 pl-9 text-xs text-slate-100 outline-none placeholder:text-slate-500 focus:border-violet-500"
              />
              {songQuery && (
                <button
                  type="button"
                  onClick={() => setSongQuery("")}
                  aria-label="Xóa tìm kiếm"
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 text-slate-500 hover:text-slate-200"
                >
                  <X className="size-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              {(
                [
                  { id: "all", label: "Tất cả" },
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
                      ? "border-violet-500/40 bg-violet-500/20 text-violet-200"
                      : "border-slate-800 bg-slate-900/70 text-slate-400 hover:text-slate-200",
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-hidden rounded-xl border border-slate-800/90 bg-[#0f1624]">
            {filteredSongs.length === 0 ? (
              <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
                <Music2 className="size-9 text-slate-600" />
                <p className="mt-2.5 text-sm font-bold text-slate-300">Không tìm thấy bài hát nào</p>
                <p className="mt-1 text-xs text-slate-500">Thử thay đổi bộ lọc hoặc từ khóa tìm kiếm.</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[680px] border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-800/90 bg-slate-900/60 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                      <th className="px-4 py-3">Bài hát</th>
                      <th className="px-3 py-3">Người đăng</th>
                      <th className="px-3 py-3">Chế độ</th>
                      <th className="px-3 py-3">Bản nhạc PDF</th>
                      <th className="px-3 py-3">Cập nhật</th>
                      <th className="px-4 py-3 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/80">
                    {filteredSongs.map((song) => (
                      <tr key={song.id} className="transition hover:bg-slate-900/45">
                        <td className="px-4 py-3">
                          <p className="font-bold text-white">{song.title}</p>
                          <p className="mt-0.5 text-[11px] text-slate-400">
                            {song.author || "Chưa rõ tác giả"}
                            {song.categories.length > 0 && ` · ${song.categories.join(", ")}`}
                          </p>
                        </td>
                        <td className="px-3 py-3 font-medium text-slate-300">{song.createdByName}</td>
                        <td className="px-3 py-3">
                          <span
                            className={cn(
                              "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold",
                              song.isPublic
                                ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-200"
                                : "border-slate-700 bg-slate-800 text-slate-300",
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
                              className="inline-flex items-center gap-1 rounded-md border border-sky-500/30 bg-sky-500/10 px-2 py-0.5 text-[11px] font-semibold text-sky-200 hover:bg-sky-500/20"
                            >
                              <FileText className="size-3" /> Xem PDF <ExternalLink className="size-2.5" />
                            </a>
                          ) : (
                            <span className="text-slate-600">Không có</span>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-3 py-3 tabular-nums text-slate-400">
                          {song.updatedAtLabel}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => setDeletingSongTarget(song)}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 py-1 text-[11px] font-semibold text-rose-300 transition hover:bg-rose-500/20"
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
        </div>
      )}

      {/* Create / Edit Prayer Dialog */}
      {prayerFormOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="prayer-form-dialog-title"
          className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget && !isSavingPrayer) setPrayerFormOpen(false);
          }}
        >
          <form
            onSubmit={(e) => void handleSavePrayer(e)}
            className="w-full max-w-xl overflow-hidden rounded-2xl border border-slate-800 bg-[#0f1624] text-slate-100 shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
              <div className="flex items-center gap-2.5">
                <span className="flex size-8 items-center justify-center rounded-lg bg-violet-500/15 text-violet-300">
                  <BookHeart className="size-4" />
                </span>
                <h3 id="prayer-form-dialog-title" className="text-sm font-bold text-white">
                  {editingPrayer ? "Chỉnh sửa Kinh phụng vụ" : "Thêm Kinh phụng vụ dùng chung"}
                </h3>
              </div>
              <button
                type="button"
                disabled={isSavingPrayer}
                onClick={() => setPrayerFormOpen(false)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="space-y-3.5 p-5 text-xs">
              <div>
                <label className="mb-1 block font-semibold text-slate-300">Tên kinh *</label>
                <input
                  required
                  maxLength={160}
                  value={prayerTitle}
                  onChange={(e) => setPrayerTitle(e.target.value)}
                  placeholder="VD: Kinh Tin Kính, Kinh Hòa Bình..."
                  className="h-9 w-full rounded-lg border border-slate-700 bg-slate-900 px-3 text-slate-100 outline-none focus:border-violet-500"
                />
              </div>
              <div>
                <label className="mb-1 block font-semibold text-slate-300">
                  Nội dung kinh * <span className="font-normal text-slate-500">(cách dòng trống để chia slide tự động)</span>
                </label>
                <textarea
                  required
                  rows={9}
                  maxLength={10000}
                  value={prayerContent}
                  onChange={(e) => setPrayerContent(e.target.value)}
                  placeholder="Nhập nội dung kinh phụng vụ..."
                  className="w-full rounded-lg border border-slate-700 bg-slate-900 p-3 leading-relaxed text-slate-100 outline-none focus:border-violet-500"
                />
              </div>

              {prayerError && (
                <p className="rounded-lg border border-rose-500/35 bg-rose-500/10 px-3 py-2 font-medium text-rose-200">
                  {prayerError}
                </p>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-800 bg-slate-900/60 px-5 py-3">
              <button
                type="button"
                disabled={isSavingPrayer}
                onClick={() => setPrayerFormOpen(false)}
                className="h-9 rounded-lg border border-slate-700 bg-slate-800 px-3.5 text-xs font-semibold text-slate-200 hover:bg-slate-700"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={isSavingPrayer}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-violet-600 px-4 text-xs font-bold text-white hover:bg-violet-500 disabled:opacity-60"
              >
                {isSavingPrayer ? <Loader2 className="size-3.5 animate-spin" /> : <Save className="size-3.5" />}
                {editingPrayer ? "Lưu cập nhật" : "Thêm kinh mới"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Confirm Delete Prayer Dialog */}
      {deletingPrayerTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[75] flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget && !isDeletingPrayer) setDeletingPrayerTarget(null);
          }}
        >
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-rose-500/35 bg-[#0f1624] text-slate-100 shadow-2xl">
            <div className="p-5 text-xs">
              <div className="flex items-start gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-rose-500/15 text-rose-300">
                  <AlertTriangle className="size-5" />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-white">Xóa Kinh phụng vụ?</h3>
                  <p className="mt-1 leading-relaxed text-slate-400">
                    Kinh <strong className="text-white">{deletingPrayerTarget.title}</strong> sẽ bị xóa khỏi kho Kinh có sẵn. Các bài trình chiếu đã chèn nội dung kinh trước đó không bị ảnh hưởng.
                  </p>
                </div>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-slate-800 bg-slate-900/60 px-5 py-3">
              <button
                type="button"
                disabled={isDeletingPrayer}
                onClick={() => setDeletingPrayerTarget(null)}
                className="h-9 rounded-lg border border-slate-700 bg-slate-800 px-3.5 text-xs font-semibold text-slate-200 hover:bg-slate-700"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={isDeletingPrayer}
                onClick={() => void handleConfirmDeletePrayer()}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-rose-600 px-4 text-xs font-bold text-white hover:bg-rose-500 disabled:opacity-60"
              >
                {isDeletingPrayer && <Loader2 className="size-3.5 animate-spin" />}
                Xác nhận xóa
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Delete Song Dialog */}
      {deletingSongTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[75] flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs"
          onClick={(e) => {
            if (e.target === e.currentTarget && !isDeletingSong) setDeletingSongTarget(null);
          }}
        >
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-rose-500/35 bg-[#0f1624] text-slate-100 shadow-2xl">
            <div className="p-5 text-xs">
              <div className="flex items-start gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-rose-500/15 text-rose-300">
                  <Trash2 className="size-5" />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-white">Gỡ bài hát khỏi hệ thống?</h3>
                  <p className="mt-1 leading-relaxed text-slate-400">
                    Bài hát <strong className="text-white">{deletingSongTarget.title}</strong> (đăng bởi{" "}
                    <strong className="text-slate-200">{deletingSongTarget.createdByName}</strong>) sẽ bị xóa vĩnh viễn và ghi nhận vào Nhật ký quản trị.
                  </p>
                </div>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-slate-800 bg-slate-900/60 px-5 py-3">
              <button
                type="button"
                disabled={isDeletingSong}
                onClick={() => setDeletingSongTarget(null)}
                className="h-9 rounded-lg border border-slate-700 bg-slate-800 px-3.5 text-xs font-semibold text-slate-200 hover:bg-slate-700"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={isDeletingSong}
                onClick={() => void handleConfirmDeleteSong()}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-rose-600 px-4 text-xs font-bold text-white hover:bg-rose-500 disabled:opacity-60"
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
