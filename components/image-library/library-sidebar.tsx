"use client";

import {
  AlertTriangle,
  ChevronDown,
  ChevronRight,
  Clock,
  Folder,
  FolderOpen,
  FolderPlus,
  Globe,
  Images,
  Loader2,
  Pencil,
  Star,
  Trash2,
  User,
  X,
} from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";

import type {
  LibraryViewId,
  SelectedFolderScope,
  UserLibraryFolderItem,
} from "@/components/image-library/library-types";
import { cn } from "@/lib/utils";

type FolderTreeNode = UserLibraryFolderItem & {
  children: FolderTreeNode[];
};

function buildFolderTree(folders: UserLibraryFolderItem[]): FolderTreeNode[] {
  const map = new Map<string, FolderTreeNode>();
  for (const f of folders) {
    map.set(f.id, { ...f, children: [] });
  }
  const roots: FolderTreeNode[] = [];
  for (const node of map.values()) {
    if (node.parentId && map.has(node.parentId)) {
      map.get(node.parentId)!.children.push(node);
    } else {
      roots.push(node);
    }
  }
  const sortNodes = (list: FolderTreeNode[]) => {
    list.sort((a, b) => a.name.localeCompare(b.name, "vi"));
    for (const item of list) sortNodes(item.children);
  };
  sortNodes(roots);
  return roots;
}

