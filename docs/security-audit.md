# Kiểm toán bảo mật PPTMass — Phase 1

## Tóm tắt

Đã xác nhận và giảm SSRF qua hai đường tải tài nguyên server-side. Các phát hiện khác dưới đây là dựa trên đọc mã và cần được kiểm thử/xử lý ở phase tiếp theo; không hàm ý đã khai thác trong môi trường thật.

## Phát hiện ưu tiên

| ID | Mức độ | Phát hiện / bằng chứng mã | Trạng thái |
|---|---|---|---|
| SEC-01 | Cao | `app/api/download-song-pdf/route.ts` trước đây fetch trực tiếp URL `pdf_url` HTTP(S) từ DB, không allowlist, redirect, timeout, byte/MIME/magic limits. | Đã sửa: chỉ allowlist Bunny/Supabase ảnh public, redirect manual, timeout 10s, 30 MiB, MIME và `%PDF-`; helper tests PASS. Route integration BLOCKED. |
| SEC-02 | Cao | `lib/export-pptx.ts` trước đây fetch URL ảnh tùy ý, đọc toàn bộ response; data URL không giới hạn. | Đã sửa: allowlist Bunny/Supabase bucket ảnh, timeout, 15 MiB, MIME; data URL raster base64 max 15 MiB; Sharp pixel ceiling. Unit helper PASS. |
| SEC-03 | Trung bình | `app/api/export-pptx/route.ts` nhận JSON client payload và cho tối đa 120 section nhưng không giới hạn body byte. | Đã thêm đọc stream có giới hạn 50 MiB; chưa kiểm tra sâu kích thước/độ sâu mọi trường hoặc bind payload với bản ghi owner. |
| SEC-04 | Cao | `app/account/actions.ts:527-565` cleanup orphan thu thập `.data ?? []` mà không dừng khi các query slides/sections/songs/profiles lỗi; có thể coi file đang dùng là mồ côi rồi xóa Bunny. | Chưa sửa; cần fail-closed trên mọi query, unit/integration test trước khi chạy. |
| SEC-05 | Trung bình | `app/admin/actions.ts` bỏ qua lỗi ghi audit log; thao tác admin quan trọng có thể thành công mà không có audit record. Lệnh auth ban cũng bỏ qua lỗi. | Chưa sửa; cần xác định hợp đồng thất bại và đảm bảo kết quả audit xác minh được. |
| SEC-06 | Trung bình | `lib/server-actions.ts:getRequestOrigin` tin header `origin`, `x-forwarded-host/proto` khi dựng URL callback email. | Chưa sửa; cần allowlist origin tin cậy theo cấu hình và kiểm thử host-header poisoning. |
| SEC-07 | Trung bình | `lib/bunny-storage.ts` raw fetch upload/download/delete/list/HEAD thiếu timeout; config CDN URL có thể HTTP và parser URL trích prefix dạng string. | Chưa sửa; helper SSRF chỉ bảo vệ hai luồng fetch asset; timeout quản trị Bunny và kiểm tra config là việc riêng. |
| SEC-08 | Trung bình | Upload ảnh fallback Supabase nhưng `DELETE /api/upload-image`, rollback và account cleanup chỉ xóa Bunny; Supabase RLS delete policy trong schema bị drop mà không tạo lại. | Chưa sửa; không chạy SQL. Cần thiết kế đồng bộ code/schema và phân quyền trước khi hỗ trợ xóa fallback. |
| SEC-09 | Trung bình | PDF upload/download và account file manager còn Bunny-only dù ảnh có fallback Supabase. | Chưa triển khai fallback; được ghi trong `known-issues.md`. |
| SEC-10 | Trung bình | `app/api/export-pptx/route.ts` xác thực user nhưng nhận `songs`, assets và sections từ client, không buộc payload vào slide lưu của user; có nguy cơ xuất nội dung giả/không thuộc người dùng (không phải quyền đọc DB). | Chưa sửa; cần quyết định hợp đồng export editor draft so với saved slide. |
| SEC-11 | Thấp/Trung bình | `components/presentation/audience-window.tsx` kiểm tra session/origin, nhưng BroadcastChannel/postMessage payload không validate schema deck/index đầy đủ. | Chưa sửa; cần browser test và giới hạn số slide/index trước xử lý. |
| SEC-12 | Trung bình | `app/account/actions.ts` xóa Bunny trước khi unlink DB; lỗi update có thể để URL hỏng. Một số action editor xóa media trước DB delete. | Chưa sửa; thứ tự/rollback là lỗi tính nhất quán, cần thiết kế theo từng action. |

## Kiểm soát đã quan sát được

- Session Supabase SSR; proxy làm mới claims và xử lý profile inactive.
- Server actions có helper `requireAuthorizedUser`; phần lớn mutation quan trọng lọc `created_by`/ID người dùng và schema có RLS.
- Upload ảnh kiểm MIME khai báo, byte, giải mã Sharp và giới hạn pixel; PDF upload có giới hạn byte/trang và kiểm tra đầu vào.
- Callback auth giới hạn `next` về path nội bộ; không thấy open redirect trong luồng đã đọc.
- Schema profiles ngăn user tự cập nhật role/is_active; thao tác quản trị dùng RPC/admin client.

Đây là kết quả rà soát tĩnh, không phải xác nhận RLS/auth qua test integration.

## Mô hình helper mới và giới hạn

Allowlist so sánh origin chính xác và ranh giới path, loại bỏ username/password/query/fragment; dùng HTTPS ở production, localhost HTTP chỉ cho môi trường không production; redirect không được theo. Giới hạn body áp dụng khi stream kể cả khi `Content-Length` thiếu. Điều này giảm khả năng SSRF qua URL giả mạo/redirect và giảm đọc file quá lớn. Nó không thay thế egress firewall, kiểm soát DNS ở hạ tầng, rate limiting, xác thực byte ảnh bằng decoder, hay kiểm tra authorization trên đối tượng storage.

## Không thực hiện

Không đọc/in giá trị secret; không chạy SQL hoặc thao tác remote Supabase; không truy cập Bunny/Vercel sản xuất; không thử khai thác lên hệ thống đang chạy.
