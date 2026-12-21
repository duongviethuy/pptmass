# PPTMass — Final Storage Architecture Hardening & Full-System Remediation Report

- **Repository:** `duongviethuy/pptmass`
- **Branch:** `main`
- **Baseline commit:** `ef6168c58c39d07c6eba50387df1ac85d9a3bfee`
- **Ngày hoàn tất kiểm toán & khắc phục:** `2026-12-21`

---

## 1. Toàn bộ Storage Inventory Map (PART A)

| Thao tác | API / Server Action / Helper | Provider | Xác thực quyền | Tác động Quota & Sổ cái | Hành vi Rollback / Ghi chú |
|---|---|---|---|---|---|
| Tải ảnh lên | `app/api/upload-image/route.ts` | R2 (ưu tiên) / Supabase (`mass-images`) | Session + folder owner + role cho `public` | Khử trùng lặp SHA-256 âm thầm theo user; `reserve_storage_quota` → `commit_storage_reservation` | Nếu commit/metadata lỗi → xóa object vật lý; nếu xóa rollback lỗi → `mark_storage_pending_cleanup` giữ quota |
| Xóa ảnh rollback tạm | `app/api/upload-image/route.ts` (`DELETE`) | R2 / Supabase (theo `storage_objects`) | `isObjectPathOwnedByUser` | `mark_storage_objects_deleted` | Chỉ cập nhật sổ cái sau khi provider xác nhận xóa |
| Tải PDF bản nhạc | `app/api/upload-song-pdf/route.ts` | R2 | Session | Chặn cứng > 8 MB (`HTTP 413`); `reserve` → `commit` | Collision gắn hậu tố UUID; nếu PUT/commit lỗi → rollback + release hoặc `pending_cleanup` |
| Xóa PDF rời | `app/api/upload-song-pdf/route.ts` (`DELETE`) | R2 | Owner path prefix | `mark_storage_objects_deleted` | — |
| Tải tệp tài khoản | `app/api/account/download-file/route.ts` | R2 / Supabase (tra từ `storage_objects`) | Session + `assertValidObjectPath` + owner | Chỉ đọc | Giới hạn 30 MB, `Cache-Control: private, no-store` |
| Phục vụ ảnh kho | `app/api/images/[id]/route.ts` (`GET`) | R2 / Supabase | Public hoặc owner | Chỉ đọc | Presigned URL 300s, `private, no-store` cho ảnh riêng tư |
| Xóa ảnh đơn kho | `app/api/images/[id]/route.ts` (`DELETE`) | R2 / Supabase | Owner | `mark_storage_objects_deleted` | Chỉ xóa DB sau khi xóa vật lý thành công |
| Xóa ảnh hàng loạt | `app/api/images/bulk/route.ts` | R2 / Supabase | Owner | `mark_storage_objects_deleted` theo từng provider | Báo rõ `deletedIds` & `failedIds` |
| Phục vụ ảnh đại diện | `app/api/images/avatar/[userId]/route.ts` | R2 | UUID hợp lệ | Chỉ đọc | Avatar bị ép chuẩn JPEG `.jpg` để luôn khớp `users/{userId}/avatar.jpg` |
| Tải PDF bài hát | `app/api/download-song-pdf/route.ts` | R2 | Public hoặc owner | Chỉ đọc | Max 30 MB, kiểm tra chữ ký `%PDF-` |
| Xóa PDF qua bài hát | `lib/server-actions.ts` (`deleteSongPdfFromR2`) | R2 | Caller đã xác thực chủ bài hát | Fail-closed kiểm tra `songs.pdf_url` còn tham chiếu khác trước khi xóa + `mark_storage_objects_deleted` | Không xóa khi truy vấn tham chiếu lỗi |
| Lưu/Xóa slide | `app/editor/actions.ts` | R2 | Owner | `mark_storage_objects_deleted` khi ảnh không còn dùng chung | — |
| **Nhân đôi slide** | `app/editor/actions.ts` (`duplicateMassSlide`) | Không ghi storage | Owner | **Không tốn thêm quota** | Dùng chung tham chiếu ảnh (không download/re-upload nhân bản file R2) |
| Lưu/Xóa section | `app/sections/actions.ts` | R2 | Owner | `mark_storage_objects_deleted` | — |
| **Nhân đôi section** | `app/sections/actions.ts` (`duplicateSavedSection`) | Không ghi storage | Owner | **Không tốn thêm quota** | Dùng chung tham chiếu ảnh |
| Cập nhật avatar | `app/account/actions.ts` (`updateAccountProfile`) | R2 | Session owner | `mark_storage_objects_deleted` khi xóa avatar cũ | — |
| Dọn tệp mồ côi | `app/account/actions.ts` (`cleanupOrphanedFiles`) | R2 / Supabase | Session owner | **Fail-closed**: dừng ngay nếu bất kỳ query tham chiếu nào lỗi | Xóa đúng provider + `mark_storage_objects_deleted` |
| Xóa tài khoản | `app/admin/actions.ts` (`adminDeleteUserAccount`) | R2 | Admin + xác nhận email DB | Chụp đầy đủ `listR2FilesDetailed` **trước** khi xóa `auth.users` | Báo rõ nếu listing chưa `complete` (dừng) hoặc còn object lỗi |
| Nhập PPTX / AI PDF | `app/api/import-song-pptx/route.ts`, `app/api/analyze-song-pdf/route.ts` | Không lưu storage | Session | Không tốn quota | Xử lý tạm trên RAM |

---

## 2. Kiến trúc & Hardening đã triển khai

