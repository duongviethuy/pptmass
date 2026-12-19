<div align="center">

# PPTMass

**Soạn, quản lý và trình chiếu bài Thánh lễ hiện đại — tất cả trong một nơi.**

Xây dựng với **Next.js 16**, **React 19**, **Supabase**, **Cloudflare R2** và **MuPDF**.  
Tối ưu cho tốc độ chuẩn bị bài lễ, trải nghiệm trình chiếu mượt mà và xuất thẳng sang PowerPoint (`.pptx`).

</div>

---

## Tính năng nổi bật

- **Trình soạn bài trình chiếu trực quan (`/editor`)**
  - Sắp xếp các mục (*sections*), chèn bài hát, văn bản tự nhập, hình ảnh và slide nhỏ đã lưu bằng kéo thả.
  - Hỗ trợ tỉ lệ **16:9** và **4:3**, tùy chỉnh phông chữ, cỡ chữ, căn lề, màu sắc, ảnh nền và chủ đề giao diện.
  - Tự động lưu ảnh tải lên từ slide vào thư mục mặc định **`Ảnh tải lên`** của người dùng.
  - Xuất trực tiếp ra tệp **PowerPoint (`.pptx`)** đúng tỉ lệ và định dạng.

- **Trình chiếu trực tiếp (`/present`)**
  - Hiển thị sắc nét 1:1 theo chuẩn slide PowerPoint, hỗ trợ chế độ toàn màn hình và điều khiển mượt mà.

- **Thư viện bài hát & bản nhạc PDF (`/songs`)**
  - Quản lý bài hát **của tôi**, **công khai** và **riêng tư**, lọc nhanh theo phân loại phụng vụ và tìm kiếm toàn văn theo tên bài, tác giả, lời ca.
  - **Trình xem PDF tích hợp sắc nét**: render từng trang bằng `mupdf` phía server trên nền sáng (không dính viền đen/scrollbar mặc định của trình duyệt và tránh bị IDM chặn), hỗ trợ chuyển trang, phóng to/thu nhỏ (`60%–220%`), xoay `90°` và xem toàn màn hình (Lightbox).
  - Hỗ trợ nhập bài hát từ PowerPoint (`.pptx`) và trích xuất lời từ PDF (tùy chọn với Cloudflare Workers AI).
  - Xóa an toàn: nếu bài hát có PDF đính kèm, cho phép **tải bản nhạc về máy trước khi xóa** hoặc xóa vĩnh viễn cả hai.

- **Kho ảnh kiểu Google Drive (`/images`)**
  - Duyệt trực quan theo **thư mục đa cấp** + **hình ảnh** với 2 không gian rõ ràng (*Kho của tôi* / *Kho công khai*) và truy cập nhanh (*Gần đây*, *Yêu thích*).
  - **Kế thừa phân quyền tự động**: thư mục **Công khai** thì toàn bộ thư mục con và ảnh bên trong đều công khai (và ngược lại). Chỉ **Admin / Moderator** được phép chia sẻ công khai.
  - Kéo thả ảnh vào thư mục, kéo thả thư mục đa cấp, tải lên nhiều ảnh cùng lúc kèm xem trước thumbnail & tiến trình, chọn nhiều qua checkbox kèm thanh thao tác hàng loạt.
  - Khung ảnh khóa cứng tỉ lệ `4:3` nền trắng với `object-contain` để mọi ảnh ngang/dọc đều hiển thị đầy đủ, cân đối.

- **Slide nhỏ đã lưu (`/sections`)**
  - Lưu trữ các cụm slide thường dùng để chèn lại nhanh vào mọi bài trình chiếu.

- **Phân quyền & Trung tâm quản trị (`/admin`)**
  - Hỗ trợ 3 vai trò: `member`, `moderator`, `admin` kết hợp xác thực **Supabase Auth** và **RLS**.
  - Quản lý tài khoản (modal chi tiết), đổi vai trò, tạm khóa/xóa người dùng và kiểm duyệt nội dung công khai.

---

## Công nghệ sử dụng

| Tầng | Công nghệ |
| --- | --- |
| Framework & UI | Next.js 16 (App Router), React 19, TypeScript (strict), Tailwind CSS v4, Lucide Icons |
| Cơ sở dữ liệu & Auth | Supabase (PostgreSQL + RLS + SSR Auth) |
| Lưu trữ tệp | Cloudflare R2 (chữ ký AWS SigV4, tự dự phòng Supabase Storage nếu thiếu cấu hình) |
| Xử lý PDF & ảnh | `mupdf`, `pdf-lib`, `sharp` |
| Xuất PowerPoint | `pptxgenjs` |
| Kéo thả | `@dnd-kit/core`, `@dnd-kit/sortable` |
| AI trích xuất PDF | Cloudflare Workers AI *(tùy chọn)* |

---

## Bắt đầu nhanh

### 1. Yêu cầu môi trường

- **Node.js** `>= 20` (khuyến nghị Node 20/22 LTS để chạy được `node --test`)
- **npm** đi kèm Node.js
- Một dự án **Supabase** đã cấu hình schema trong thư mục `supabase/`

