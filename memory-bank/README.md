# Memory Bank · PPTMass

Điểm vào cho người mới và agent. Đọc [quy tắc dự án](../AGENTS.md) → [trạng thái bàn giao](activeContext.md) → [nhật ký gần nhất](CHANGELOG.md). Sau đó chỉ tra phần liên quan. Đây là tài liệu trong Git, không phải dữ liệu Thánh lễ, lịch sử người dùng hay bộ nhớ tự động của công cụ AI.

| Cần biết | Đọc ở đâu |
| --- | --- |
| Sản phẩm phục vụ ai, tiêu chí đúng | [Phạm vi](projectbrief.md) · [Hành trình và tuyến trang](productContext.md) |
| Từ nội dung đến lưu bài, trình chiếu, PowerPoint | [Kiến trúc và quyết định](systemPatterns.md) |
| Bảng, SQL, quyền, tệp và các API | [Hợp đồng dữ liệu](data.md) |
| Cài đặt, kiểm tra và test thủ công | [Môi trường và kiểm thử](techContext.md) |
| Làm đến đâu, còn gì chưa kiểm chứng | [Tiến độ](progress.md) · [Bàn giao](activeContext.md) |
| Ai sửa gì, vì sao, có ảnh hưởng dữ liệu không | [Nhật ký](CHANGELOG.md) · [Đợt refactor trước đây](../REFACTOR_LOG.md) · `git log` |
| Hàm nằm đâu, nhận gì, làm gì | [Hàm có tên và SQL](functions.md) · [Callback](callbacks.md) |
| Tệp nào import/export gì | [Module](modules.md) |
| Thêm mô tả, tái tạo danh mục | [Từ điển](purposes.md) · [Trình tạo](index.mjs) |

Ví dụ: sửa mất dấu cách khi chuyển trang → tìm `reflowEditableSlides` trong danh mục, đọc `flowWithPrev` và `joinSeparator` trong mô hình, tìm chỗ gọi thực tế, chạy ca kiểm thử chữ. Không bắt đầu bằng cách sửa riêng CSS trình chiếu.

## Cách cập nhật

Từ gốc kho với dev dependencies đã cài:

```sh
node memory-bank/index.mjs --check
node memory-bank/index.mjs
node memory-bank/index.mjs --check
```

Lệnh đầu và cuối chỉ đọc. Lệnh giữa chỉ ghi lại `functions.md`, `callbacks.md`, `modules.md` nếu khác. `missing` = thiếu JSDoc/mô tả, `unused` = khóa từ điển không còn khớp, `stale` = cần tạo lại khi chạy `--check`. Sửa nguồn mô tả rồi chạy lại đến khi cả ba trống. Xem diff để chắc rằng ý nghĩa vẫn đúng; công cụ không tự viết log và không xác minh mô tả bằng cách chạy ứng dụng.

**Phạm vi:** quét cây làm việc, kể cả tệp chưa commit. TypeScript AST nhận diện triển khai JS/TS/JSX/TSX, phương thức, hàm lồng và một số wrapper React; interface, overload không có thân và re-export không phải triển khai mới. SQL nhận diện `CREATE [OR REPLACE] FUNCTION` tên thông thường theo dòng, không phân tích PL/pgSQL tùy ý. Callback có vị trí, hàm bao, tham số và vai trò suy theo cú pháp; không phải 941 bản phân tích nghiệp vụ độc lập. Bỏ qua thư mục ẩn, dependency, dữ liệu build, `public`, `memory-bank`, `.d.ts`, CSS và tệp cấu hình không phải mã. Nếu thêm nguồn thực thi ở đó, điều chỉnh phạm vi quét. Hash theo nội dung đã chuẩn hóa xuống dòng. Không đưa bản sao mã bên thứ ba vào thư mục nguồn.

**Nguồn đối chiếu:** mã và test hiện tại cho hành vi ứng dụng; `supabase/schema.sql` cho cấu trúc mong đợi, không chứng minh schema đã áp dụng; Git cho lịch sử đã commit. Báo cáo cũ và mô tả JSDoc có thể lỗi thời. Không lưu bí mật, dữ liệu thật hoặc nội dung trò chuyện vào đây.