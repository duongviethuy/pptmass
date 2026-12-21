"use client";

import { AlertTriangle, FolderPlus, Globe, Loader2, Lock, X } from "lucide-react";
import type { FormEvent } from "react";

import type { UserLibraryFolderItem, UserLibraryImageItem } from "@/components/image-library/library-types";
import { CustomSelect } from "@/components/ui/custom-select";
import type { ImageVisibility } from "@/lib/library-images";
import { cn } from "@/lib/utils";

export type MoveDialogState =
  | { kind: "images"; ids: string[]; label: string }
  | { kind: "folder"; folder: UserLibraryFolderItem };

export type CreateFolderModalState = {
  open: boolean;
  parentId: string | null;
  name: string;
  visibility: ImageVisibility;
};

type LibraryDialogsProps = {
  canUploadPublic: boolean;
  ownedFolders: UserLibraryFolderItem[];
  foldersById: Map<string, UserLibraryFolderItem>;
  folderTotalImageCounts: Map<string, number>;
  validMoveTargetFolders: UserLibraryFolderItem[];
  busyMap: Record<string, boolean>;
  isRunningBulk: boolean;
  selectedCount: number;
  moveDialog: MoveDialogState | null;
  moveTargetFolderId: string;
  onMoveTargetFolderIdChange: (value: string) => void;
  onCloseMoveDialog: () => void;
  onConfirmMoveDialog: () => void;
  createFolderModal: CreateFolderModalState;
  onCreateFolderModalChange: (updater: (prev: CreateFolderModalState) => CreateFolderModalState) => void;
  onSubmitCreateFolder: (e: FormEvent) => void;
  renamingFolder: { folder: UserLibraryFolderItem; value: string } | null;
  onRenamingFolderChange: (next: { folder: UserLibraryFolderItem; value: string } | null) => void;
  onSubmitRenameFolder: (e: FormEvent) => void;
  togglingVisibilityFolder: UserLibraryFolderItem | null;
  onCloseToggleVisibilityFolder: () => void;
  onConfirmToggleVisibilityFolder: () => void;
  deletingFolder: UserLibraryFolderItem | null;
  onCloseDeleteFolder: () => void;
  onConfirmDeleteFolder: () => void;
  folderModalSubmitting: boolean;
  folderModalError: string | null;
  bulkDeleteModalOpen: boolean;
  onCloseBulkDeleteModal: () => void;
  onConfirmBulkDelete: () => void;
  deletingTarget: UserLibraryImageItem | null;
  onCloseDeleteSingle: () => void;
  onConfirmDeleteSingle: () => void;
};

