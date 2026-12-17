# Kiểm toán kỹ thuật PPTMass — Phase 1

**Ngày kiểm toán:** 17/12/2026  
**Nhánh / commit tại thời điểm kiểm tra:** `main` / `bdb7eba0efdbfd4b0e48285010671e0e8eaf73b8`  
**Nguồn đánh giá:** mã nguồn hiện tại, `supabase/schema.sql`, tài liệu Next.js cục bộ phiên bản 16.4.6 và các lệnh kiểm tra được ghi trong `test-results.md`.

## Mục tiêu và ranh giới

Phase này xử lý trực tiếp một nhóm rủi ro đã xác nhận trên luồng lấy tài nguyên do người dùng cung cấp; đồng thời lập mốc ban đầu về kiến trúc, bảo mật, khả năng kiểm thử và các chức năng còn thiếu. Không sửa schema, không chạy SQL dịch vụ thật, không thay đổi giao diện ngoài yêu cầu, không deploy/commit/push. Không sửa thay đổi có sẵn của người dùng tại `components/section-studio-editor.tsx`.

## Thay đổi đã thực hiện

- Thêm `lib/safe-stored-asset.ts`: chỉ cho phép tài nguyên từ CDN Bunny đúng origin/base path cấu hình hoặc ảnh công khai trong bucket `mass-images` của đúng Supabase project; môi trường production chỉ dùng HTTPS. Loại URL có thông tin đăng nhập, query, fragment, host/path ngoài allowlist; không theo redirect; timeout 10 giây; giới hạn byte và MIME do caller quy định.
- `app/api/download-song-pdf/route.ts`: thay fetch URL tùy ý bằng helper; chỉ chấp nhận PDF từ nguồn lưu trữ cho phép, tối đa 30 MiB, MIME PDF hoặc octet-stream và kiểm tra magic `%PDF-`. Quyền sở hữu/công khai bài hát trước khi tải không đổi.
- `lib/export-pptx.ts`: tải ảnh remote chỉ từ nguồn đã allowlist, tối đa 15 MiB, chỉ MIME ảnh raster được hỗ trợ; ảnh data URL giới hạn 15 MiB và chỉ nhận MIME base64 được cho phép. Sharp giữ giới hạn pixel 100 triệu khi resize ảnh.
- `app/api/export-pptx/route.ts`: giới hạn JSON đầu vào tối đa 50 MiB khi đọc stream, kể cả khi thiếu hoặc khai sai `Content-Length`; phần kiểm tra kiểu/mục dữ liệu đang có được giữ nguyên.
- Thêm `tests/safe-stored-asset.test.mjs` dùng Node test runner tích hợp, không thêm dependency.

### Tác động tương thích cần biết

PDF hoặc ảnh gắn bằng URL bên ngoài Bunny/Supabase trước đây sẽ không còn được proxy/tải vào PPTX. Đây là thay đổi chủ ý để ngăn SSRF; cần chuyển tài nguyên về storage đã cấu hình. Các URL Supabase chỉ được chấp nhận cho public bucket `mass-images`, không dùng cho PDF.

## Phát hiện theo miền

| Miền | Hiện trạng xác nhận | Trạng thái Phase 1 |
|---|---|---|
| Xác thực và phiên | Supabase SSR cookie session; proxy làm mới claims, route/action có xác thực server; profile inactive bị đăng xuất. | Đã rà soát tĩnh; chưa chạy ma trận tài khoản/session integration. |
| Phân quyền / dữ liệu | Các thao tác chính dùng owner filter, role check hoặc RLS; prayers/admin có kiểm tra role trong server actions. | Rà soát tĩnh; cần integration test theo vai trò. |
| PPTX export | Endpoint bắt buộc đăng nhập, payload tối đa 120 sections; trước Phase 1 tải URL tùy ý và data URL không hạn chế. Đã harden giới hạn tải ở trên. Payload do client cung cấp, chưa gắn với bản ghi đã lưu/owner. | Hardening SSRF PASS qua unit test và static checks; xác thực payload/ownership vẫn là finding. |
| PDF download | Trước đây proxy mọi URL HTTP(S), không timeout/size/MIME/magic check. Đã giới hạn allowlist, timeout/size/MIME/magic. | Hardening PASS qua unit tests helper; route thực tế chưa integration-test với Supabase/Bunny. |
| Ảnh | Sharp kiểm tra giải mã và giới hạn input/pixel ở upload. Bunny và Supabase Storage được dùng cho upload ảnh. | Rà soát tĩnh; chưa chạy upload thật. |
| Supabase Storage fallback | Upload ảnh fallback có; rollback/delete chỉ xóa Bunny. PDF upload, account file list/download và cleanup chỉ hỗ trợ Bunny. | Các phần fallback còn thiếu được ghi trong `known-issues.md`; không tự mở rộng chức năng Phase 1. |
| Songs | CRUD owner-scoped, PDF upload riêng; `pdf_url` trong action chấp nhận URL chung. | Rà soát tĩnh; chưa kiểm thử thao tác dữ liệu. |
| Prayers / saved sections | CRUD server action, quyền và owner/RLS; saved sections có cleanup media. | Rà soát tĩnh; chưa kiểm thử DB. |
| Editor / slides | Lưu/đọc/nhân bản/xóa, media cleanup; một số thao tác storage và DB không nguyên tử. | Rà soát tĩnh; chưa chạy luồng editor. |
| Slideshow | Presenter console, audience window và fullscreen player có đồng bộ tab, phím tắt. Message nhận có kiểm tra session/origin nhưng không validate đầy đủ schema deck/index. | Chưa browser/E2E test. |
| PDF export | Không tìm thấy route hoặc renderer PDF cho bài trình chiếu. Các thư viện PDF hiện dùng cho xử lý/nhập tệp. | **NOT IMPLEMENTED**. |
| Admin / audit | Role check; audit log insert lỗi bị bỏ qua; thao tác xóa người dùng có thể hoàn tất dù audit không được ghi; lỗi auth ban bị bỏ qua. | Finding cần xử lý riêng; chưa thay đổi trong Phase 1. |
| Responsive | Có các lớp responsive trong giao diện nhưng chưa có browser viewport testing. Thay đổi người dùng hiện có tại section studio chưa đụng tới. | BLOCKED — chưa chạy trình duyệt/E2E. |

## Kết luận Phase 1

Đã giảm rủi ro SSRF và tài nguyên quá lớn trong 2 luồng server tải tài nguyên: tải PDF bài hát và xuất PPTX. Kiểm tra tự động, ESLint, TypeScript và build đều chạy thành công; build có cảnh báo runtime `cookies()` ở hai route account trong giai đoạn prerender, được ghi riêng trong `test-results.md`. Chưa thể tuyên bố toàn ứng dụng đã kiểm thử chấp nhận: DB, storage, auth, upload, slideshow và UI chưa được kiểm thử end-to-end.

Chi tiết phát hiện còn lại và mức ưu tiên xem `security-audit.md`, `architecture.md`, `known-issues.md`.
