# Quy chuẩn UI & Component dùng chung — PPTMass

Tài liệu này là **quy ước bắt buộc** cho mọi thành viên và AI agent khi thêm mới hoặc chỉnh sửa giao diện trong kho mã PPTMass. Mục tiêu là giữ toàn bộ ứng dụng đồng bộ về thẩm mỹ, trải nghiệm người dùng và tái sử dụng đúng các component dùng chung.

---

## 1. Ngôn ngữ thiết kế cốt lõi

- **Giao diện sáng, tối giản, sạch sẽ** (tham khảo Modern SaaS: Google Drive, Notion, Linear).
- **Màu nhấn chính**: `violet-700` (hover: `violet-800`), nền phụ nhấn: `violet-50`, viền nhấn nhẹ: `violet-200/80` hoặc `violet-400`.
- **Nền & viền trung tính**:
  - Card/bảng/sidebar chính: `rounded-2xl border border-slate-200/90 bg-white shadow-2xs`.
  - Input/button phụ: `rounded-xl border border-slate-200 bg-white` (input nền nghỉ có thể dùng `bg-slate-50/70 focus:bg-white`).
  - Hạn chế `shadow` đậm, viền dày, màu sắc lòe loẹt hoặc gradient trang trí dư thừa.
- **Typography**: `Be Vietnam Pro`, tiếng Việt có dấu tự nhiên, ngắn gọn, dễ hiểu với người dùng phổ thông.
- **Focus ring**: `focus:border-violet-400 focus:ring-2 focus:ring-violet-100 outline-none`.

---

## 2. Component dùng chung BẮT BUỘC tái sử dụng

### 2.1. Dropdown — `CustomSelect` ([components/ui/custom-select.tsx](../components/ui/custom-select.tsx))

- **KHÔNG dùng thẻ `<select>` mặc định của trình duyệt** (tránh menu xanh dương mặc định của Windows/OS lệch với giao diện sáng).
- Luôn dùng `CustomSelect`:
  ```tsx
  import { CustomSelect } from "@/components/ui/custom-select";

  <CustomSelect
    id="move-target"
    value={selectedId}
    onChange={setSelectedId}
    ariaLabel="Chọn thư mục đích"
    options={[
      { value: "", label: "Thư mục gốc" },
      { value: "abc", label: "Mùa Giáng Sinh", badge: <Globe className="size-3.5 text-violet-600" /> },
    ]}
  />
  ```
- **Lưu ý quan trọng khi đặt trong Modal**:
  - Không đặt `overflow-hidden` lên khung container ngoài của modal có chứa `CustomSelect`, tránh menu thả xuống bị cắt ở mép dưới. Thay vào đó dùng `rounded-t-2xl` cho header và `rounded-b-2xl` cho footer của modal.
- Hỗ trợ sẵn: phím `ArrowDown` / `ArrowUp` / `Enter` / `Escape`, click ra ngoài để đóng, `icon`, `badge`, `description`, `align="left" | "right"`.

### 2.2. Trình xem PDF — `PdfPreviewFrame` ([components/pdf-preview-frame.tsx](../components/pdf-preview-frame.tsx))

- **KHÔNG dùng `<iframe>` thô trỏ tới `/api/download-song-pdf?inline=1`** (sẽ lộ viền đen `#323639` / thanh cuộn tối của Chrome PDF viewer và bị IDM bắt link tải xuống).
- Luôn dùng `PdfPreviewFrame`:
  - Với PDF bài hát từ server (`/api/download-song-pdf?id=<id>`): component tự dùng API `/api/song-pdf-pages` (render PNG sắc nét phía server bằng `mupdf`) với nền sáng, chuyển trang `< 1 / N >`, phóng to/thu nhỏ, xoay 90° và Lightbox toàn màn hình.
  - Với nút **Mở lớn** bên ngoài viewer: dùng controlled prop `fullscreen` và `onFullscreenChange` để mở Lightbox nội bộ trong app. **KHÔNG** dùng `<a href="...inline=1" target="_blank">`.
  - Với tệp `blob:` cục bộ (vừa chọn ở form tạo/sửa chưa upload): component tự fallback sang `<iframe>`.
- Nút **Tải về** (chỉ khi người dùng chủ động muốn lưu tệp gốc): dùng `/api/download-song-pdf?id=<id>` (không có `inline=1`).

---

## 3. Bố cục chuẩn cho trang thư viện & quản lý

