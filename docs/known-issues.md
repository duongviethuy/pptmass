# Known issues / phần chưa hoàn tất

Các trạng thái dưới đây phản ánh mã và kiểm tra ngày 17/12/2026; không có nghĩa mọi mục đã được tái hiện trên môi trường production.

## Bảo mật và độ tin cậy

1. **Cleanup orphan cần fail-closed:** `app/account/actions.ts:527-565` có thể tiếp tục xóa khi một truy vấn tham chiếu thất bại do dùng dữ liệu `null` như danh sách rỗng. Cần dừng toàn bộ trước khi xóa nếu bất kỳ query nào lỗi và test tình huống DB unavailable.
2. **Audit log admin không được bảo đảm:** lỗi ghi log bị nuốt; auth ban error bị bỏ qua. Xác định yêu cầu audit bắt buộc trước khi sửa.
3. **Origin callback tin forwarded/origin headers:** cần cấu hình origin đáng tin, không dùng host do request không tin cậy.
4. **Bunny Storage fetch không timeout:** áp dụng cho các thao tác upload/list/delete/download/HEAD khác helper tải asset; cần timeout, body limit, error handling phù hợp.
5. **Storage/DB cleanup không nguyên tử:** có action xóa media trước khi DB ghi/xóa xong hoặc ngược lại; xác định thứ tự và cách rollback từng luồng.
6. **Payload export chưa gắn bản ghi:** authenticated user có thể gửi nội dung/songs tùy ý để tạo file; chưa quyết định export draft là hợp đồng chủ ý hay phải kiểm tra owner của nguồn dữ liệu.
7. **Broadcast payload chưa schema-validate đầy đủ:** cần kiểm tra deck/index/session khi nhận message và kiểm thử popup lifecycle.

## Storage fallback

- Ảnh có fallback sang Supabase Storage, nhưng rollback/delete không xóa object Supabase.
- Account storage list/download/orphan cleanup chỉ đọc/xóa Bunny; file fallback Supabase không hiển thị.
- PDF upload hiện trả 503 khi Bunny chưa cấu hình; Supabase fallback PDF **NOT IMPLEMENTED**.
- Schema hiện không tạo lại policy delete cho `mass-images`; không tự chạy SQL hoặc tự cấp quyền xóa trong Phase 1.
- Duplicate slide/section và cleanup tham chiếu mới xử lý URL Bunny; media Supabase chưa được clone/đối chiếu đầy đủ.

## Chức năng chưa triển khai

- **Xuất PDF cho bài trình chiếu: NOT IMPLEMENTED.** Không thấy route, UI action hoặc renderer tạo PDF cho toàn bộ mass. Dependencies `mupdf`/`pdf-lib` hiện có liên quan xử lý tài liệu khác, không chứng minh tính năng này tồn tại.
- **Quản lý file Supabase fallback đầy đủ: NOT IMPLEMENTED.**
- **PDF fallback Supabase: NOT IMPLEMENTED.**

## Kiểm thử còn thiếu

- Không có framework test dự án ban đầu; test mới dùng Node built-in cho helper bảo mật.
- Chưa chạy Supabase integration/RLS, upload storage, auth roles, admin actions, luồng editor/save/open/duplicate/delete, PDF download hoặc xác thực file PPTX mở được.
- Chưa chạy E2E/browser, slideshow presenter-audience, responsive viewport, lỗi mạng/timeout trên provider thật.
- `next build` có log lỗi `cookies()`/`HANGING_PROMISE_REJECTION` khi prerender hai route `/api/account/download-file` và `/api/account/images`; route vẫn được liệt kê dynamic và build kết thúc. Cần kiểm tra ở runtime/deploy theo đúng Next 16.4.6 trước khi phân loại sâu hơn.
