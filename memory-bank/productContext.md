# Hành trình và tuyến trang

Các tuyến dưới đây ánh xạ tới `app/<tuyến>/page.tsx` (gốc là `app/page.tsx`). `app/layout.tsx` dùng `lang=vi`, Be Vietnam Pro và màu giao diện cá nhân. `app/globals.css` là nơi kiểm tra kiểu dùng chung trước khi thêm CSS.

| Tuyến | Trách nhiệm và điểm sửa |
| --- | --- |
| `/login`, `/sign-up` | `AuthCard` + `app/auth/actions.ts`: đăng nhập, đăng ký, thông báo lỗi. |
| `/auth/callback`, `/reset-password` | Route handler nhận mã xác nhận, biểu mẫu khôi phục dùng `updatePasswordAfterRecovery`. |
| `/` | Lối tắt soạn bài, khu làm việc, bài và thánh ca gần đây; nút quản trị theo vai trò. |
| `/editor`, `/editor?id=…` | Mở nháp mới hoặc nạp bài cá nhân. `MassEditor` giữ trình tự; `SectionStudioEditor` sửa mục; các modal chọn nhạc, kinh, ảnh, mẫu. |
| `/slides` | `SlideManager`: mở bài, lọc, đổi tên, sao chép, xóa. Danh sách dùng tóm tắt khác dữ liệu đầy đủ. |
| `/sections` | `SavedSectionStudio`: sửa mẫu độc lập; dùng chung trình sửa mục với editor. Phân biệt sửa bản chèn trong bài với ghi lại mẫu. |
| `/songs`, `/songs/new`, `/songs/[id]/edit` | `SongLibrary`, `SongForm`, `SongPdfUploader`: tìm bài, phân loại, nhập các phần lời và gắn PDF; chú ý quyền của người tạo. |
| `/prayers` | Tuyến tương thích: khách về đăng nhập, người quản lý tới `/admin?tab=prayers`, thành viên về trang chủ. Người soạn chọn kinh trong editor. |
| `/present` | `AudienceWindow` hiển thị bộ trang nhận từ cửa sổ điều khiển. Không phải trang tải một bài theo id. |
| `/account` | `AccountDashboard`, `AccountFileManager`: hồ sơ, màu, tỷ lệ/lề, email, mật khẩu, phiên và tệp cá nhân. |
| `/admin` | `AdminDashboard`: quản lý nội dung; các chức năng tài khoản và nhật ký tùy quyền. |

## Đường đi thường dùng

1. Người soạn mở editor, đặt tên/ngày, thêm mục ảnh, văn bản, thánh ca hoặc kinh; có thể chèn mẫu. Thứ tự **mục** và thứ tự **trang trong mục** là hai thao tác khác nhau.
2. Chọn trang thu nhỏ, sửa chữ, tiêu đề, nền và lề. Phân biệt tùy chọn chỉ cho mục hiện tại với áp dụng hàng loạt. Khi thay đổi tương tác kéo thả, kiểm tra lại điều khiển bàn phím và chọn nhiều trang.
3. Lưu bài vào thư viện cá nhân rồi mở lại hoặc xuất trước khi lưu. Trình chiếu có thể bắt đầu từ đầu hoặc trang hiện tại. Thử cả màn hình đơn và cửa sổ cộng đoàn.
4. Khi thư viện đầu vào rỗng, editor có thể hiện `demoSongs`/`demoPrayers` trong `lib/demo-data.ts`; thấy bài mẫu không chứng minh đã đọc được database. Khi mở một id không nạp được, kiểm tra `loadedSlide.slide` trước khi kết luận dữ liệu bị mất.