### 2. Cài đặt dependency

```bash
npm install
```

### 3. Cấu hình biến môi trường

Sao chép `.env.example` thành `.env.local` và điền các giá trị của bạn (**không** commit `.env.local`):

```bash
cp .env.example .env.local
```

Trên Windows PowerShell:

```powershell
Copy-Item .env.example .env.local
```

Các biến môi trường được hỗ trợ (xem chi tiết chú thích trong [.env.example](.env.example)):

- **Supabase (bắt buộc):**
  - `NEXT_PUBLIC_SUPABASE_URL`
  - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
  - `SUPABASE_SERVICE_ROLE_KEY` *(tùy chọn — chỉ dùng server cho tác vụ quản trị; có thể thay bằng `SUPABASE_SECRET_KEY`)*
- **Ứng dụng:**
  - `NEXT_PUBLIC_SITE_URL` *(khuyến nghị khi deploy, phục vụ callback đăng nhập)*
  - `ALLOWED_DEV_ORIGINS` *(tùy chọn — origin cho phép khi dev qua LAN/tunnel)*
- **Cloudflare R2 (tùy chọn — dự phòng Supabase Storage nếu bỏ trống):**
  - `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET_NAME`
  - `R2_PUBLIC_BASE_URL` *(tùy chọn — tương thích URL ảnh công khai cũ)*
- **Cloudflare Workers AI (tùy chọn — phân tích PDF bài hát):**
  - `CLOUDFLARE_AI_API_TOKEN`
  - `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_AI_VISION_MODEL`, `CLOUDFLARE_AI_TEXT_MODEL`

### 4. Chạy môi trường phát triển

```bash
npm run dev
```

Mở [http://localhost:3000](http://localhost:3000) trên trình duyệt.

---

## Kiểm tra & Build

```bash
# Kiểm tra kiểu TypeScript
npx tsc --noEmit

# Kiểm tra lint
npm run lint

# Chạy bộ unit test
node --test tests/*.test.mjs

# Build production
npm run build

# Chạy bản production sau khi build
npm run start
```

> Trên Windows PowerShell 5.1, dùng `node --test tests\*.test.mjs`.

---

## Cấu trúc thư mục chính

```text
pptmass/
├── app/                      # Next.js App Router (pages, server actions, API routes)
│   ├── api/                  # Upload/proxy ảnh, render trang PDF, tải PDF, kho ảnh & thư mục
│   ├── editor/               # Trình soạn thảo slide
│   ├── images/               # Kho hình ảnh & thư mục kiểu Google Drive
│   ├── present/              # Chế độ trình chiếu
│   ├── sections/             # Slide nhỏ đã lưu
│   ├── slides/               # Danh sách bài trình chiếu đã lưu
│   ├── songs/                # Thư viện bài hát, tạo/sửa bài hát
│   └── admin/                # Trung tâm quản trị & kiểm duyệt
├── components/
│   ├── editor/               # Các panel & modal của trình soạn slide
│   ├── image-library/        # Sidebar, toolbar, lưới ảnh/thư mục, preview drawer, upload dialog
│   ├── presentation/         # Khung hiển thị & điều khiển trình chiếu
│   ├── ui/                   # Component dùng chung (CustomSelect, ...)
│   ├── pdf-preview-frame.tsx # Trình xem PDF nội bộ dùng MuPDF
│   └── song-library.tsx      # Giao diện Thư viện bài hát
├── lib/                      # Tiện ích, Supabase helpers, R2 SigV4, MuPDF, xuất PPTX
├── supabase/                 # Migrations SQL
├── tests/                    # Unit test chạy bằng Node test runner
└── docs/                     # Tài liệu kiến trúc, bảo mật & quy chuẩn UI
```

---

## Tài liệu liên quan

- [docs/ui-guidelines.md](docs/ui-guidelines.md) — Quy chuẩn giao diện sáng tối giản & component dùng chung bắt buộc (`CustomSelect`, `PdfPreviewFrame`, layout chuẩn, card ảnh `4:3`).
- [docs/architecture.md](docs/architecture.md) — Tổng quan kiến trúc hệ thống.
- [docs/security-audit.md](docs/security-audit.md) — Rà soát bảo mật.
- [docs/known-issues.md](docs/known-issues.md) — Các vấn đề đã biết.
- [AGENTS.md](AGENTS.md) — Quy ước bắt buộc cho AI agent khi làm việc trong kho mã này.

---

## Lưu ý bảo mật & triển khai

- Giữ nguyên xác thực, kiểm tra quyền sở hữu và **RLS** ở phía server; **không** đưa logic phân quyền về client.
- Không commit `.env.local`, service role key hoặc API token lên Git.
- Không coi việc ghi database và ghi kho tệp (R2/Storage) là một giao dịch nguyên tử; luôn xử lý an toàn khi một bước lỗi.
- Khi thay đổi schema trên Supabase, hãy đồng bộ migration SQL, kiểu TypeScript và kiểm tra tương thích với dữ liệu cũ trước khi triển khai.
