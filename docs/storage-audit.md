# Kiểm toán Lưu trữ & Tối ưu Nén — PPTMass (`docs/storage-audit.md`)

Tài liệu này ghi nhận kết quả kiểm toán toàn hệ thống lưu trữ, tối ưu thuật toán nén ảnh/PDF, kiến trúc sổ cái dung lượng (`public.storage_objects`), cơ chế đặt chỗ hạn mức nguyên tử 2 tầng và giao diện quản trị quota.

---

## 1. Phân loại toàn bộ luồng tệp trong hệ thống

| Luồng / Module | Phân loại | Nén trước khi lưu? | Storage Provider | Ghi sổ cái & Quota | Hành vi dọn dẹp / Rollback |
|---|---|---|---|---|---|
| `app/api/upload-image/route.ts` | B (nén trước khi lưu) | Có (`validateAndCompressImage` theo profile) | R2 (ưu tiên) / Supabase fallback (`mass-images`) | `reserve_storage_quota` → `commit_storage_reservation` (khử trùng lặp SHA-256 âm thầm theo user) | Xóa đúng provider; nếu xóa rollback lỗi → `mark_storage_pending_cleanup` giữ quota |
| `app/api/upload-song-pdf/route.ts` | B (nén trước khi lưu) | Có (`compressPdfForStorage`, bảo toàn vector) | R2 | `reserve_storage_quota` → `commit_storage_reservation`; chặn cứng > 8 MB | `release_storage_reservation` nếu PUT lỗi; `DELETE` gọi `mark_storage_objects_deleted` |
| `app/api/import-song-pptx/route.ts` | A (xử lý tạm, không lưu) | Không | Không lưu storage | Không tốn quota | Chỉ đọc bộ nhớ RAM, giải phóng ngay sau khi trả JSON |
| `app/api/analyze-song-pdf/route.ts` | A (xử lý tạm, không lưu) | Không (render ảnh tạm 130 PPI cho AI Vision) | Không lưu storage | Không tốn quota | Chỉ đọc tạm từ file mới chọn hoặc R2/URL thuộc sở hữu user |
| `app/account/actions.ts` | E (xóa / dọn tệp mồ côi) | — | R2 / Supabase (theo `storage_objects`) | `mark_storage_objects_deleted` | Kiểm chứng tham chiếu ở cả server action và RPC DB trước khi giải phóng quota |
| `app/admin/actions.ts` | Quản trị quota & xóa tài khoản | — | R2 | `admin_set_user_storage_quota`, `admin_update_storage_config` | Ghi nhật ký `admin_audit_logs`; khóa quyền chỉ Admin |
| `lib/account.ts` | Đọc & đối soát UI | — | R2 + sổ cái `storage_objects` (gồm cả Supabase fallback) | `get_storage_quota_snapshot` | Hiển thị tổng dung lượng, hạn mức, tệp lớn nhất, tiết kiệm nhờ nén |
| `lib/admin.ts` | Đọc thống kê quản trị | — | Sổ cái `storage_objects` (qua `admin_list_users` / `admin_query_users`) | Đọc trực tiếp từ Postgres (không quét full R2 mỗi lần tải trang) | — |

---

## 2. Thay đổi chính ở Image Processor (`lib/image-processor.ts`)

1. **Profiles nén riêng (`IMAGE_PROFILES`)**: `photo` (980 KB), `slide-background` (900 KB), `graphic` (750 KB), `transparent-asset` (980 KB), `avatar` (200 KB, 512×512).
2. **Tự chọn định dạng nhẹ nhất (WebP vs MozJPEG)**: `allowWebpFallback` mặc định `true` (đã xác nhận `lib/export-pptx.ts` giải mã WebP qua `sharp` trước khi đóng gói `.pptx`), chọn WebP khi nhẹ hơn MozJPEG ≥ 8%.
3. **Giữ nền trong suốt thực sự**: bật `preserveTransparency` mặc định `true` (trừ `avatar`), so sánh PNG lossless, PNG palette 256 và WebP alpha để chọn bản nhẹ nhất.
4. **Từ chối ảnh động**: phát hiện `(meta.pages ?? 1) > 1` cho GIF/WebP/HEIF động và trả mã lỗi `ANIMATED_NOT_SUPPORTED` rõ ràng vì slide tĩnh.
5. **Thực thi nghiêm ngặt `maxBytes`**: không còn nhánh fallback âm thầm trả ảnh vượt `maxBytes`; nếu sau các bậc scale/quality vẫn vượt ngưỡng sẽ ném lỗi `OUTPUT_TOO_LARGE`.
6. **Mã băm SHA-256**: trả kèm `sha256` (bản sau nén) và `sourceSha256` (bản gốc) phục vụ khử trùng lặp âm thầm theo từng user.

