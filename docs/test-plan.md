# Kế hoạch kiểm thử PPTMass

## Quy tắc ghi nhận

Mỗi chức năng được kiểm thử độc lập theo 9 bước dưới đây; không suy từ việc đọc code hoặc kết quả build sang PASS chức năng. Mỗi ca phải có trạng thái **PASS**, **FAIL**, **BLOCKED** hoặc **NOT APPLICABLE** và lưu bằng chứng/lệnh trong `test-results.md`.

### Quy trình 9 bước cho mỗi chức năng

1. **Chuẩn bị:** ghi phiên bản, môi trường, dữ liệu giả lập, cấu hình cần thiết; không dùng dữ liệu cá nhân thật.
2. **Trạng thái ban đầu:** xác nhận DB/storage/session và dữ liệu sở hữu trước thao tác.
3. **Luồng thành công:** thực thi tác vụ hợp lệ dưới vai trò được phép.
4. **Kiểm tra đầu ra:** xác nhận dữ liệu, response/UI, file và thứ tự/ID cần được giữ.
5. **Luồng lỗi:** thiếu/sai dữ liệu, upstream lỗi hoặc timeout; xác nhận lỗi rõ và không để trạng thái nửa vời ngoài hợp đồng.
6. **AuthN/AuthZ:** thử chưa đăng nhập, người dùng khác chủ sở hữu và role không đủ.
7. **Tính toàn vẹn:** tải lại/mở lại; xác nhận không mất hoặc nhân đôi dữ liệu, liên kết và file.
8. **Hồi quy:** kiểm tra luồng liên quan (editor, slideshow, lưu/mở, export) theo tác động.
9. **Bằng chứng và kết luận:** ghi lệnh/kết quả, status; không ghi PASS nếu bước bắt buộc chưa thực thi.

## Ma trận chức năng

| Chức năng/luồng | Phạm vi 9 bước | Tiêu chí cốt lõi | Trạng thái hiện tại |
|---|---|---|---|
| Đăng nhập/đăng xuất/khôi phục mật khẩu | Form, callback, session, tài khoản inactive | Redirect same-origin, session hợp lệ, tài khoản inactive bị chặn | BLOCKED — cần Supabase test project |
| Editor và lưu/mở bài | Tạo/sửa/lưu/mở bản cũ | Owner, ID/thứ tự/khoảng trắng/tiếng Việt giữ nguyên | BLOCKED — chưa chạy DB/UI |
| Slides CRUD/duplicate/delete | Chủ sở hữu và tham chiếu media | Không xóa media được dùng chung; rollback nhất quán | BLOCKED — cần storage/DB |
| Songs CRUD/PDF | Upload, download, quyền public/private | File hợp lệ; non-owner không truy cập private | BLOCKED — route chưa integration-test |
| Prayers | CRUD admin/moderator và người thường | Role server-side và RLS ngăn truy cập trái phép | BLOCKED — cần role fixtures |
| Saved sections | CRUD và media | Owner-only, liên kết và cleanup nhất quán | BLOCKED — cần DB/storage |
| PPTX export | Payload, ảnh data URL, URL CDN/Supabase, file đầu ra | SSRF bị chặn; timeout, MIME/byte, PPTX đọc được | Unit helper PASS; integration export BLOCKED |
| PDF export bài trình chiếu | Tìm route/UI/renderer | Nếu chưa có phải ghi rõ, không tạo thêm | NOT IMPLEMENTED |
| Admin | User/role/audit/delete | Role đúng, tác động/audit kiểm chứng được | BLOCKED — cần Supabase admin test project |
| Account storage manager | List/download/delete/orphan cleanup | Chỉ xóa object của chính user, không mất file đang dùng | BLOCKED — cần storage test |
| Slideshow presenter/audience/fullscreen | Kênh, điều hướng, fullscreen, reconnect | Payload đồng bộ hợp lệ; phím tắt và đóng/mở | BLOCKED — cần browser/E2E |
| Responsive | Viewport điện thoại/tablet/desktop | Không tràn, thao tác quan trọng sử dụng được | BLOCKED — chưa chạy browser |

## Kiểm thử tự động hiện có

`tests/safe-stored-asset.test.mjs` dùng `node:test`, không gọi mạng thật; kiểm tra URL allowlist, sai bucket, URL localhost ở môi trường test, không gọi fetch cho URL ngoài, redirect, MIME và giới hạn byte. Các test unit này không thay cho 9 bước integration của routes.

## Các lệnh kiểm tra dự án

- TypeScript: `node_modules/typescript/bin/tsc --noEmit`
- ESLint: `node_modules/eslint/bin/eslint.js .`
- Unit test helper: `node --experimental-strip-types --test tests/safe-stored-asset.test.mjs`
- Production build: `node_modules/next/dist/bin/next build`

Trong môi trường hiện tại, dùng executable Node tại `C:\Program Files\nodejs\node.exe` do Node/NPM chưa được thêm vào PATH. Kết quả đã chạy ghi trong `test-results.md`.
