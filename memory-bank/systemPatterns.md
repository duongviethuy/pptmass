# Kiến trúc và các quyết định cần giữ

## 1. Các lớp

`app/**/page.tsx` dựng khung, loader bất đồng bộ lấy dữ liệu server và chuyển props cho giao diện. `components` chứa editor, dashboard, thư viện và trình phát. Ghi nghiệp vụ qua `app/**/actions.ts` (`use server`); truyền tệp và tải kết quả nhị phân qua route handler. `lib` chứa kiểu, chuẩn hóa, tính bố cục, truy vấn và adapter dịch vụ. Xem [module](modules.md) cho import thực tế; kiểm tra cả import động và nơi dùng trước khi đổi chữ ký.

## 2. Từ dữ liệu đến trang

`EditorLoader` chờ `connection()` và `searchParams`, chạy `Promise.all` lấy người dùng, tối đa 200 mục mỗi thư viện bài hát, kinh, mẫu và `getMySlideById` nếu có id. Đây là số yêu cầu lúc mở, không phải giới hạn số bản ghi DB. Ngày mới lấy theo `Asia/Ho_Chi_Minh`. Khóa React theo id hoặc `new-draft` điều khiển khởi tạo lại editor.

`MassEditor` giữ `mass`, `persistedSlideId`, `selectedId`, chỉ số trang trong mục và trạng thái thao tác bằng React. **Khi đã nạp bài và có currentUser, khởi tạo ghi đè tỷ lệ và lề của bài bằng mặc định tài khoản.** Phân biệt với giá trị đọc từ DB. `songLookup` gồm dữ liệu demo rồi dữ liệu khả dụng; `sectionSlidesMap` dùng `buildSectionSlides` để tạo preview theo id. Không suy ra editor dùng Zustand chỉ vì có dependency.

Nguồn kiểu: [pptmass-types.ts](../lib/pptmass-types.ts). Mục ảnh dùng `imageUrl`, `imageFit` (cover/contain). Mục chữ có `content`, có thể có `extraSlides` kiểu cũ. Kinh có nội dung và `prayerId` tùy chọn. Thánh ca có `songId`, `partOrder`, các phần `verse/chorus/bridge`. Ba loại không phải ảnh có thể giữ danh sách `slides` đã sửa. Không tự tái tạo toàn bộ lời từ thư viện khi đã có chỉnh tay. `savedSectionId` liên hệ tới mẫu, không đồng nhất với id trong bài.

## 3. Soạn nội dung và bố cục

- `components/section-studio-editor.tsx` dùng lại trong bài và studio mẫu. `components/editor/editable-dom.ts` xử lý prefix, nội dung, xuống dòng kỹ thuật và con trỏ. Nhánh input/paste/bàn phím cần thống nhất với `runBodyEditOp` và `commitSlides`.
- `lib/slide-utils.ts` quyết định kích thước, typography, tách đoạn, lặp điệp khúc, reflow và thứ tự. `flowWithPrev` nối luồng chữ với trang trước; `joinSeparator` có thể là rỗng, khoảng trắng hoặc xuống dòng. Không `trim()` vô điều kiện. `reflowEditableSlides` và `reorderEditableSlideCluster` là hai thao tác khác nhau; đổi thứ tự không được nối nhầm hai đoạn độc lập.
- Chuẩn 720p: 16:9 = 1280×720; 4:3 = 960×720. Padding bốn cạnh theo px chuẩn 96 DPI; chữ và khoảng dòng tùy chọn tính bằng pt. `resolveSectionSlidePadding`, `resolveEffectiveSectionTheme`, `getSlideLayoutBoxes` là điểm tra trước khi sửa canvas/stage/PPTX. Không dùng kích thước DOM đã thu phóng làm dữ liệu lưu.
- Phân biệt màu UI tài khoản (`lib/theme-colors.ts`, `UserThemeClientSync`) với nền bài/mục (`pure-white`, `warm-light`, `lenten-violet`, `feast-red`, `custom`) và ảnh nền từng trang. Nền tùy chỉnh có thể phẳng hoặc chuyển sắc; độ rõ ảnh tính theo phần trăm.

