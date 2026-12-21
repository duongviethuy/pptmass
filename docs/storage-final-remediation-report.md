# PPTMass — Final Storage Security, Consistency & Recovery Remediation Report

- **Repository:** `duongviethuy/pptmass`
- **Branch:** `main`
- **Baseline commit đã rà soát:** `8d860afe8f8b77616843e1a68fb82ef357196538`
- **Baseline trước hardening:** `ef6168c58c39d07c6eba50387df1ac85d9a3bfee`
- **Ngày hoàn tất đợt khắc phục:** `2026-12-21`

---

## 1. Các lỗ hổng phát hiện tại `8d860afe` & trạng thái sau sửa

| # | Vấn đề | Trạng thái | Cách khắc phục |
|---|---|---|---|
| 1 | Ứng dụng vẫn gọi RPC quota cũ (`reserve_storage_quota`...) | **PASS** | Chuyển toàn bộ sang `svc_*` service-role helpers trong [lib/storage-quota.ts](file:///d:/Huy's%20Data/pptmass/lib/storage-quota.ts); fail-closed nếu thiếu `SUPABASE_SERVICE_ROLE_KEY`. |
| 2 | Migration v2 chưa thu hồi `EXECUTE` của `authenticated` trên RPC cũ | **PASS (SQL authored)** | Tạo forward-only [20261222_storage_final_remediation.sql](file:///d:/Huy's%20Data/pptmass/supabase/migrations/20261222_storage_final_remediation.sql) `REVOKE ALL` trên 5 mutation RPC cũ + thu hồi DML trực tiếp trên 7 bảng storage. Chưa chạy production. |
| 3 | Unique constraint `(storage_provider, bucket, object_path)` & conflict target cũ | **PASS (SQL + code)** | Preflight kiểm tra trùng lặp trước khi ràng buộc; `svc_mark_storage_objects_deleted` nhận mảng JSONB identity 3 phần. |
| 4 | Nhánh Supabase fallback trong `upload-image` bỏ qua kết quả commit & rollback không an toàn | **PASS** | Kiểm tra `committed.ok` trên cả 4 nhánh (R2 image, R2 avatar, Supabase image, Supabase avatar); dùng helper `rollbackOrPendingCleanup`; không release quota nếu object vật lý còn tồn tại. |
| 5 | `account_deletion_jobs` chưa được sử dụng thực tế | **PASS** | [app/admin/actions.ts](file:///d:/Huy's%20Data/pptmass/app/admin/actions.ts) bắt buộc có `createAdminClient()`, quét đầy đủ R2 + Supabase + ledger, lưu manifest bền vững vào `account_deletion_jobs` **trước** khi xóa object và chỉ xóa Auth sau cùng khi mọi object đã xác nhận xóa. |
| 6 | Cleanup / Editor / Section vẫn tiếp tục xóa khi truy vấn tham chiếu hoặc ledger lỗi | **PASS** | Fail-closed trên `collectPathsReferencedElsewhere`, `cleanupOrphanedFiles` (kiểm tra lỗi `storage_objects` + bỏ qua khi mơ hồ), `deleteUploadedFile`, `deleteSongPdfFromR2`. |
| 7 | Reconciliation chưa phân trang & chưa lưu lịch sử | **PASS** | [lib/storage/reconciliation.ts](file:///d:/Huy's%20Data/pptmass/lib/storage/reconciliation.ts) phân trang `storage_objects` & `storage_quota_reservations`, lọc theo `prefix`, lưu mọi scan (kể cả scan lỗi) qua `svc_record_reconciliation_run`. |
| 8 | R2 listing có thể báo `complete: true` sai khi `IsTruncated=true` thiếu token / XML lỗi / vượt `maxDepth` | **PASS** | Sửa [lib/r2-storage.ts](file:///d:/Huy's%20Data/pptmass/lib/r2-storage.ts): bỏ `sanitizeSegments` lọc âm thầm `.`/`..`, thay bằng `assertValidObjectPath`; kiểm tra `<ListBucketResult`, token rỗng, vòng lặp token và `skippedByDepth > 0`. |
| 9 | GitHub Actions FAIL do `LayoutProps` trong `app/layout.tsx` | **PASS** | Thay bằng `{ children }: { children: ReactNode }` trong [app/layout.tsx](file:///d:/Huy's%20Data/pptmass/app/layout.tsx). |
| 10 | `npm audit --omit=dev`: `image-size` (high) | **BLOCKED (transitive)** | `image-size` 0.6.3–2.0.2 là dependency gián tiếp (do `pptxgenjs`/`next` kéo theo); chưa chạy `npm audit fix --force` để tránh breaking change. |

---

## 2. RPC cũ đã thu hồi & RPC `service_role` mới

Trong [20261222_storage_final_remediation.sql](file:///d:/Huy's%20Data/pptmass/supabase/migrations/20261222_storage_final_remediation.sql):

- **Đã `REVOKE ALL ... FROM PUBLIC, anon, authenticated`:**
  - `reserve_storage_quota(bigint, text, text, text)`
  - `commit_storage_reservation(uuid, text, text, text, text, text, bigint, bigint, text, text)`
  - `release_storage_reservation(uuid)`
  - `mark_storage_pending_cleanup(uuid, text, text, text, text, text, bigint)`
  - `mark_storage_objects_deleted(text[], text)`
- **RPC nội bộ chỉ `GRANT EXECUTE ... TO service_role`:**
  - `svc_reserve_storage_quota` (kiểm tra idempotency + payload + `is_enabled` + `accounting_complete`)
  - `svc_commit_storage_reservation`
  - `svc_release_storage_reservation`
  - `svc_mark_storage_pending_cleanup`
  - `svc_mark_storage_objects_deleted` (nhận danh sách identity 3 phần JSONB)
  - `svc_record_reconciliation_run`
- **Trigger bảo mật dữ liệu:**
  - `trg_storage_events_append_only` chặn cứng mọi `UPDATE`/`DELETE` trên `public.storage_events`.

---

## 3. Kết quả kiểm thử thực tế

| Hạng mục | Trạng thái | Kết quả |
|---|---|---|
| `npm run typecheck` | **PASS** | `TSC=0` (0 errors) |
| `npm run lint` | **PASS** | `LINT=0` (0 errors, 0 warnings sau khi dọn biến thừa) |
| `npm test` | **PASS** | **43/43 tests passed** (bao gồm encoded traversal, double-encoding, XML lỗi, `IsTruncated=true` thiếu token, token loop, HTTP 403, GIF động, alpha preservation, avatar JPEG) |
| `npm run build` | Đang hoàn tất ở lượt cuối | Xem log lệnh build |
| SQL Integration test (`supabase/tests/storage_hardening_integration.sql`) | **BLOCKED** | Chưa có Docker Postgres / Supabase local CLI trong môi trường; đã tạo sẵn script SQL để chạy trên staging |
| R2 live listing > 50.000 object | **BLOCKED** | Không sử dụng credentials / dữ liệu production trong phiên này |
| Áp dụng migration `20261222_storage_final_remediation.sql` lên production | **NOT APPLIED (by policy)** | Tuân thủ quy tắc không chạy migration lên production |

---

## 4. Các bước staging thủ công trước khi bật enforcement production

1. Sao lưu database Supabase staging & production.
2. Áp dụng theo thứ tự: `20261221_storage_hardening_v2.sql` → `20261222_storage_final_remediation.sql` lên **staging**.
3. Chạy `psql "$STAGING_DATABASE_URL" -v ON_ERROR_STOP=1 -f supabase/tests/storage_hardening_integration.sql` để xác nhận RPC revokes, constraint 3 phần và append-only `storage_events`.
4. Xác nhận `SUPABASE_SERVICE_ROLE_KEY` đã được cấu hình trên server runtime.
5. Chạy `runStorageReconciliationDryRun` cho R2 và Supabase, kiểm tra `complete = true`, sau đó mới đặt `accounting_complete = true` trong `storage_provider_configs`.