export function LibrarySidebar({
  activeView,
  onSelectView,
  selectedFolder,
  onSelectFolder,
  folders,
  foldersReady,
  viewCounts,
  folderImageCounts,
  rootUncategorizedCount,
  onCreateFolder,
  onRenameFolder,
  onDeleteFolder,
  mobileOpen,
  onCloseMobile,
}: {
  activeView: LibraryViewId;
  onSelectView: (view: LibraryViewId) => void;
  selectedFolder: SelectedFolderScope;
  onSelectFolder: (folder: SelectedFolderScope) => void;
  folders: UserLibraryFolderItem[];
  foldersReady: boolean;
  viewCounts: Record<LibraryViewId, number>;
  folderImageCounts: Map<string, number>;
  rootUncategorizedCount: number;
  onCreateFolder: (name: string, parentId: string | null) => Promise<void>;
  onRenameFolder: (folderId: string, nextName: string) => Promise<void>;
  onDeleteFolder: (folderId: string) => Promise<void>;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}) {
  const [expandedIds, setExpandedIds] = useState<Set<string>>(() => new Set());
  const [createDialogParent, setCreateDialogParent] = useState<{ open: boolean; parentId: string | null }>({
    open: false,
    parentId: null,
  });
  const [newFolderName, setNewFolderName] = useState("");
  const [folderSubmitting, setFolderSubmitting] = useState(false);
  const [folderError, setFolderError] = useState<string | null>(null);

  const [renamingFolder, setRenamingFolder] = useState<UserLibraryFolderItem | null>(null);
  const [renameValue, setRenameValue] = useState("");

  const [deletingFolder, setDeletingFolder] = useState<UserLibraryFolderItem | null>(null);

  const tree = useMemo(() => buildFolderTree(folders), [folders]);
  const ownedFolders = useMemo(() => folders.filter((f) => f.isOwner), [folders]);

  const views: Array<{ id: LibraryViewId; label: string; icon: typeof Images }> = [
    { id: "all", label: "Tất cả tài nguyên", icon: Images },
    { id: "mine", label: "Ảnh của tôi", icon: User },
    { id: "public", label: "Ảnh công khai", icon: Globe },
    { id: "recent", label: "Tải lên gần đây", icon: Clock },
    { id: "favorites", label: "Yêu thích", icon: Star },
  ];

  function toggleExpand(folderId: string) {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(folderId)) next.delete(folderId);
      else next.add(folderId);
      return next;
    });
  }

  async function handleCreateSubmit(e: FormEvent) {
    e.preventDefault();
    if (folderSubmitting || !newFolderName.trim()) return;
    setFolderSubmitting(true);
    setFolderError(null);
    try {
      await onCreateFolder(newFolderName.trim(), createDialogParent.parentId);
      if (createDialogParent.parentId) {
        setExpandedIds((prev) => new Set(prev).add(createDialogParent.parentId!));
      }
      setNewFolderName("");
      setCreateDialogParent({ open: false, parentId: null });
    } catch (err) {
      setFolderError(err instanceof Error ? err.message : "Không thể tạo thư mục.");
    } finally {
      setFolderSubmitting(false);
    }
  }

  async function handleRenameSubmit(e: FormEvent) {
    e.preventDefault();
    if (!renamingFolder || folderSubmitting || !renameValue.trim()) return;
    setFolderSubmitting(true);
    setFolderError(null);
    try {
      await onRenameFolder(renamingFolder.id, renameValue.trim());
      setRenamingFolder(null);
      setRenameValue("");
    } catch (err) {
      setFolderError(err instanceof Error ? err.message : "Không thể đổi tên thư mục.");
    } finally {
      setFolderSubmitting(false);
    }
  }

  async function handleDeleteConfirm() {
    if (!deletingFolder || folderSubmitting) return;
    setFolderSubmitting(true);
    setFolderError(null);
    try {
      await onDeleteFolder(deletingFolder.id);
      setDeletingFolder(null);
    } catch (err) {
      setFolderError(err instanceof Error ? err.message : "Không thể xóa thư mục.");
    } finally {
      setFolderSubmitting(false);
    }
  }

  function renderFolderNode(node: FolderTreeNode, depth = 0) {
    const hasChildren = node.children.length > 0;
    const isExpanded = expandedIds.has(node.id);
    const isSelected = selectedFolder === node.id;
    const count = folderImageCounts.get(node.id) ?? 0;

    return (
      <div key={node.id}>
        <div
          style={{ paddingLeft: `${8 + depth * 14}px` }}
          className={cn(
            "group flex h-8.5 items-center justify-between gap-1 rounded-lg pr-1.5 text-xs font-semibold transition",
            isSelected
              ? "bg-violet-50 text-violet-800 ring-1 ring-violet-200"
              : "text-slate-600 hover:bg-slate-100/80 hover:text-slate-900",
          )}
        >
          <div className="flex min-w-0 flex-1 items-center gap-1">
            {hasChildren ? (
              <button
                type="button"
                onClick={() => toggleExpand(node.id)}
                aria-label={isExpanded ? "Thu gọn thư mục" : "Mở rộng thư mục"}
                className="inline-flex size-5 shrink-0 items-center justify-center rounded text-slate-400 hover:bg-slate-200/70 hover:text-slate-700"
              >
                {isExpanded ? <ChevronDown className="size-3.5" /> : <ChevronRight className="size-3.5" />}
              </button>
            ) : (
              <span className="size-5 shrink-0" />
            )}

            <button
              type="button"
              onClick={() => {
                onSelectFolder(node.id);
                onCloseMobile();
              }}
              className="flex min-w-0 flex-1 items-center gap-1.5 py-1 text-left"
            >
              {isSelected ? (
                <FolderOpen className="size-3.5 shrink-0 text-violet-600" />
              ) : (
                <Folder className="size-3.5 shrink-0 text-amber-500" />
              )}
              <span className="truncate" title={node.name}>
                {node.name}
              </span>
            </button>
          </div>

          <div className="flex shrink-0 items-center gap-0.5">
            {node.canManage && (
              <div className="hidden items-center gap-0.5 group-hover:flex">
                <button
                  type="button"
                  title="Tạo thư mục con"
                  onClick={(e) => {
                    e.stopPropagation();
                    setFolderError(null);
                    setNewFolderName("");
                    setCreateDialogParent({ open: true, parentId: node.id });
                  }}
                  className="inline-flex size-6 items-center justify-center rounded text-slate-400 hover:bg-white hover:text-violet-700"
                >
                  <FolderPlus className="size-3" />
                </button>
                <button
                  type="button"
                  title="Đổi tên thư mục"
                  onClick={(e) => {
                    e.stopPropagation();
                    setFolderError(null);
                    setRenamingFolder(node);
                    setRenameValue(node.name);
                  }}
                  className="inline-flex size-6 items-center justify-center rounded text-slate-400 hover:bg-white hover:text-violet-700"
                >
                  <Pencil className="size-3" />
                </button>
                <button
                  type="button"
                  title="Xóa thư mục"
                  onClick={(e) => {
                    e.stopPropagation();
                    setFolderError(null);
                    setDeletingFolder(node);
                  }}
                  className="inline-flex size-6 items-center justify-center rounded text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                >
                  <Trash2 className="size-3" />
                </button>
              </div>
            )}
            <span className="min-w-5 text-right text-[11px] font-bold tabular-nums text-slate-400 group-hover:hidden">
              {count > 0 ? count : ""}
            </span>
          </div>
        </div>

        {hasChildren && isExpanded && (
          <div className="mt-0.5 space-y-0.5">{node.children.map((child) => renderFolderNode(child, depth + 1))}</div>
        )}
      </div>
    );
  }

  const sidebarBody = (
    <div className="flex h-full flex-col bg-white">
      <div className="flex items-center justify-between border-b border-slate-200/80 px-4 py-3.5 lg:hidden">
        <span className="text-sm font-extrabold text-slate-900">Danh mục &amp; Thư mục</span>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Đóng danh mục"
          className="inline-flex size-8 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
        >
          <X className="size-4" />
        </button>
      </div>

      <div className="flex-1 space-y-5 overflow-y-auto p-3.5">
        {/* Views */}
        <div>
          <p className="mb-1.5 px-2.5 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
            Bộ sưu tập
          </p>
          <div className="space-y-0.5">
            {views.map((view) => {
              const Icon = view.icon;
              const active = activeView === view.id && selectedFolder === "all";
              return (
                <button
                  key={view.id}
                  type="button"
                  onClick={() => {
                    onSelectView(view.id);
                    onSelectFolder("all");
                    onCloseMobile();
                  }}
                  className={cn(
                    "flex h-9 w-full items-center justify-between gap-2 rounded-lg px-2.5 text-left text-xs font-semibold transition",
                    active
                      ? "bg-violet-50 text-violet-800 ring-1 ring-violet-200/80"
                      : "text-slate-600 hover:bg-slate-100/80 hover:text-slate-900",
                  )}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon
                      className={cn(
                        "size-4 shrink-0",
                        active ? "text-violet-700" : view.id === "favorites" ? "text-amber-500" : "text-slate-400",
                      )}
                    />
                    <span>{view.label}</span>
                  </span>
                  <span
                    className={cn(
                      "rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums",
                      active ? "bg-violet-100 text-violet-800" : "bg-slate-100 text-slate-500",
                    )}
                  >
                    {viewCounts[view.id]}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Folders */}
        <div className="border-t border-slate-200/70 pt-4">
          <div className="mb-1.5 flex items-center justify-between px-2.5">
            <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Thư mục của tôi</p>
            <button
              type="button"
              disabled={!foldersReady}
              title={foldersReady ? "Tạo thư mục mới" : "Chạy SQL migration để kích hoạt quản lý thư mục"}
              onClick={() => {
                setFolderError(null);
                setNewFolderName("");
                setCreateDialogParent({ open: true, parentId: null });
              }}
              className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-bold text-violet-700 transition hover:bg-violet-50 disabled:opacity-40"
            >
              <FolderPlus className="size-3.5" /> Mới
            </button>
          </div>

          <div className="space-y-0.5">
            <button
              type="button"
              onClick={() => {
                onSelectFolder("__root__");
                onCloseMobile();
              }}
              className={cn(
                "flex h-8.5 w-full items-center justify-between rounded-lg px-2.5 text-left text-xs font-semibold transition",
                selectedFolder === "__root__"
                  ? "bg-violet-50 text-violet-800 ring-1 ring-violet-200"
                  : "text-slate-600 hover:bg-slate-100/80 hover:text-slate-900",
              )}
            >
              <span className="flex items-center gap-2">
                <Folder className="size-3.5 text-slate-400" />
                <span>Chưa phân loại</span>
              </span>
              <span className="text-[11px] font-bold tabular-nums text-slate-400">{rootUncategorizedCount}</span>
            </button>

            {tree.length === 0 ? (
              <p className="px-2.5 py-3 text-[11px] leading-relaxed text-slate-400">
                {foldersReady
                  ? "Chưa có thư mục nào. Bấm “+ Mới” để phân loại ảnh theo mùa phụng vụ hoặc chủ đề."
                  : "Chưa kích hoạt bảng thư mục trên cơ sở dữ liệu."}
              </p>
            ) : (
              tree.map((node) => renderFolderNode(node, 0))
            )}
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden w-60 shrink-0 overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-2xs lg:block">
        {sidebarBody}
      </aside>

      {mobileOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Danh mục kho ảnh"
          className="fixed inset-0 z-50 flex bg-slate-950/45 backdrop-blur-2xs lg:hidden"
          onClick={(e) => {
            if (e.target === e.currentTarget) onCloseMobile();
          }}
        >
          <div className="h-full w-68 max-w-[84vw] shadow-2xl">{sidebarBody}</div>
        </div>
      )}

      {/* Create Folder Modal */}
      {createDialogParent.open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-folder-title"
          className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-2xs"
          onClick={(e) => {
            if (e.target === e.currentTarget && !folderSubmitting) {
              setCreateDialogParent({ open: false, parentId: null });
            }
          }}
        >
          <form
            onSubmit={(e) => void handleCreateSubmit(e)}
            className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <div className="flex items-center gap-2.5">
                <span className="flex size-8 items-center justify-center rounded-lg bg-violet-100 text-violet-700">
                  <FolderPlus className="size-4" />
                </span>
                <h3 id="create-folder-title" className="text-sm font-bold text-slate-900">
                  Tạo thư mục mới
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setCreateDialogParent({ open: false, parentId: null })}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="size-4" />
              </button>
            </div>

            <div className="space-y-3.5 p-5 text-xs">
              <div>
                <label className="mb-1 block font-semibold text-slate-700">Tên thư mục *</label>
                <input
                  autoFocus
                  required
                  maxLength={80}
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  placeholder="VD: Mùa Giáng Sinh, Ảnh Bìa Lễ..."
                  className="h-9.5 w-full rounded-xl border border-slate-200 bg-white px-3 text-slate-900 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
                />
              </div>

              <div>
                <label className="mb-1 block font-semibold text-slate-700">Đặt trong thư mục</label>
                <select
                  value={createDialogParent.parentId ?? ""}
                  onChange={(e) =>
                    setCreateDialogParent({
                      open: true,
                      parentId: e.target.value || null,
                    })
                  }
                  className="h-9.5 w-full rounded-xl border border-slate-200 bg-white px-3 text-slate-800 outline-none focus:border-violet-400"
                >
                  <option value="">Thư mục gốc (Cấp cao nhất)</option>
                  {ownedFolders.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>
              </div>

              {folderError && (
                <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 font-semibold text-rose-700">
                  {folderError}
                </p>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-3">
              <button
                type="button"
                disabled={folderSubmitting}
                onClick={() => setCreateDialogParent({ open: false, parentId: null })}
                className="h-9 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={folderSubmitting || !newFolderName.trim()}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-violet-700 px-4 text-xs font-bold text-white hover:bg-violet-800 disabled:opacity-50"
              >
                {folderSubmitting && <Loader2 className="size-3.5 animate-spin" />}
                Tạo thư mục
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Rename Folder Modal */}
      {renamingFolder && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="rename-folder-title"
          className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-2xs"
          onClick={(e) => {
            if (e.target === e.currentTarget && !folderSubmitting) setRenamingFolder(null);
          }}
        >
          <form
            onSubmit={(e) => void handleRenameSubmit(e)}
            className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <h3 id="rename-folder-title" className="text-sm font-bold text-slate-900">
                Đổi tên thư mục
              </h3>
              <button
                type="button"
                onClick={() => setRenamingFolder(null)}
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="space-y-3 p-5 text-xs">
              <input
                autoFocus
                required
                maxLength={80}
                value={renameValue}
                onChange={(e) => setRenameValue(e.target.value)}
                className="h-9.5 w-full rounded-xl border border-slate-200 bg-white px-3 text-slate-900 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
              />
              {folderError && (
                <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 font-semibold text-rose-700">
                  {folderError}
                </p>
              )}
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-3">
              <button
                type="button"
                disabled={folderSubmitting}
                onClick={() => setRenamingFolder(null)}
                className="h-9 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={folderSubmitting || !renameValue.trim()}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-violet-700 px-4 text-xs font-bold text-white hover:bg-violet-800 disabled:opacity-50"
              >
                {folderSubmitting && <Loader2 className="size-3.5 animate-spin" />}
                Lưu tên mới
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Folder Modal */}
      {deletingFolder && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-2xs"
          onClick={(e) => {
            if (e.target === e.currentTarget && !folderSubmitting) setDeletingFolder(null);
          }}
        >
          <div className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="p-5 text-xs">
              <div className="flex items-start gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
                  <AlertTriangle className="size-5" />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Xóa thư mục &ldquo;{deletingFolder.name}&rdquo;?</h3>
                  <p className="mt-1 leading-relaxed text-slate-600">
                    Thư mục và các thư mục con của nó sẽ bị gỡ bỏ. <strong>Không có tệp ảnh nào bị xóa</strong> — mọi hình ảnh bên trong sẽ tự động chuyển về mục <em>Chưa phân loại</em> và các slide đang dùng ảnh vẫn hoạt động bình thường.
                  </p>
                </div>
              </div>
              {folderError && (
                <p className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 font-semibold text-rose-700">
                  {folderError}
                </p>
              )}
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-3">
              <button
                type="button"
                disabled={folderSubmitting}
                onClick={() => setDeletingFolder(null)}
                className="h-9 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={folderSubmitting}
                onClick={() => void handleDeleteConfirm()}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-rose-600 px-4 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-50"
              >
                {folderSubmitting && <Loader2 className="size-3.5 animate-spin" />}
                Xóa thư mục
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