## 4. Lưu, mở lại và nhân đôi

1. `registerPendingImageFile` giữ ảnh cục bộ. Khi lưu, `handleSaveSlide` điều phối `uploadPendingImagesForSections` rồi `saveMassSlide`. Khi lỗi, theo dõi `rollbackUploadedImages` cho lần tải mới, không xóa tài nguyên đã có.
2. Server kiểm tra id, tiêu đề sau trim dài 1–180, có ít nhất một mục, không còn `blob:` và có người dùng. `normalizeSectionForStorage`, `normalizeCustomTheme`, chuẩn hóa lề, ảnh bìa và bộ đếm tạo dữ liệu lưu. `isExisting` phân biệt tạo với cập nhật. `computeSlideCount` là số tóm tắt, có nhánh dự phòng; không dùng để điều hướng deck đã biên dịch.
3. Nhánh thành công của action trả bài, tóm tắt, nhãn thời gian và số ảnh dọn; phân biệt `renamed`, `deleted`, `table_missing`, `error`. Kiểm tra `revalidatePath` và trạng thái UI sau ghi. `mapSlideRowToMass` ưu tiên `slide_padding`, dự phòng `custom_theme.slidePadding`; truy vấn danh sách có lựa chọn cột cũ. Không bỏ đường đọc cũ khi chưa có kế hoạch chuyển đổi.
4. `duplicateMassSlide` khác `duplicateSection` và nhân đôi trang. Kiểm tra đường dẫn ảnh mới, `cleanupClonedImages` khi lỗi, `collectPathsReferencedElsewhere` trước dọn. Xóa mẫu, bỏ một mục trong nháp và xóa tệp gốc không đồng nghĩa.

## 5. Trình chiếu và PowerPoint là hai đầu ra

`buildPresentationDeck` làm phẳng preview, ghi `globalIndex`, `slideIndexInSection`, `startIndex` và theme. `findGlobalSlideIndex` chuyển vị trí đang sửa sang vị trí chiếu. `FullscreenPlayer` dùng một màn hình. `PresenterConsole` điều phối `AudienceWindow` qua BroadcastChannel và thông điệp cửa sổ; đối chiếu `sessionId`. `PresentationSlideStage` dùng để vẽ. Khi đổi giao thức phải đổi cả hai đầu và union `PresentationMessage`.

| Thông điệp | Ý nghĩa |
| --- | --- |
| `AUDIENCE_READY` → `SYNC_DECK` | Cửa sổ sẵn sàng; gửi cả bộ trang và vị trí. |
| `SET_STATE` | Cập nhật chỉ số trang hiện tại. |
| `REQUEST_NAV` | Yêu cầu di chuyển theo delta. |
| `AUDIENCE_CLOSED`, `END_SESSION` | Phân biệt cửa sổ đóng với kết thúc phiên. |

`handleExportPptx` → `inlinePendingImagesForExport` (ảnh chưa lưu) → `buildExportPptxPayload` (gom tài nguyên) → `POST /api/export-pptx` → `hydrateExportPptxPayload` → `generateMassPptxBuffer` → tệp đính kèm. `lib/export-pptx.ts` xử lý nền, ảnh và sửa thuộc tính đoạn XML trùng. Xuất không đồng nghĩa lưu. Mở tệp thật để kiểm tra phông, lề, dấu, nền, thứ tự và cảnh báo sửa tệp; HTTP 200 chưa đủ.

## 6. Khi thay đổi hợp đồng

Thêm loại mục: union → tạo/chọn/sửa trong hai studio → chuẩn hóa lưu và payload → đếm, bìa, duyệt media → biên dịch preview → deck → kiểm tra kind trong API và bộ xuất → schema nếu cần → thử bài cũ. Thêm trường hồ sơ: kiểu và truy vấn → action và kiểm tra → SQL/quyền → UI/SSR và dữ liệu mặc định. Ghi quyết định, phương án thay thế nếu quan trọng và tác động ngược vào nhật ký.