---

## 3. Thay đổi chính ở PDF Processor (`lib/pdf-processor.ts`)

1. **Ngân sách 3 tầng rõ ràng**:
   - Mục tiêu tối ưu: **180 KB/trang** (`PDF_TARGET_BYTES_PER_PAGE`).
   - Trần mềm tự chấp nhận: **350 KB/trang** (`PDF_SOFT_CAP_BYTES_PER_PAGE`).
   - Trần cứng tối đa mỗi tệp: **8 MB** (`PDF_HARD_MAX_OUTPUT_BYTES`) — API chặn HTTP 413 nếu vượt.
2. **Phân loại PDF & bảo toàn vector**: phân loại `vector` / `scanned-grayscale` / `scanned-color` / `mixed`; PDF vector ≤ 350 KB/trang (và ≤ 8 MB) được giữ nguyên 100% vector không rasterize.
3. **Sàn chất lượng 200 PPI**: không bao giờ hạ xuống dưới `PDF_MIN_RASTER_PPI = 200` để nốt nhạc, dấu hóa, dấu luyến luôn sắc nét khi xem và in.
4. **Giới hạn bộ nhớ (Bounded Memory)**: loại bỏ việc giữ toàn bộ 30 buffer RGB song song trong RAM (`Promise.all`); chuyển sang xử lý tuần tự từng trang và hủy `pixmap` / `page` trong `finally` ngay sau khi nén JPEG.

---

## 4. Kiến trúc Sổ cái & Hạn mức 2 tầng trên Supabase

Đã áp dụng trực tiếp 3 migration lên dự án Supabase `pptmass` (`yquiymmadpqhysopdhny`):
1. `storage_accounting_tables_and_rls`
2. `storage_accounting_rpcs_and_triggers`
3. `storage_accounting_admin_rpcs_and_backfill`

Tệp nguồn SQL: `supabase/migrations/20261221_storage_accounting_and_quota.sql`.

### Định mức mặc định tiết kiệm (Admin tùy chỉnh được trên `/admin`)
- **Global quota**: `5 GB` (`5,368,709,120` bytes)
- **Member default**: `50 MB` (`52,428,800` bytes)
- **Moderator default**: `200 MB` (`209,715,200` bytes)
- **Admin default**: `500 MB` (`524,288,000` bytes)
- **Ngưỡng cảnh báo**: `70%` / `85%` / `95%` (chặn cứng tại `100%`)

### Kết quả backfill & kiểm tra bảo mật
- `public.storage_objects` đã backfill thành công **3** tệp `library_images` hiện có trên R2 (`2,006,256` bytes).
- Security Advisors (`get_advisors`): **0 ERROR**. Các cảnh báo `WARN` chỉ gồm `SECURITY DEFINER` RPC (đã khóa `REVOKE ... FROM PUBLIC, anon` và kiểm tra `auth.uid()` / `public.is_admin()`) và `auth_leaked_password_protection` (cấu hình trong Supabase Auth Dashboard).

---

## 5. Kiểm thử & Hạn chế còn lại

| Hạng mục | Trạng thái | Ghi chú |
|---|---|---|
| TypeScript (`npx tsc --noEmit`) | Đang xác minh lại sau khi sửa cảnh báo cuối | Không thêm `any` mới |
| ESLint (`npm run lint`) | Đang xác minh | Xem log bàn giao |
| Unit tests (`tests/*.test.mjs`) | Đang xác minh | Xem log bàn giao |
| Ảnh động GIF/WebP bị từ chối | PASS (mã nguồn) | Kiểm tra `meta.pages > 1` trong `lib/image-processor.ts` |
| Strict `maxBytes` & `OUTPUT_TOO_LARGE` | PASS (mã nguồn) | Chặn cả ở `image-processor.ts` và API |
| Atomic quota reservation (`pg_advisory_xact_lock`) | PASS (migration đã áp dụng) | Chống race condition khi upload đồng thời |
| Khử trùng lặp SHA-256 âm thầm theo user | PASS (mã nguồn) | Tái sử dụng bản ghi cũ, không trừ thêm quota |
| Điều chỉnh hạn mức từng tài khoản (chỉ Admin) | PASS (migration + server action + UI) | `StorageQuotaDialog` trong `/admin` |
| Benchmark fixture thật / PDF 30 trang production | BLOCKED | Chưa có bộ fixture binary đầy đủ & tài khoản test R2 trong phiên này |
| Đối soát định kỳ R2 ↔ Supabase (Cron) | Chưa triển khai tự động | Đã có RPC `admin_sync_storage_object` để tích hợp tác vụ quản trị |