Áp dụng đồng bộ giữa **Thư viện hình ảnh** (`components/image-storage.tsx`) và **Thư viện bài hát** (`components/song-library.tsx`):

1. **Container**: `mx-auto max-w-[1440px] px-4 py-6 sm:px-6 lg:px-8`.
2. **Page Header**:
   - Link `← Quay lại trang chủ` (`ArrowLeft`, `text-xs font-medium text-slate-500 hover:text-slate-900`).
   - Icon badge vuông bo góc: `size-9 rounded-xl bg-violet-50 text-violet-700`.
   - `<h1>` (`text-2xl font-extrabold tracking-tight text-slate-900`) + mô tả ngắn (`text-sm text-slate-500`).
   - Nhóm nút hành động chính nằm bên phải (`h-10 rounded-xl bg-violet-700 text-xs font-bold text-white`).
3. **Split Workspace 2 cột nền trắng** (`flex items-start gap-5`):
   - **Sidebar danh mục**: `hidden w-56 shrink-0 lg:block`, sticky card trắng `rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-2xs`. Dạng **drawer** trên mobile. Không cần nút thu nhỏ sidebar.
   - **Vùng nội dung chính**: `min-w-0 flex-1 space-y-5 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs sm:p-5`.
4. **Toolbar gọn (Progressive Disclosure)**:
   - Dòng 1: Tiêu đề khu vực / breadcrumb + số lượng kết quả.
   - Dòng 2: Ô tìm kiếm ưu tiên (có nút xóa nhanh `X`) + nút Popover **Bộ lọc** + `CustomSelect` **Sắp xếp** + nút chuyển **Lưới / Danh sách**.
   - Dòng 3 (chỉ hiện khi có lọc): các **filter chip** kèm nút xóa từng chip / *Xóa tất cả*.
5. **Xem chi tiết (Preview)**:
   - Desktop: Side-panel trượt bên phải (`flex justify-end`).
   - Mobile: Fullscreen.
   - Hỗ trợ `Escape` để đóng và mũi tên `←` / `→` để chuyển mục trước/sau khi có nhiều kết quả.

---

## 4. Quy chuẩn Card, Khoảng đệm & Biểu tượng trạng thái

- **Thẻ hình ảnh**:
  - Khung ảnh khóa cứng tỉ lệ **`aspect-[4/3] w-full shrink-0 border-b border-slate-100 bg-white`**.
  - Nút ảnh bên trong đặt `absolute inset-0 overflow-hidden bg-white`, thẻ `<img>` dùng `object-contain` để ảnh dọc/ngang đều hiển thị đầy đủ, không cắt chi tiết và không kéo giãn chiều cao card.
  - Không đặt `overflow-hidden` ở khung ngoài thumbnail để menu `...` thả xuống không bị cắt góc. Khi mở menu, nâng `z-30` cho thẻ đó.
- **Thẻ văn bản (bài hát, slide nhỏ...)**:
  - Dùng `flex flex-col gap-3.5 p-4 sm:p-5` để tiêu đề, tag và đường kẻ ngang `border-t` luôn có khoảng thở tối thiểu, không dính sát vào nhau.
- **Trạng thái Công khai / Riêng tư trên card**:
  - Chỉ hiển thị biểu tượng **`<Globe />`** (tooltip / `aria-label="Công khai"`) hoặc **`<Lock />`** (`aria-label="Riêng tư"`), không lặp lại chữ dài `"Công khai"` trên từng card.
- **Preview slide nhỏ (`PresentationSlideStage`)**:
  - Khi `fillViewport = false`: luôn dùng nền trắng `bg-white` để không lộ viền đen 1px do làm tròn subpixel khi scale. Chỉ giữ `bg-black` khi `fillViewport = true` (trình chiếu toàn màn hình).

---

## 5. Checklist trước khi bàn giao sửa UI

- [ ] Không còn thẻ `<select>` mặc định của trình duyệt trong phần mã vừa sửa.
- [ ] Không còn `<iframe>` PDF thô hoặc link `<a href="...download-song-pdf...inline=1" target="_blank">`.
- [ ] Modal chứa `CustomSelect` không có `overflow-hidden` cắt mất menu thả xuống.
- [ ] Card ảnh khóa cứng tỉ lệ `aspect-[4/3]`, nền trắng `bg-white`, menu `...` không bị cắt.
- [ ] Chạy `npx tsc --noEmit`, `npm run lint` (và `node --test tests\*.test.mjs` nếu có đụng logic).
