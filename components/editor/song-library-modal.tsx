"use client";

import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import {
  ArrowLeft,
  ChevronRight,
  Copy,
  GripVertical,
  Music2,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  UserCheck,
  X,
} from "lucide-react";
import Link from "next/link";
import { memo, useEffect, useMemo, useState } from "react";

import { SONG_CATEGORY_FILTERS, type SongFilterScope } from "@/components/editor/section-meta";
import type { Song, SongPart } from "@/lib/pptmass-types";
import { SONG_PART_KIND_META } from "@/lib/song-constants";
import { cn } from "@/lib/utils";

type QueuedSongPart = {
  uid: string;
  part: SongPart;
};

let uidCounter = 1;
function nextPartUid(partId: string): string {
  uidCounter += 1;
  return `${partId}-${uidCounter}`;
}

function buildDefaultOrder(parts: SongPart[]): QueuedSongPart[] {
  return parts.map((part) => ({ uid: nextPartUid(part.id), part }));
}

const SortableQueuedPartRow = memo(function SortableQueuedPartRow({
  item,
  index,
  onDuplicate,
  onRemove,
}: {
  item: QueuedSongPart;
  index: number;
  onDuplicate: () => void;
  onRemove: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: item.uid,
  });

  const style = {
    transform: CSS.Translate.toString(transform),
    transition: isDragging ? undefined : transition,
  };

  const badgeClass = SONG_PART_KIND_META[item.part.kind]?.badgeClass ?? "bg-slate-100 text-slate-700";

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={cn(
        "flex items-center gap-2 rounded-xl border bg-white px-2.5 py-2",
        isDragging
          ? "border-dashed border-violet-300 bg-violet-50/40 opacity-40"
          : "border-slate-200/90 hover:border-slate-300",
      )}
    >
      <button
        type="button"
        {...attributes}
        {...listeners}
        aria-label={`Kéo để đổi vị trí ${item.part.label}`}
        className="flex size-7 shrink-0 touch-none cursor-grab items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 active:cursor-grabbing"
      >
        <GripVertical className="size-4" />
      </button>

      <span className="w-5 shrink-0 text-center text-[11px] font-bold tabular-nums text-slate-400">
        {index + 1}
      </span>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-1.5">
          <span className={cn("inline-flex shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold", badgeClass)}>
            {item.part.label}
          </span>
        </div>
        <p className="mt-1 line-clamp-1 text-[11px] text-slate-500">{item.part.lyrics.trim()}</p>
      </div>

      <div className="flex shrink-0 items-center gap-0.5">
        <button
          type="button"
          onClick={onDuplicate}
          title="Nhân bản phần này (lặp lại)"
          aria-label={`Nhân bản ${item.part.label}`}
          className="inline-flex size-7 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-violet-50 hover:text-violet-700"
        >
          <Copy className="size-3.5" />
        </button>
        <button
          type="button"
          onClick={onRemove}
          title="Bỏ khỏi thứ tự hát"
          aria-label={`Bỏ ${item.part.label}`}
          className="inline-flex size-7 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-rose-50 hover:text-rose-600"
        >
          <X className="size-3.5" />
        </button>
      </div>
    </div>
  );
});

/**
 * Hộp thoại chọn bài hát và sắp xếp thứ tự hát (kéo thả đổi vị trí, lặp Điệp khúc, thêm/bớt phần)
 * trước khi chèn nội dung bài hát vào slide.
 */
