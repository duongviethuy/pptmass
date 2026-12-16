# Dữ liệu, quyền và giao tiếp

Đối chiếu [schema dự án](../supabase/schema.sql), [chỉ mục hàm SQL](functions.md) và [trigger](modules.md). Đây là cấu trúc trong checkout, không phải kết quả truy vấn môi trường đang chạy. Không tự áp dụng lại cả schema.

| Bảng public | Nội dung | Đường đọc → nơi thay đổi |
| --- | --- | --- |
| `profiles` | Hồ sơ gắn với tài khoản Auth, trạng thái, quyền, tùy chọn | `lib/auth.ts`, `lib/account.ts`, `lib/admin.ts` → account/admin actions; trigger tạo hồ sơ và đồng bộ email |
| `songs` | Thông tin thánh ca, phần lời, phân loại, trạng thái công khai và PDF | `lib/songs.ts` → `app/songs/actions.ts`, kiểm duyệt ở admin |
| `prayers` | Tiêu đề, nội dung kinh và người tạo | `lib/prayers.ts` → `app/prayers/actions.ts` |
| `saved_sections` | Tên, loại, `section_data` của mẫu cá nhân | `lib/saved-sections.ts` → `app/sections/actions.ts` |
| `slides` | Bài cá nhân, `sections`, theme, tỷ lệ, lề, ngày, ảnh bìa, thống kê | `lib/slides.ts` → `app/editor/actions.ts` |
| `admin_audit_logs` | Sự kiện quản trị trong ứng dụng, không phải nhật ký sửa mã | `lib/admin.ts`, `app/admin/actions.ts`, RPC SQL |

`handle_updated_at` dùng cho các trigger cập nhật. `get_profile_display_names` phục vụ ánh xạ tên hiển thị. Phân biệt `created_by` trong hàng và `createdBy` trong kiểu ứng dụng. Thuộc tính TypeScript tùy chọn không bảo đảm có một cột DB cùng tên. Kiểm tra mapper, SQL và `lib/supabase/errors.ts` nếu thấy `tableMissing` hoặc lỗi schema. Với thay đổi DB, mô tả bước migrate, ảnh hưởng hàng cũ, thứ tự rollout và phương án khôi phục trong log trước khi triển khai.

## Phạm vi truy cập

- `proxy.ts` chuyển trang phù hợp tới `lib/supabase/proxy.ts`. Trang đăng nhập/đăng ký và tiền tố `/auth` có xử lý riêng; tài khoản bị tạm khóa được chuyển về đăng nhập. Route `/api/*` tự kiểm tra trong handler. Client SSR theo từng yêu cầu tại `lib/supabase/server.ts`; client quản trị riêng chỉ dùng phía server.
- Thành viên quản lý bài và mẫu cá nhân; phân biệt bài hát riêng và công khai. `moderator` và `admin` quản lý kinh và kiểm duyệt bài hát, không mặc định có quyền sửa nội dung riêng của người khác. `admin` quản trị tài khoản. Đối chiếu `requireAuthorizedUser`, action, RPC và chính sách RLS cho thao tác cụ thể, không dựa vào nút ẩn trên giao diện.
- Giữ luồng xác nhận trước đổi quyền, dọn tệp và xóa tài khoản. Dùng dữ liệu giả ở môi trường thử. Không ghi giá trị cấu hình, nội dung cá nhân hay token vào tài liệu.

## Các điểm HTTP

| Phương thức và đường dẫn | Hợp đồng chính |
| --- | --- |
| `GET /auth/callback` | Đổi mã xác nhận email thành phiên và chuyển hướng. |
| `POST /api/export-pptx` | JSON `mass`, `songs`, `assets`; 1–120 mục thuộc 4 loại. Trả PPTX; 400 dữ liệu sai, 401 chưa đăng nhập, 500 lỗi tạo. Giới hạn tính theo **mục**, không theo trang. |
| `POST /api/upload-image` | Ảnh cho bài, mẫu hoặc avatar; thông tin URL, đường dẫn kho và kích thước; ưu tiên Bunny, dự phòng Supabase Storage khi chưa cấu hình Bunny. |
| `DELETE /api/upload-image` | Rollback ảnh của lần tải chưa lưu thành công. |
| `POST`, `DELETE /api/upload-song-pdf` | Tải và thu hồi PDF bản nhạc; xem thêm `components/song-form.tsx`. |
| `GET /api/download-song-pdf?id=…` | Trả bản nhạc của bài dưới dạng tệp đính kèm. |
| `GET /api/account/images` | Liệt kê kho ảnh người dùng cho trình chọn. |
| `GET /api/account/download-file` | Tải tệp thuộc tài khoản hiện tại. |

## Vòng đời tệp

- `lib/image-processor.ts`: đầu vào tối đa 15 MiB, mặc định tối đa 1920×1080 và mục tiêu 980 KiB; route đặt avatar 512×512, 250 KiB. Ảnh bài ở `mass-images/{userId}/{slideId}/…`, mẫu ở `mass-images/{userId}/sections/{sectionId}/…`, avatar Bunny `avatar/{userId}.jpg` kèm phiên bản URL hiển thị.
- `lib/pdf-processor.ts`: đầu vào tối đa 30 MiB, 30 trang, ngân sách mục tiêu 200 KiB/trang. Phân biệt giữ gốc, đóng gói lại và raster; xem `withinBudget` thay vì coi mục tiêu là kết quả thực tế.
- `lib/section-media.ts` gom/thay URL ảnh mục lẫn nền trang và tìm ảnh bìa. `lib/pending-images.ts` quản lý ảnh tạm. `lib/bunny-storage.ts` tách đường dẫn kho và URL công khai. Dọn tệp theo tham chiếu và quyền sở hữu, không dựa chỉ vào URL hiển thị. Kiểm tra cả bài khác, mẫu, PDF và avatar khi đổi thuật toán dọn. Nếu chưa xác định được tệp còn dùng, không tự xóa.