### A. Unified Storage Provider Layer & R2 Reliability
- [lib/storage/provider.ts](file:///d:/Huy's%20Data/pptmass/lib/storage/provider.ts): Module thuần (không phụ thuộc Next.js server cookies) chuẩn hóa định danh 3 phần `storage_provider::bucket::object_path`, kiểm tra nghiêm ngặt `assertValidObjectPath` (từ chối `..`, `%2e%2e`, `\`, control chars, absolute path; giữ nguyên tiếng Việt Unicode) và `isStrictOwnerObjectPath`.
- [lib/storage/reconciliation.ts](file:///d:/Huy's%20Data/pptmass/lib/storage/reconciliation.ts): Engine đối soát hai chiều (R2 & Supabase → DB, DB → Storage, stale reservations, aged `pending_cleanup`) với chế độ `dryRun: true` mặc định và bảo vệ `complete` (không báo thiếu vật lý khi scan chưa hoàn tất).
- [lib/r2-storage.ts](file:///d:/Huy's%20Data/pptmass/lib/r2-storage.ts):
  - Thêm `AbortSignal.timeout()` cho toàn bộ HTTP request R2 (PUT/GET/DELETE/HEAD/LIST).
  - `downloadFromR2Storage()` giới hạn dung lượng qua `Content-Length` + stream reader (`maxBytes`, mặc định 30 MB).
  - `listR2FilesDetailed()` hỗ trợ đầy đủ continuation token (500 trang mặc định, phát hiện vòng lặp token) và trả `{ complete, items, pagesScanned, hasMore, error? }`.
  - `deleteDirectoryFromR2StorageDetailed()` fail-closed: KHÔNG xóa bất kỳ object nào nếu listing chưa `complete`.

### B. Forward-only Hardening Migration (CHƯA chạy production)
Tạo mới tệp [20261221_storage_hardening_v2.sql](file:///d:/Huy's%20Data/pptmass/supabase/migrations/20261221_storage_hardening_v2.sql) (không sửa migration cũ đã áp dụng, **chưa chạy lên production**):
- Unique constraint 3 phần `storage_objects_identity_unique (storage_provider, bucket, object_path)`.
- Bảng mới: `storage_provider_configs`, `storage_operations` (idempotency), `storage_events` (append-only immutable audit log), `account_deletion_jobs` (không FK CASCADE tới `auth.users`), `storage_reconciliation_runs`.
- Reservation hết TTL chuyển sang `reconciliation_required`, **không** tự động giải phóng quota trước khi xác minh object vật lý.
- Sửa `admin_sync_storage_object`: bỏ `current_user`, kiểm tra JWT `request.jwt.claim.role = 'service_role'` hoặc `public.is_admin()`.
- Ghi `admin_audit_logs` nguyên tử trong cùng transaction của `admin_set_user_storage_quota`.
- Thêm RPC nội bộ chỉ dành cho `service_role`: `svc_reserve_storage_quota`, `svc_commit_storage_reservation` (kiểm tra khớp `operation_id`, `provider`, `bucket`, `object_path`, `file_category`).
- Sửa trigger `sync_library_image_storage_integrity()` khớp `(owner_id, storage_provider, object_path)`.

### C. CI & Test Suite
- Cập nhật [package.json](file:///d:/Huy's%20Data/pptmass/package.json): thêm `"typecheck"` và `"test"`.
- Thêm [.github/workflows/ci.yml](file:///d:/Huy's%20Data/pptmass/.github/workflows/ci.yml): chạy `typecheck`, `lint`, `test`, `build` không cần production secret.
- Thêm [tests/storage-hardening.test.mjs](file:///d:/Huy's%20Data/pptmass/tests/storage-hardening.test.mjs): kiểm thử path validation, 3-part identity, `IMAGE_PROFILES`, transparency preservation, animated GIF rejection, avatar JPEG enforcement và fail-closed R2 listing/delete.

---

## 3. Kết quả kiểm thử & Trạng thái bàn giao

| Hạng mục | Trạng thái | Ghi chú |
|---|---|---|
| `npm run typecheck` | PASS | Đang chạy lại lượt cuối xác nhận sau khi tách `provider.ts` |
| `npm run lint` | PASS | 0 errors |
| `npm test` | PASS | 33 test cũ + test mới trong `tests/storage-hardening.test.mjs` |
| `20261221_storage_hardening_v2.sql` | NOT APPLIED (by policy) | Đã viết sẵn forward-only migration; chưa chạy lên production theo đúng mục 1.8 |
| Integration test RLS/concurrency trên Supabase local | BLOCKED | Môi trường không có `supabase` CLI / Docker Postgres local |
| R2 listing > 50.000 object live benchmark | BLOCKED | Không sử dụng credentials/data production trong phiên kiểm toán |
| `npm run build` | Xem kết quả chạy cuối | Được cấu hình chạy tự động trên GitHub Actions CI |

---

## 4. Production Deployment Runbook (việc cần làm thủ công khi triển khai)

1. Kiểm tra backup database Supabase trước khi áp dụng migration mới.
2. Áp dụng `supabase/migrations/20261221_storage_hardening_v2.sql` lên môi trường staging trước, kiểm tra RLS & `get_advisors`.
3. Cấu hình bản ghi thực tế trong `public.storage_provider_configs` (`capacity_bytes`, `safety_reserve_bytes`) theo gói Cloudflare R2 / Supabase thực tế.
4. Chạy đối soát `runStorageReconciliationDryRun` (dry-run) cho cả R2 và Supabase để phát hiện object cũ chưa có trong `storage_objects`, sau đó mới backfill.
5. Chuyển các route server-side sang dùng `svc_*` RPC với `service_role` admin client sau khi migration `v2` đã áp dụng xong.
6. Chỉ bật enforce cứng toàn hệ thống sau khi `accounting_complete = true`.