export function SongLibraryModal({
  songs,
  usingDemoSongs,
  currentUserId,
  readOnly,
  onSelectSong,
  onClose,
}: {
  songs: Song[];
  usingDemoSongs: boolean;
  currentUserId?: string;
  readOnly: boolean;
  onSelectSong: (song: Song, orderedParts?: SongPart[]) => void;
  onClose: () => void;
}) {
  const [scope, setScope] = useState<SongFilterScope>("all");
  const [category, setCategory] = useState("Tất cả");
  const [query, setQuery] = useState("");
  const [selectedSong, setSelectedSong] = useState<Song | null>(null);
  const [queuedParts, setQueuedParts] = useState<QueuedSongPart[]>([]);
  const [activeDragUid, setActiveDragUid] = useState<string | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);

  const filteredSongs = useMemo(() => {
    const keyword = query.trim().toLocaleLowerCase("vi-VN");
    return songs.filter((song) => {
      const isMine = Boolean(currentUserId && song.createdBy === currentUserId);
      const isPublic = song.isPublic !== false;
      if (scope === "mine" && !isMine) return false;
      if (scope === "public" && !isPublic) return false;

      const cats = song.categories ?? song.tags ?? [];
      if (category !== "Tất cả" && !cats.includes(category)) return false;

      if (!keyword) return true;
      const hay = [song.title, song.author ?? "", ...cats, ...(song.topics ?? [])].join(" ").toLocaleLowerCase("vi-VN");
      return hay.includes(keyword);
    });
  }, [songs, currentUserId, scope, category, query]);

  const activeDragItem = useMemo(
    () => (activeDragUid ? queuedParts.find((item) => item.uid === activeDragUid) ?? null : null),
    [activeDragUid, queuedParts],
  );

  function handlePickSong(song: Song) {
    if (readOnly) return;
    if (!song.parts || song.parts.length === 0) {
      onSelectSong(song, []);
      return;
    }
    setSelectedSong(song);
    setQueuedParts(buildDefaultOrder(song.parts));
  }

  function handleDragStart(event: DragStartEvent) {
    setActiveDragUid(String(event.active.id));
  }

  function handleDragEnd(event: DragEndEvent) {
    setActiveDragUid(null);
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    setQueuedParts((prev) => {
      const oldIndex = prev.findIndex((item) => item.uid === active.id);
      const newIndex = prev.findIndex((item) => item.uid === over.id);
      if (oldIndex < 0 || newIndex < 0) return prev;
      return arrayMove(prev, oldIndex, newIndex);
    });
  }

  function handleConfirmInsert() {
    if (!selectedSong || readOnly) return;
    onSelectSong(
      selectedSong,
      queuedParts.map((item) => item.part),
    );
  }

  return (
    <div
      className="animate-modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label="Chèn nội dung bài hát"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div className="animate-modal-panel flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
          <div className="flex min-w-0 items-center gap-2.5">
            {selectedSong ? (
              <button
                type="button"
                onClick={() => setSelectedSong(null)}
                aria-label="Quay lại chọn bài hát"
                className="inline-flex size-8 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
              >
                <ArrowLeft className="size-4" />
              </button>
            ) : (
              <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-700">
                <Music2 className="size-4" />
              </span>
            )}
            <div className="min-w-0">
              <h2 className="truncate text-sm font-bold text-slate-900">
                {selectedSong ? `Sắp xếp thứ tự hát: ${selectedSong.title}` : "Chèn nội dung bài hát"}
              </h2>
              <p className="truncate text-[11px] text-slate-500">
                {selectedSong
                  ? "Kéo thả để đổi thứ tự hát hoặc thêm/bớt phần trước khi chèn vào slide."
                  : usingDemoSongs
                    ? "Đang hiển thị bài hát mẫu"
                    : `${songs.length} bài hát có sẵn — chọn bài để sắp xếp thứ tự hát`}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng"
            className="rounded-xl p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="size-4" />
          </button>
        </div>

        {/* STEP 1: Chọn bài hát */}
        {!selectedSong ? (
          <>
            <div className="space-y-3 border-b border-slate-100 bg-slate-50/70 px-5 py-3.5">
              <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
                <div className="relative flex-1">
                  <Search className="absolute top-2.5 left-3 size-3.5 text-slate-400" />
                  <input
                    value={query}
                    autoFocus
                    onChange={(event) => setQuery(event.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white py-2 pr-3 pl-8 text-xs outline-none placeholder:text-slate-400 focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
                    placeholder="Tìm tên bài, tác giả, lời..."
                  />
                </div>

                <div className="inline-flex shrink-0 rounded-xl bg-slate-200/70 p-1">
                  {(
                    [
                      { id: "all", label: "Tất cả" },
                      { id: "mine", label: "Của tôi" },
                      { id: "public", label: "Công khai" },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setScope(tab.id)}
                      className={cn(
                        "rounded-lg px-3 py-1 text-[11px] font-semibold transition",
                        scope === tab.id ? "bg-white text-violet-700 shadow-2xs" : "text-slate-600 hover:text-slate-900",
                      )}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {SONG_CATEGORY_FILTERS.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={cn(
                      "rounded-full border px-2.5 py-0.5 text-[11px] font-semibold transition",
                      category === cat
                        ? "border-violet-600 bg-violet-700 text-white"
                        : "border-slate-200 bg-white text-slate-600 hover:border-violet-200 hover:text-violet-700",
                    )}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-5">
              {filteredSongs.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-200 px-4 py-10 text-center text-xs text-slate-400">
                  Không có bài hát phù hợp với bộ lọc hiện tại.
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {filteredSongs.map((song) => {
                    const isMine = Boolean(currentUserId && song.createdBy === currentUserId);
                    const labels = song.categories?.length ? song.categories : song.tags;

                    return (
                      <button
                        key={song.id}
                        type="button"
                        disabled={readOnly}
                        onClick={() => handlePickSong(song)}
                        className="group flex items-center gap-3 rounded-2xl border border-slate-200/80 bg-white p-3 text-left transition hover:border-violet-300 hover:bg-violet-50/30 disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-700 group-hover:bg-violet-100">
                          <Music2 className="size-4" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1">
                            <span className="truncate text-xs font-bold text-slate-900 group-hover:text-violet-700">
                              {song.title}
                            </span>
                            {isMine && (
                              <span title="Bài hát của bạn" className="shrink-0">
                                <UserCheck className="size-3 text-violet-600" />
                              </span>
                            )}
                          </div>
                          <span className="mt-0.5 block truncate text-[11px] text-slate-400">
                            {song.parts.length} phần lời
                            {labels.length > 0 ? ` · ${labels[0]}` : ""}
                            {song.author ? ` · ${song.author}` : ""}
                          </span>
                        </div>
                        <ChevronRight className="size-4 shrink-0 text-slate-300 transition group-hover:translate-x-0.5 group-hover:text-violet-700" />
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-3">
              <Link
                href="/songs/new"
                className="inline-flex items-center gap-1.5 rounded-xl border border-dashed border-violet-300 bg-white px-3.5 py-2 text-xs font-bold text-violet-700 transition hover:bg-violet-50"
              >
                <Plus className="size-3.5" /> Tạo bài hát mới
              </Link>
              <button
                type="button"
                onClick={onClose}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-600 transition hover:bg-slate-50"
              >
                Đóng
              </button>
            </div>
          </>
        ) : (
          /* STEP 2: Sắp xếp thứ tự hát (kéo thả) trước khi chèn vào slide */
          <>
            <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 overflow-y-auto p-5 md:grid-cols-[240px_minmax(0,1fr)]">
              {/* Cột trái: Các phần lời gốc của bài hát */}
              <div className="flex flex-col gap-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                  Các phần có sẵn ({selectedSong.parts.length})
                </p>
                <div className="space-y-1.5">
                  {selectedSong.parts.map((part) => {
                    const badgeClass =
                      SONG_PART_KIND_META[part.kind]?.badgeClass ?? "bg-slate-100 text-slate-700";
                    return (
                      <button
                        key={part.id}
                        type="button"
                        onClick={() =>
                          setQueuedParts((prev) => [...prev, { uid: nextPartUid(part.id), part }])
                        }
                        className="group flex w-full items-start gap-2 rounded-xl border border-slate-200/80 bg-slate-50/60 p-2.5 text-left transition hover:border-violet-300 hover:bg-violet-50/40"
                      >
                        <div className="min-w-0 flex-1">
                          <span className={cn("inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold", badgeClass)}>
                            {part.label}
                          </span>
                          <p className="mt-1 line-clamp-2 text-[11px] leading-4 text-slate-500">
                            {part.lyrics.trim()}
                          </p>
                        </div>
                        <span className="mt-0.5 inline-flex size-6 shrink-0 items-center justify-center rounded-lg border border-violet-200 bg-white text-violet-700 transition group-hover:bg-violet-700 group-hover:text-white">
                          <Plus className="size-3.5" />
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Cột phải: Danh sách thứ tự hát có thể kéo thả */}
              <div className="flex min-w-0 flex-col gap-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Thứ tự hát sẽ chèn ({queuedParts.length})
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setQueuedParts(buildDefaultOrder(selectedSong.parts))}
                      className="inline-flex h-7 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 text-[11px] font-semibold text-slate-600 transition hover:bg-slate-50"
                    >
                      <RotateCcw className="size-3" /> Mặc định
                    </button>
                    {queuedParts.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setQueuedParts([])}
                        className="inline-flex h-7 items-center gap-1 rounded-lg px-2 text-[11px] font-semibold text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="size-3" /> Xóa hết
                      </button>
                    )}
                  </div>
                </div>

                {queuedParts.length === 0 ? (
                  <div className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/50 px-4 py-10 text-center">
                    <p className="text-xs font-semibold text-slate-600">Chưa có phần nào trong danh sách</p>
                    <p className="mt-1 text-[11px] text-slate-400">
                      Bấm nút + ở cột bên trái để thêm các phần lời theo thứ tự bạn muốn hát.
                    </p>
                  </div>
                ) : (
                  <DndContext
                    sensors={sensors}
                    collisionDetection={closestCenter}
                    onDragStart={handleDragStart}
                    onDragEnd={handleDragEnd}
                    onDragCancel={() => setActiveDragUid(null)}
                  >
                    <SortableContext
                      items={queuedParts.map((item) => item.uid)}
                      strategy={verticalListSortingStrategy}
                    >
                      <div className="space-y-1.5">
                        {queuedParts.map((item, idx) => (
                          <SortableQueuedPartRow
                            key={item.uid}
                            item={item}
                            index={idx}
                            onDuplicate={() =>
                              setQueuedParts((prev) => {
                                const next = [...prev];
                                next.splice(idx + 1, 0, {
                                  uid: nextPartUid(item.part.id),
                                  part: item.part,
                                });
                                return next;
                              })
                            }
                            onRemove={() =>
                              setQueuedParts((prev) => prev.filter((q) => q.uid !== item.uid))
                            }
                          />
                        ))}
                      </div>
                    </SortableContext>
                    <DragOverlay dropAnimation={null}>
                      {activeDragItem ? (
                        <div className="flex items-center gap-2 rounded-xl border border-violet-400 bg-white px-2.5 py-2 shadow-xl ring-2 ring-violet-500/20">
                          <span className="flex size-7 shrink-0 items-center justify-center rounded-lg text-violet-600">
                            <GripVertical className="size-4" />
                          </span>
                          <div className="min-w-0 flex-1">
                            <span
                              className={cn(
                                "inline-flex shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold",
                                SONG_PART_KIND_META[activeDragItem.part.kind]?.badgeClass ??
                                  "bg-slate-100 text-slate-700",
                              )}
                            >
                              {activeDragItem.part.label}
                            </span>
                            <p className="mt-1 line-clamp-1 text-[11px] text-slate-500">
                              {activeDragItem.part.lyrics.trim()}
                            </p>
                          </div>
                        </div>
                      ) : null}
                    </DragOverlay>
                  </DndContext>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-3">
              <button
                type="button"
                onClick={() => setSelectedSong(null)}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                <ArrowLeft className="size-3.5" /> Chọn bài khác
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="h-9 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-600 transition hover:bg-slate-50"
                >
                  Hủy
                </button>
                <button
                  type="button"
                  disabled={queuedParts.length === 0}
                  onClick={handleConfirmInsert}
                  className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-violet-700 px-4 text-xs font-bold text-white shadow-xs transition hover:bg-violet-800 disabled:opacity-50"
                >
                  <Plus className="size-3.5" /> Chèn vào slide ({queuedParts.length} phần)
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
