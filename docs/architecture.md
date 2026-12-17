# Kiến trúc PPTMass (hiện trạng theo mã)

## Thành phần

- **Web:** Next.js App Router 16.4.6, React 19.3.0, TypeScript strict; `app/` chứa pages, Server Actions và Route Handlers.
- **UI:** `components/` gồm editor, slide manager, song/prayer/section forms, account/admin và presentation console/audience/fullscreen.
- **Logic dùng chung:** `lib/` chứa auth, Supabase clients, Bunny Storage, xử lý media, normalizer và tiện ích presentation/export.
- **Dữ liệu:** Supabase Auth/Postgres. Schema gốc trong `supabase/schema.sql`; bảng chính `profiles`, `slides`, `saved_sections`, `songs`, `prayers`, `admin_audit_logs`; RLS chủ sở hữu/role.
- **Tệp:** Bunny Storage là backend chính nếu cấu hình; upload ảnh có fallback Supabase Storage bucket `mass-images`. PDF/account manager hiện Bunny-only.
- **Xuất tệp:** `app/api/export-pptx` + `lib/export-pptx.ts` tạo PPTX từ payload client, PptxGenJS, Sharp và JSZip. Không có PDF export cho bài trình chiếu.

## Luồng chính

### Auth và mutation

Browser → Server Component/Server Action/Route Handler → Supabase SSR client (cookie session) → Postgres/RLS. Server Actions kiểm tra session/role/owner tùy nghiệp vụ. Proxy refresh session và xử lý user inactive.

### Ảnh

Client giữ blob pending → `/api/upload-image` xác thực, Sharp decode/resize → Bunny hoặc Supabase Storage → URL lưu trong `slides.sections`, `saved_sections.section_data` hoặc profile. Rollback gọi DELETE API, nhưng hiện API chỉ xóa Bunny, nên backend Supabase fallback có thể để object mồ côi.

### PDF bài hát

Client upload → `/api/upload-song-pdf` (Bunny-only) → `pdf_url` lưu qua song action → `/api/download-song-pdf` kiểm quyền owner/public, fetch nguồn allowlist qua helper mới và stream ra attachment.

### PPTX

Editor gửi draft/payload client → route yêu cầu user, body tối đa 50 MiB và sections tối đa 120 → normalizer → renderer lấy ảnh local data URL hoặc CDN/Supabase đã allowlist → Sharp/PptxGenJS → response attachment. Payload không bắt buộc là slide đã lưu.

### Slideshow

Presenter console mở audience window; đồng bộ deck/index bằng BroadcastChannel và postMessage cùng sessionId; fullscreen player có thể trình chiếu cục bộ. Hiện chưa có browser test.

## Tính nhất quán và ranh giới

Postgres và storage không phải một transaction. Một số flow ghi DB rồi cleanup media, flow khác xóa media trước DB; lỗi giữa chừng có thể tạo orphan hoặc URL hỏng. Mọi thay đổi tương lai phải xử lý lỗi từng bước và không giả định transaction xuyên DB/storage.

## Thư mục tài liệu

- `technical-audit.md`: kết quả rà soát/hardening Phase 1.
- `test-plan.md`, `test-results.md`: quy trình 9 bước và bằng chứng chạy.
- `security-audit.md`: finding theo mức độ, đã sửa/chưa sửa.
- `known-issues.md`: backlog hiện trạng và phần chưa triển khai.
