# Môi trường và kiểm thử

## Khởi động

Ở thư mục gốc có `package-lock.json`. Dùng Node tương thích với Next cài trong repo; kiểm tra bằng `node -v` và `node -p "require('next/package.json').engines"`. `npm ci` dành cho checkout sạch (cài lại `node_modules`, không cần chạy mỗi phiên). Chuẩn bị cấu hình bằng kênh nội bộ; không in giá trị ra terminal/chat. Chạy `npm run dev`, mở `http://localhost:3000`. Trên PowerShell có thể dùng `npm.cmd`, `npx.cmd`.

`package.json` khai báo Next 16.4.6 App Router, React 19.3.0, TypeScript 5 strict (kể cả unused), Tailwind 4, Lucide, DnD Kit, Zod, Supabase SSR, PptxGenJS, Sharp, MuPDF và pdf-lib. Alias `@/*` trỏ về gốc. `next.config.ts` bật `cacheComponents`, `partialPrefetching`, cho phép origin dev theo LAN, cấu hình CSS Turbopack, giữ `mupdf` và `sharp` ngoài bundle server. Xem hướng dẫn đi kèm phiên bản tại `node_modules/next/dist/docs/`; đừng dùng mặc định của phiên bản cũ. Phân biệt dependency khai báo với mã thật sự import.

| Nhóm | Tên cấu hình (không lưu giá trị) |
| --- | --- |
| Supabase SSR | `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` |
| Quản trị chỉ server | `SUPABASE_SERVICE_ROLE_KEY` hoặc `SUPABASE_SECRET_KEY`; client admin có thể trả null khi chưa cấu hình |
| Bunny | `BUNNY_STORAGE_ZONE`, `BUNNY_STORAGE_ACCESS_KEY`, `BUNNY_CDN_BASE_URL`; `BUNNY_STORAGE_REGION` tùy chọn |
| Mạng dev | `ALLOWED_DEV_ORIGINS` tùy chọn, phân tách bằng dấu phẩy |

## Chọn kiểm tra theo thay đổi

| Khi thay đổi | Lệnh hoặc bằng chứng cần có |
| --- | --- |
| Memory Bank | `node memory-bank/index.mjs --check`, `git diff --check`, xem tệp chưa track, xác nhận link; sửa trình tạo thì thêm `npx --no-install eslint memory-bank/index.mjs` |
| TypeScript/React | `npm run lint`, `npx --no-install tsc --noEmit --incremental false`, kiểm tra hành vi liên quan |
| Route, runtime, cấu hình hoặc dependency | `npm run build` khi có môi trường phù hợp; `npm run start` chỉ sau build; `next/font` có thể cần mạng |
| Logic mới | Test nhỏ có thể chạy lại hoặc assert tự kiểm. Chưa có script `test` trong `package.json`; không dùng `npm test` như bằng chứng mặc định |
| SQL, CRUD, file | Dùng môi trường và tài khoản thử đã được phép; kiểm tra dữ liệu trước/sau, liên kết còn hoạt động, phương án khôi phục |

## Ma trận hồi quy thủ công — chưa phải kết quả chạy

1. **Đăng nhập và quyền:** thử khách, thành viên, quản lý nội dung, quản trị với dữ liệu mẫu; so sánh tuyến, tab và thao tác được phép, đăng xuất. Tùy chọn màu không được lẫn giữa hai tài khoản.
2. **Editor:** bài có đủ bốn loại mục, chữ “Đấng – bình an”, dòng trống, từ dài, ĐK lặp. Gõ, dán, xóa qua ranh giới trang; kiểm tra con trỏ, hai chiều tràn chữ, thứ tự khi kéo nhiều trang, không lặp/mất chữ. Thử 16:9 và 4:3, lề riêng và mặc định.
3. **Dữ liệu cũ:** mở bài không có `slide_padding` hoặc còn `extraSlides`; so sánh với tùy chọn tài khoản. Lưu mới, mở lại, đổi tên, nhân đôi. Chèn mẫu rồi sửa bản chèn; kiểm tra mẫu gốc và bản sao.
4. **Ảnh và PDF:** thử tệp hợp lệ, quá giới hạn và hỏng bằng fixture. Thử hủy hoặc mô phỏng lỗi ghi sau upload trên môi trường thử. Không để `blob:` trong DB, không làm mất ảnh đang được mẫu/bài khác dùng; xác nhận PDF tải về mở được.
5. **Chiếu:** thử từ đầu/trang hiện tại, bàn phím, trang đầu/cuối, một và hai màn hình, đóng rồi mở lại cửa sổ cộng đoàn, kết thúc phiên. Phân biệt popup bị trình duyệt chặn với lỗi đồng bộ.
6. **Xuất:** bài chưa lưu có ảnh tạm và bài đã lưu; kiểm tra ngưỡng 120/121 mục. Mở PPTX so với preview: số trang, thứ tự, font tiếng Việt, tiền tố, ẩn/hiện tiêu đề, ảnh cover/contain, nền và lề.

Ghi dữ liệu giả, thao tác, mong đợi, thực tế, lệnh và kết quả vào nhật ký. Nếu bị chặn, nêu điều kiện còn thiếu; không dùng kết quả của lần refactor trước thay cho lần hiện tại.