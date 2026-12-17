<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## PPTMass — quy ước bắt buộc cho agent làm việc trong kho này

Áp dụng cho toàn bộ cây dự án. Giữ nguyên khối Next.js bên trên. Không giả định agent sau còn lịch sử chat. Dùng tiếng Việt cho tài liệu và thông báo người dùng. Khi có xung đột, tuân thủ chỉ dẫn cấp cao hơn và nêu rõ phần không thể làm.

### Trước khi sửa

1. Đọc [mục lục](memory-bank/README.md), [bàn giao](memory-bank/activeContext.md), mục mới nhất của [nhật ký](memory-bank/CHANGELOG.md) và phần nghiệp vụ liên quan. Kiểm tra `git status --short` và diff có sẵn; không ghi đè thay đổi của người khác.
2. Tra [hàm](memory-bank/functions.md), [callback](memory-bank/callbacks.md) và [phụ thuộc](memory-bank/modules.md) theo từ khóa, không cần nạp cả ba tệp. Tìm mọi nơi gọi, đọc mã và kiểm tra dữ liệu vào/ra. Khi tài liệu khác mã, ghi nhận khác biệt; không coi log cũ là kết quả test hiện tại.
3. Nêu phạm vi, tiêu chí đạt, việc sẽ kiểm thử. Không tự mở rộng sang đổi UI, nâng phiên bản, migration, xóa dữ liệu, commit, push hay deploy. Chỉ chạy tác vụ ghi lên hệ thống ngoài khi đã được cho phép.

### Trong khi sửa

- Giữ TypeScript strict, mẫu sẵn có, ranh giới server/client và tiếng Việt có dấu. Tái sử dụng module chung, không thêm dependency nếu chưa cần. Thay đổi logic phải có kiểm tra tái lập được, gồm cả trường hợp lỗi phù hợp.
- Giữ xác thực, quyền chủ sở hữu, RLS và kiểm tra dữ liệu ở server. Không đọc/chép giá trị bí mật vào code, log, ảnh hay Memory Bank. Chỉ ghi tên biến. Không dùng dữ liệu người thật làm fixture.
- Sửa slide: đối chiếu [mô hình và luồng](memory-bank/systemPatterns.md) với editor, mẫu, lưu/mở bài cũ, trình chiếu và PPTX. Giữ ID, thứ tự, khoảng trắng, dấu tiếng Việt, giới hạn tệp và ảnh dùng chung. Không coi ghi DB và kho tệp là giao dịch nguyên tử.
- Sửa schema: đồng bộ kiểu, truy vấn, action, quyền, dữ liệu cũ và mô tả cách triển khai/quay lui. Không tự chạy SQL lên dịch vụ thật. Không dùng công cụ UI hay refactor để thay đổi ngoài yêu cầu.

### Điều kiện bàn giao

1. Chạy các kiểm tra phù hợp theo [hướng dẫn](memory-bank/techContext.md); xem lại diff, cả tệp chưa track. Ghi rõ lệnh nào đạt, lỗi hoặc chưa chạy và lý do. Không tuyên bố đã test chỉ vì đã đọc code.
2. Khi mã thay đổi, cập nhật JSDoc hoặc [từ điển](memory-bank/purposes.md) theo **hành vi**, chạy `node memory-bank/index.mjs` rồi `node memory-bank/index.mjs --check` từ gốc. Không sửa tay ba tệp tự sinh. Sửa tài liệu nghiệp vụ nếu hợp đồng, quyết định, cấu hình hay cách chạy thay đổi.
3. Mỗi đợt có thay đổi: thêm mục mới vào [nhật ký](memory-bank/CHANGELOG.md), cập nhật [bàn giao](memory-bank/activeContext.md) và [tiến độ](memory-bank/progress.md) nếu trạng thái đổi. Không xóa lịch sử, không tự bịa ngày/commit/kết quả. Tác vụ chỉ đọc không cần sửa log. Dừng giữa chừng thì ghi việc còn dở và bước tiếp theo an toàn.
4. Tóm tắt thay đổi, kiểm tra đã thực hiện, hạn chế còn lại và cách hoàn tác khi cần. Không đánh dấu hoàn tất nếu kiểm tra bắt buộc chưa đạt.


## File Editing Rules

1. Always read the latest file content before editing.
2. Never reconstruct or guess oldString from memory.
3. Copy oldString directly from the latest Read tool output.
4. Keep edit operations small and targeted.
5. Avoid replacing large blocks when a smaller unique anchor works.
6. If an edit fails with "Could not find oldString":
   - Stop retrying the same edit.
   - Read the file again.
   - Recalculate the exact replacement.
   - Retry only once with the updated content.
7. Never use broad replacements that may affect unrelated code.
8. Verify the file after every successful edit.
9. Do not let multiple agents modify the same file simultaneously.

