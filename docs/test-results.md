# Kết quả kiểm thử PPTMass — Phase 1

**Ngày chạy:** 17/12/2026  
**Node:** `v26.15.0` từ `C:\Program Files\nodejs\node.exe`  
**Next.js:** `16.4.6`  
**Branch/HEAD trước sửa:** `main` / `bdb7eba0efdbfd4b0e48285010671e0e8eaf73b8`

## Kiểm tra đã thực thi

| Lệnh / ca | Kết quả | Bằng chứng / ghi chú |
|---|---|---|
| `C:\Program Files\nodejs\node.exe --experimental-strip-types --test tests/safe-stored-asset.test.mjs` | **PASS** | Lần chạy 17/12: 5 tests, 5 pass, 0 fail, gồm allowlist/path-encoding/origin, Supabase bucket, không fetch URL cấm, redirect/MIME và giới hạn byte. Node đưa cảnh báo `MODULE_TYPELESS_PACKAGE_JSON` khi import TS; không ảnh hưởng kết quả. |
| `node_modules/typescript/bin/tsc --noEmit` | **PASS** | Exit code 0, không có output. |
| `node_modules/eslint/bin/eslint.js .` | **PASS** | Exit code 0, không có output. |
| `node_modules/next/dist/bin/next build` | **PASS WITH WARNING** | Build compiled; TypeScript pass; 25 static pages generated; kết thúc tối ưu hóa và liệt kê routes. Trong prerender ghi `HANGING_PROMISE_REJECTION` từ `cookies()` tại `lib/supabase/server.ts:6` khi hai route `/api/account/download-file` và `/api/account/images` được gọi để prerender, handler log lỗi; đây là cảnh báo cần xác minh ở test deploy/runtime, không được tính là integration PASS. |
| Kiểm tra PDF download route với Supabase/Bunny test project | **BLOCKED** | Không cấu hình/không thực hiện integration request; không có dữ liệu/credential test được cung cấp. |
| Kiểm tra tạo/mở file PPTX và payload độc hại qua HTTP | **BLOCKED** | Chưa chạy server với tài khoản/storage test. |
| Auth, editor, CRUD, RLS, storage fallback, admin | **BLOCKED** | Chưa dựng Supabase test project/fixtures. Không chạy truy vấn SQL lên dịch vụ thật. |
| Browser, slideshow, responsive, E2E | **BLOCKED** | Chưa chạy browser hoặc E2E. |
| PDF export | **NOT APPLICABLE** | Chức năng không được triển khai trong mã hiện tại; được ghi NOT IMPLEMENTED thay vì test. |

## Baseline Git và thay đổi người dùng

- `git status --short` tại baseline: `M components/section-studio-editor.tsx`.
- Diff đó là chỉnh bố cục filmstrip (23 insertions, 21 deletions), không thuộc thay đổi của audit và được giữ nguyên.
- Sau baseline, các file `app/sections/page.tsx`, `components/app-header.tsx`, `components/saved-section-studio.tsx` và sau đó `app/page.tsx` được quan sát ở trạng thái modified với thay đổi UI; chúng không thuộc patch audit và không bị chỉnh sửa. Không thể xác định thời điểm/tác giả thay đổi bổ sung này từ Git status hiện tại.
- Nhánh/HEAD ghi ở trên là trạng thái trước các thay đổi Phase 1; chưa commit.

## Hạn chế bằng chứng

Test helper mock `fetch` và không truy cập mạng thật. Vì vậy PASS chỉ chứng minh helper xử lý các trường hợp kiểm thử; không chứng minh cấu hình Bunny/Supabase ngoài thực tế, RLS, quyền storage, chất lượng PDF/PPTX, hoặc hành vi trình duyệt.