/** Tập hợp các hộp thoại quản lý thư mục và hình ảnh (di chuyển, tạo/đổi tên/đổi quyền/xóa thư mục, xóa ảnh đơn & hàng loạt). */
export function LibraryDialogs({
  canUploadPublic,
  ownedFolders,
  foldersById,
  folderTotalImageCounts,
  validMoveTargetFolders,
  busyMap,
  isRunningBulk,
  selectedCount,
  moveDialog,
  moveTargetFolderId,
  onMoveTargetFolderIdChange,
  onCloseMoveDialog,
  onConfirmMoveDialog,
  createFolderModal,
  onCreateFolderModalChange,
  onSubmitCreateFolder,
  renamingFolder,
  onRenamingFolderChange,
  onSubmitRenameFolder,
  togglingVisibilityFolder,
  onCloseToggleVisibilityFolder,
  onConfirmToggleVisibilityFolder,
  deletingFolder,
  onCloseDeleteFolder,
  onConfirmDeleteFolder,
  folderModalSubmitting,
  folderModalError,
  bulkDeleteModalOpen,
  onCloseBulkDeleteModal,
  onConfirmBulkDelete,
  deletingTarget,
  onCloseDeleteSingle,
  onConfirmDeleteSingle,
}: LibraryDialogsProps) {
  const createModalParentFolder = createFolderModal.parentId
    ? foldersById.get(createFolderModal.parentId) ?? null
    : null;

  return (
    <>
      {/* Unified Move Dialog (Single Image / Bulk Images / Folder) */}
      {moveDialog && (
        <div
          role="dialog"
          aria-modal="true"
          className="animate-modal-backdrop fixed inset-0 z-[105] flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-2xs"
          onClick={(e) => {
            if (e.target === e.currentTarget && !isRunningBulk) onCloseMoveDialog();
          }}
        >
          <div className="animate-modal-panel w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="flex items-center justify-between rounded-t-2xl border-b border-slate-100 px-5 py-4">
              <h3 className="truncate text-sm font-bold text-slate-900">
                {moveDialog.kind === "folder"
                  ? `Di chuyển thư mục "${moveDialog.folder.name}"`
                  : `Di chuyển ${moveDialog.label}`}
              </h3>
              <button
                type="button"
                disabled={isRunningBulk}
                onClick={onCloseMoveDialog}
                aria-label="Đóng"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100"
              >
                <X className="size-4" />
              </button>
            </div>
            <div className="p-5 text-xs">
              <label htmlFor="move-target-select" className="mb-1.5 block font-semibold text-slate-700">
                Chọn thư mục đích
              </label>
              <CustomSelect
                id="move-target-select"
                value={moveTargetFolderId}
                onChange={onMoveTargetFolderIdChange}
                options={[
                  { value: "", label: "Thư mục gốc (Cấp cao nhất)" },
                  ...validMoveTargetFolders.map((f) => ({
                    value: f.id,
                    label: f.name,
                    badge: canUploadPublic ? (
                      <span
                        title={f.visibility === "public" ? "Công khai" : "Riêng tư"}
                        className={f.visibility === "public" ? "text-violet-600" : "text-slate-400"}
                      >
                        {f.visibility === "public" ? <Globe className="size-3.5" /> : <Lock className="size-3.5" />}
                      </span>
                    ) : undefined,
                  })),
                ]}
              />
              <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
                Khi di chuyển vào thư mục, quyền Công khai/Riêng tư sẽ tự động đồng bộ theo thư mục đích. Các bài trình chiếu đang dùng ảnh này không bị ảnh hưởng.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2 rounded-b-2xl border-t border-slate-100 bg-slate-50/70 px-5 py-3">
              <button
                type="button"
                disabled={isRunningBulk}
                onClick={onCloseMoveDialog}
                className="h-9 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={isRunningBulk}
                onClick={onConfirmMoveDialog}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-violet-700 px-4 text-xs font-bold text-white hover:bg-violet-800 disabled:opacity-60"
              >
                {isRunningBulk && <Loader2 className="size-3.5 animate-spin" />}
                Xác nhận di chuyển
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create Folder Modal */}
      {createFolderModal.open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-folder-title"
          className="animate-modal-backdrop fixed inset-0 z-[105] flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-2xs"
          onClick={(e) => {
            if (e.target === e.currentTarget && !folderModalSubmitting) {
              onCreateFolderModalChange((prev) => ({ ...prev, open: false }));
            }
          }}
        >
          <form
            onSubmit={onSubmitCreateFolder}
            className="animate-modal-panel w-full max-w-md rounded-2xl border border-slate-200 bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between rounded-t-2xl border-b border-slate-100 px-5 py-4">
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
                disabled={folderModalSubmitting}
                onClick={() => onCreateFolderModalChange((prev) => ({ ...prev, open: false }))}
                aria-label="Đóng"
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
                  value={createFolderModal.name}
                  onChange={(e) => onCreateFolderModalChange((prev) => ({ ...prev, name: e.target.value }))}
                  placeholder="VD: Mùa Giáng Sinh, Ảnh Bìa Lễ..."
                  className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-slate-900 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
                />
              </div>

              <div>
                <label htmlFor="create-folder-parent" className="mb-1 block font-semibold text-slate-700">
                  Đặt trong
                </label>
                <CustomSelect
                  id="create-folder-parent"
                  value={createFolderModal.parentId ?? ""}
                  onChange={(val) => {
                    const nextParentId = val || null;
                    const nextParent = nextParentId ? foldersById.get(nextParentId) ?? null : null;
                    onCreateFolderModalChange((prev) => ({
                      ...prev,
                      parentId: nextParentId,
                      visibility: nextParent ? nextParent.visibility : prev.visibility,
                    }));
                  }}
                  options={[
                    { value: "", label: "Thư mục gốc (Cấp cao nhất)" },
                    ...ownedFolders.map((f) => ({
                      value: f.id,
                      label: f.name,
                      badge: canUploadPublic ? (
                        <span
                          title={f.visibility === "public" ? "Công khai" : "Riêng tư"}
                          className={f.visibility === "public" ? "text-violet-600" : "text-slate-400"}
                        >
                          {f.visibility === "public" ? <Globe className="size-3.5" /> : <Lock className="size-3.5" />}
                        </span>
                      ) : undefined,
                    })),
                  ]}
                />
              </div>

              {canUploadPublic && (
                <div>
                  <label className="mb-1.5 block font-semibold text-slate-700">Chế độ chia sẻ</label>
                  {createModalParentFolder ? (
                    <div
                      className={cn(
                        "flex items-center gap-2 rounded-xl border px-3 py-2.5 font-medium",
                        createModalParentFolder.visibility === "public"
                          ? "border-violet-200 bg-violet-50 text-violet-800"
                          : "border-slate-200 bg-slate-50 text-slate-700",
                      )}
                    >
                      {createModalParentFolder.visibility === "public" ? (
                        <Globe className="size-4 shrink-0" />
                      ) : (
                        <Lock className="size-4 shrink-0" />
                      )}
                      <span>
                        Tự động kế thừa chế độ{" "}
                        <strong>{createModalParentFolder.visibility === "public" ? "Công khai" : "Riêng tư"}</strong>{" "}
                        của thư mục cha.
                      </span>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => onCreateFolderModalChange((prev) => ({ ...prev, visibility: "private" }))}
                        className={cn(
                          "flex flex-col items-start gap-1 rounded-xl border p-3 text-left transition",
                          createFolderModal.visibility === "private"
                            ? "border-slate-900 bg-slate-50 ring-1 ring-slate-900/15"
                            : "border-slate-200 bg-white hover:bg-slate-50",
                        )}
                      >
                        <span className="inline-flex items-center gap-1.5 font-bold text-slate-900">
                          <Lock className="size-3.5" /> Riêng tư
                        </span>
                        <span className="text-[11px] text-slate-500">Chỉ mình bạn xem được.</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onCreateFolderModalChange((prev) => ({ ...prev, visibility: "public" }))}
                        className={cn(
                          "flex flex-col items-start gap-1 rounded-xl border p-3 text-left transition",
                          createFolderModal.visibility === "public"
                            ? "border-violet-600 bg-violet-50/70 ring-1 ring-violet-500/20"
                            : "border-slate-200 bg-white hover:bg-slate-50",
                        )}
                      >
                        <span className="inline-flex items-center gap-1.5 font-bold text-violet-800">
                          <Globe className="size-3.5" /> Công khai
                        </span>
                        <span className="text-[11px] text-slate-500">Mọi ảnh bên trong đều công khai.</span>
                      </button>
                    </div>
                  )}
                </div>
              )}

              {folderModalError && (
                <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 font-semibold text-rose-700">
                  {folderModalError}
                </p>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 rounded-b-2xl border-t border-slate-100 bg-slate-50/70 px-5 py-3">
              <button
                type="button"
                disabled={folderModalSubmitting}
                onClick={() => onCreateFolderModalChange((prev) => ({ ...prev, open: false }))}
                className="h-9 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={folderModalSubmitting || !createFolderModal.name.trim()}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-violet-700 px-4 text-xs font-bold text-white hover:bg-violet-800 disabled:opacity-50"
              >
                {folderModalSubmitting && <Loader2 className="size-3.5 animate-spin" />}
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
          className="animate-modal-backdrop fixed inset-0 z-[105] flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-2xs"
          onClick={(e) => {
            if (e.target === e.currentTarget && !folderModalSubmitting) onRenamingFolderChange(null);
          }}
        >
          <form
            onSubmit={onSubmitRenameFolder}
            className="animate-modal-panel w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
              <h3 id="rename-folder-title" className="text-sm font-bold text-slate-900">
                Đổi tên thư mục
              </h3>
              <button
                type="button"
                disabled={folderModalSubmitting}
                onClick={() => onRenamingFolderChange(null)}
                aria-label="Đóng"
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
                value={renamingFolder.value}
                onChange={(e) => onRenamingFolderChange({ ...renamingFolder, value: e.target.value })}
                className="h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-slate-900 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-100"
              />
              {folderModalError && (
                <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 font-semibold text-rose-700">
                  {folderModalError}
                </p>
              )}
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-3">
              <button
                type="button"
                disabled={folderModalSubmitting}
                onClick={() => onRenamingFolderChange(null)}
                className="h-9 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={folderModalSubmitting || !renamingFolder.value.trim()}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-violet-700 px-4 text-xs font-bold text-white hover:bg-violet-800 disabled:opacity-50"
              >
                {folderModalSubmitting && <Loader2 className="size-3.5 animate-spin" />}
                Lưu tên mới
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Confirm Toggle Folder Visibility Modal (Admin / Moderator only) */}
      {togglingVisibilityFolder && (
        <div
          role="dialog"
          aria-modal="true"
          className="animate-modal-backdrop fixed inset-0 z-[105] flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-2xs"
          onClick={(e) => {
            if (e.target === e.currentTarget && !folderModalSubmitting) onCloseToggleVisibilityFolder();
          }}
        >
          <div className="animate-modal-panel w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="p-5 text-xs">
              <div className="flex items-start gap-3">
                <span
                  className={cn(
                    "flex size-10 shrink-0 items-center justify-center rounded-xl",
                    togglingVisibilityFolder.visibility === "public"
                      ? "bg-slate-100 text-slate-700"
                      : "bg-violet-100 text-violet-700",
                  )}
                >
                  {togglingVisibilityFolder.visibility === "public" ? (
                    <Lock className="size-5" />
                  ) : (
                    <Globe className="size-5" />
                  )}
                </span>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    {togglingVisibilityFolder.visibility === "public"
                      ? `Chuyển "${togglingVisibilityFolder.name}" sang Riêng tư?`
                      : `Chia sẻ Công khai "${togglingVisibilityFolder.name}"?`}
                  </h3>
                  <p className="mt-1.5 leading-relaxed text-slate-600">
                    {togglingVisibilityFolder.visibility === "public" ? (
                      <>
                        Toàn bộ{" "}
                        <strong className="text-slate-900">
                          {folderTotalImageCounts.get(togglingVisibilityFolder.id) ?? 0} hình ảnh
                        </strong>{" "}
                        và thư mục con bên trong sẽ chuyển sang <strong>Riêng tư</strong> — chỉ mình bạn nhìn thấy.
                      </>
                    ) : (
                      <>
                        Toàn bộ{" "}
                        <strong className="text-slate-900">
                          {folderTotalImageCounts.get(togglingVisibilityFolder.id) ?? 0} hình ảnh
                        </strong>{" "}
                        và thư mục con bên trong sẽ chuyển sang <strong>Công khai</strong> để mọi người dùng có thể xem và sử dụng.
                      </>
                    )}
                  </p>
                </div>
              </div>
              {folderModalError && (
                <p className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 font-semibold text-rose-700">
                  {folderModalError}
                </p>
              )}
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-3">
              <button
                type="button"
                disabled={folderModalSubmitting}
                onClick={onCloseToggleVisibilityFolder}
                className="h-9 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={folderModalSubmitting}
                onClick={onConfirmToggleVisibilityFolder}
                className={cn(
                  "inline-flex h-9 items-center gap-1.5 rounded-xl px-4 text-xs font-bold text-white disabled:opacity-50",
                  togglingVisibilityFolder.visibility === "public"
                    ? "bg-slate-900 hover:bg-slate-800"
                    : "bg-violet-700 hover:bg-violet-800",
                )}
              >
                {folderModalSubmitting && <Loader2 className="size-3.5 animate-spin" />}
                {togglingVisibilityFolder.visibility === "public" ? "Chuyển sang Riêng tư" : "Xác nhận Công khai"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Folder Modal */}
      {deletingFolder && (
        <div
          role="dialog"
          aria-modal="true"
          className="animate-modal-backdrop fixed inset-0 z-[105] flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-2xs"
          onClick={(e) => {
            if (e.target === e.currentTarget && !folderModalSubmitting) onCloseDeleteFolder();
          }}
        >
          <div className="animate-modal-panel w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="p-5 text-xs">
              <div className="flex items-start gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
                  <AlertTriangle className="size-5" />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Xóa thư mục &ldquo;{deletingFolder.name}&rdquo;?</h3>
                  <p className="mt-1 leading-relaxed text-slate-600">
                    Thư mục và các thư mục con của nó sẽ bị gỡ bỏ. <strong>Không có ảnh nào bị xóa</strong> — các hình ảnh bên trong sẽ được chuyển ra thư mục gốc.
                  </p>
                </div>
              </div>
              {folderModalError && (
                <p className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 font-semibold text-rose-700">
                  {folderModalError}
                </p>
              )}
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-3">
              <button
                type="button"
                disabled={folderModalSubmitting}
                onClick={onCloseDeleteFolder}
                className="h-9 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={folderModalSubmitting}
                onClick={onConfirmDeleteFolder}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-rose-600 px-4 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-50"
              >
                {folderModalSubmitting && <Loader2 className="size-3.5 animate-spin" />}
                Xóa thư mục
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bulk Delete Confirmation Dialog */}
      {bulkDeleteModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="animate-modal-backdrop fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-2xs"
          onClick={(e) => {
            if (e.target === e.currentTarget && !isRunningBulk) onCloseBulkDeleteModal();
          }}
        >
          <div className="animate-modal-panel w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="p-5 text-xs">
              <div className="flex items-start gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
                  <AlertTriangle className="size-5" />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">Xóa vĩnh viễn {selectedCount} ảnh đã chọn?</h3>
                  <p className="mt-1 leading-relaxed text-slate-600">
                    Các tệp ảnh sẽ bị xóa vĩnh viễn khỏi kho lưu trữ. Nếu bài trình chiếu cũ đang dùng ảnh này, ảnh trên slide đó sẽ không còn hiển thị.
                  </p>
                </div>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-3">
              <button
                type="button"
                disabled={isRunningBulk}
                onClick={onCloseBulkDeleteModal}
                className="h-9 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={isRunningBulk}
                onClick={onConfirmBulkDelete}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-rose-600 px-4 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {isRunningBulk && <Loader2 className="size-3.5 animate-spin" />}
                Xóa vĩnh viễn
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Single Item Delete Confirmation Dialog */}
      {deletingTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="animate-modal-backdrop fixed inset-0 z-[110] flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-2xs"
          onClick={(e) => {
            const key = deletingTarget.id ?? deletingTarget.objectPath;
            if (e.target === e.currentTarget && !busyMap[key]) onCloseDeleteSingle();
          }}
        >
          <div className="animate-modal-panel w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="p-5 text-xs">
              <div className="flex items-start gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
                  <AlertTriangle className="size-5" />
                </span>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Xóa hình ảnh &ldquo;{deletingTarget.displayName}&rdquo;?
                  </h3>
                  <p className="mt-1 leading-relaxed text-slate-600">
                    Tệp ảnh sẽ bị xóa vĩnh viễn khỏi kho lưu trữ. Hãy chắc chắn ảnh này không còn đang dùng trong bài trình chiếu quan trọng.
                  </p>
                </div>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-3">
              <button
                type="button"
                disabled={Boolean(busyMap[deletingTarget.id ?? deletingTarget.objectPath])}
                onClick={onCloseDeleteSingle}
                className="h-9 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={Boolean(busyMap[deletingTarget.id ?? deletingTarget.objectPath])}
                onClick={onConfirmDeleteSingle}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-rose-600 px-4 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-50"
              >
                {busyMap[deletingTarget.id ?? deletingTarget.objectPath] && (
                  <Loader2 className="size-3.5 animate-spin" />
                )}
                Xóa hình ảnh
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
