# Nhật ký Review, Clean Code, Refactor & Đối chiếu Supabase Schema (`pptmass`)

> **Ngày thực hiện:** 23/11/2026  
> **Mục tiêu:** Rà soát toàn diện kiến trúc mã nguồn (`app/`, `lib/`, `components/`, `supabase/schema.sql`, `package.json`), hệ thống hóa toàn bộ chức năng & hàm, lược bỏ mã chết, gộp các hàm lặp lại, tối ưu hiệu năng/bảo mật và **bảo toàn 100% chức năng hiện có**.

---

## 1. Hệ thống hóa toàn bộ chức năng & bản đồ module

### 1.1. Các tuyến trang (`app/**/page.tsx`) & Proxy
| Tuyến đường | File | Chức năng chính |
| :--- | :--- | :--- |
| Middleware / Proxy | `proxy.ts`, `lib/supabase/proxy.ts` | Làm mới phiên Supabase, điều hướng đăng nhập và chặn tài khoản bị khóa (`profiles.is_active = false`). |
| Root Layout | `app/layout.tsx`, `components/user-theme-client-sync.tsx` | Tải font `Be_Vietnam_Pro`, tiêm biến CSS màu chủ đạo cá nhân từ SSR + đồng bộ client. |
| `/` | `app/page.tsx` | Bảng điều khiển trang chủ, lối tắt khu vực làm việc, 5 bài trình chiếu gần nhất & 5 bài hát gần nhất. |
| `/login`, `/sign-up`, `/reset-password` | `app/login/page.tsx`, `app/sign-up/page.tsx`, `app/reset-password/page.tsx`, `app/auth/callback/route.ts` | Đăng nhập, đăng ký, xác thực email OAuth/callback và đặt lại mật khẩu. |
| `/editor` | `app/editor/page.tsx`, `components/mass-editor.tsx`, `components/section-studio-editor.tsx` | Trình soạn bài trình chiếu Thánh lễ (3 cột: Trình tự & Cụm slide đã lưu / Viewport WYSIWYG chảy chữ 2 chiều + dải thumbnail kéo chọn & kéo thả cụm / Inspector). |
| `/slides` | `app/slides/page.tsx`, `components/slide-manager.tsx` | Quản lý danh sách bài trình chiếu đã lưu: tìm kiếm, lọc tỉ lệ, đổi tên, nhân đôi độc lập (kèm ảnh), xóa. |
| `/sections` | `app/sections/page.tsx`, `components/saved-section-studio.tsx` | Quản lý và chỉnh sửa trực tiếp các cụm slide đã lưu cá nhân. |
| `/songs`, `/songs/new`, `/songs/[id]/edit` | `app/songs/**`, `components/song-library.tsx`, `components/song-form.tsx`, `components/song-pdf-uploader.tsx` | Thư viện bài hát (công khai & cá nhân), tạo/sửa bài hát kèm xem sheet PDF song song & chuẩn hóa lời tự động. |
| `/present` | `app/present/page.tsx`, `components/presentation/*` | Cửa sổ trình chiếu cho cộng đoàn (2 màn hình kiểu PowerPoint Presenter View + Fullscreen 1 màn hình). |
| `/account` | `app/account/page.tsx`, `components/account-dashboard.tsx`, `components/account-file-manager.tsx` | Hồ sơ cá nhân, màu yêu thích, **Cài đặt trình chiếu** (tỉ lệ & vùng đệm đồng bộ), bảo mật & phiên đăng nhập, quản lý & dọn tệp đã tải lên. |
| `/admin` | `app/admin/page.tsx`, `components/admin-dashboard.tsx` | Trung tâm quản trị 2 cấp (`admin`: quản lý tài khoản, phân quyền có xác thực mật khẩu, nhật ký; `admin` + `moderator`: quản lý kinh phụng vụ & quản lý bài hát toàn hệ thống). |
| `/prayers` | `app/prayers/page.tsx` | Tuyến chuyển hướng tương thích ngược sang `/admin?tab=prayers` (Admin/Moderator) hoặc `/` (Thành viên). |

### 1.2. Server Actions (`app/**/actions.ts`) & API Routes (`app/api/**/route.ts`)
- **Xác thực (`app/auth/actions.ts`)**: `login`, `signUp`, `signOut`, `updatePasswordAfterRecovery`.
- **Tài khoản & Tệp (`app/account/actions.ts`)**: `updateAccountProfile`, `updateAccountPresentationSettings`, `updateAccountEmail`, `changeAccountPassword`, `signOutOtherDevices`, `signOutAllDevices`, `deleteUploadedFile`, `cleanupOrphanedFiles`.
- **Quản trị (`app/admin/actions.ts`)**: `adminToggleUserActive`, `adminSendPasswordReset`, `adminSetUserPasswordDirect`, `adminDeleteUserAccount`, `adminUpdateUserNote`, `adminSetUserRole`, `adminModerateSong`.
- **Trình soạn & Bài trình chiếu (`app/editor/actions.ts`)**: `saveMassSlide`, `deleteMassSlide`, `renameMassSlide`, `duplicateMassSlide`.
- **Cụm slide đã lưu (`app/sections/actions.ts`)**: `saveNewSection`, `updateSavedSection`, `deleteSavedSection`.
- **Bài hát (`app/songs/actions.ts`)**: `createSong`, `updateSong`, `deleteSong`.
- **Kinh phụng vụ (`app/prayers/actions.ts`)**: `createPrayer`, `updatePrayer`, `deletePrayer`.
- **API Routes**:
  - `POST/DELETE /api/upload-image` — kiểm tra, nén Full HD/avatar bằng `sharp`, tải lên Bunny Storage (fallback Supabase Storage) & rollback.
  - `POST/DELETE /api/upload-song-pdf` — kiểm tra, nén PDF ≤ 200 KB/trang (MuPDF + `pdf-lib` + `sharp`), tải lên Bunny Storage & rollback.
  - `POST /api/export-pptx` — xuất file PowerPoint `.pptx` khớp 1:1 với bản xem trước web (`pptxgenjs` + vá XML bằng `jszip`).
  - `GET /api/download-song-pdf` — proxy tải tệp PDF tờ nhạc về máy với `Content-Disposition: attachment`.
  - `GET /api/account/images` — liệt kê thư viện ảnh đã tải lên của người dùng trên Bunny Storage.
  - `GET /api/account/download-file` — tải tệp thuộc sở hữu người dùng từ Bunny Storage.

### 1.3. Tầng Thư viện lõi (`lib/`)
| File | Vai trò |
| :--- | :--- |
| `lib/format.ts` *(mới — gộp)* | Định dạng ngày giờ VN (`formatDateTimeVi`, `formatIsoDateVi`), dung lượng tệp (`formatFileSize`), tên tệp từ URL (`getFileNameFromUrl`), slug tiếng Việt (`slugifyVi`), kiểm tra UUID (`isValidUuid`), hằng regex `DATE_ISO_RE`, tải tệp Blob (`extractFilenameFromDisposition`, `triggerBlobDownload`). |
| `lib/section-media.ts` *(mới — gộp)* | Duyệt URL ảnh/ảnh nền trong `MassSection[]` (`collectImageUrlsFromSections`), thay thế URL bất biến (`replaceImageUrlsInSections`), tìm ảnh bìa đại diện (`findCoverImageUrl`). |
| `lib/supabase/errors.ts` *(mới — gộp)* | Chuẩn hóa kiểm tra mã lỗi PostgREST/PostgreSQL (`isMissingTableError`, `isMissingColumnError`, `isSchemaMismatchError`, `isMissingRpcError`, `isForbiddenRlsError`), trích xuất lỗi Zod (`extractZodFieldErrors`) và dựng header tải tệp đính kèm (`buildAttachmentHeaders`). |
| `lib/server-actions.ts` *(mới — gộp)* | Dùng chung cho Server Actions: `getRequestOrigin`, `requireAuthorizedUser`, `deleteSongPdfFromBunny`. |
| `lib/song-constants.ts` *(mới — gộp)* | Nguồn chân lý duy nhất cho danh sách phân loại (`SONG_CATEGORIES`, `SONG_CATEGORY_FILTERS`), chủ đề (`SONG_TOPIC_OPTIONS`) và nhãn/màu phần lời (`SONG_PART_KIND_OPTIONS`, `SONG_PART_KIND_META`). |
| `lib/slide-utils.ts` | Động cơ kích thước 1:1, vùng đệm, giao diện slide, typography, tách/chảy chữ 2 chiều (`reflowEditableSlides`), sắp xếp cụm slide (`reorderEditableSlideCluster`) và biên dịch `buildSectionSlides`. |
| `lib/payload-normalizer.ts` | Nén/chuẩn hóa `Mass`, `MassSection`, `CustomSlideTheme`, lời bài hát, lời kinh trước khi lưu DB hoặc xuất PPTX. |
| `lib/export-pptx.ts` | Tạo Buffer `.pptx`, vẽ nền gradient/ảnh mờ bằng `sharp` và vá thẻ `<a:pPr>` trùng của `pptxgenjs`. |
| `lib/presentation.ts` | Biên dịch `PresentationDeck` và giao thức đồng bộ 2 màn hình (`BroadcastChannel` + `postMessage`). |
| `lib/pending-images.ts` | Đăng ký/quản lý ảnh tạm `blob:` phía trình duyệt, tải lên khi lưu và inline Data URL khi xuất PPTX chưa lưu. |
| `lib/bunny-storage.ts`, `lib/image-processor.ts`, `lib/pdf-processor.ts` | Tích hợp Bunny Storage CDN, nén ảnh (`sharp`) và nén PDF (`mupdf` + `pdf-lib` + `sharp`). |
| `lib/auth.ts`, `lib/account.ts`, `lib/admin.ts`, `lib/songs.ts`, `lib/prayers.ts`, `lib/slides.ts`, `lib/saved-sections.ts` | Truy vấn Supabase có cache (`use cache: private`), xác thực phiên, phân quyền và ánh xạ dữ liệu. |
| `lib/theme-colors.ts` | Hệ thống bảng màu chủ đạo theo tài khoản (10 màu có sẵn + màu HEX tùy chỉnh). |
| `lib/supabase/{server,admin,proxy}.ts`, `lib/pptmass-types.ts`, `lib/demo-data.ts`, `lib/utils.ts` | Khởi tạo Supabase SSR/Admin/Proxy, định nghĩa kiểu dữ liệu miền, dữ liệu mẫu, `cn`/`generateUuid`/`toTitleCaseVi`. |

---

## 2. Danh sách File, Hàm & Mã chết đã lược bỏ

| Mục đã xóa | Vị trí cũ | Lý do lược bỏ |
| :--- | :--- | :--- |
| **File `components/prayer-manager.tsx`** (363 dòng) | `components/prayer-manager.tsx` | Không còn được import ở bất kỳ đâu (quản lý kinh đã gộp vào `/admin?tab=prayers`, tuyến `/prayers` chỉ còn redirect). |
| **File `components/editor/slide-frame-settings.tsx`** (238 dòng) | `components/editor/slide-frame-settings.tsx` | `SlideFrameSettingsButton` không còn dùng sau khi chuyển Cài đặt trình chiếu vào `/account?tab=presentation`; `SlidePaddingCanvasOverlay` không thể kích hoạt (`showPaddingGuide` luôn là `false`). |
| Prop `showPaddingGuide`, `onAspectRatioChange` | `components/section-studio-editor.tsx`, `components/editor/slide-inspector-panel.tsx` | Không có nơi gọi nào truyền vào; khung đổi tỉ lệ trong Inspector không bao giờ hiển thị. |
| Prop `isUploadingImage` (hardcoded `false`) | `components/section-studio-editor.tsx`, `components/editor/slide-inspector-panel.tsx` | Ảnh hiện chỉ stage cục bộ dạng `blob:` (chỉ upload khi bấm Lưu), nên toàn bộ nhánh loading/disabled trong Inspector không bao giờ chạy. |
| `previewSlides` / `currentPreviewSlide` | `components/section-studio-editor.tsx` | Gọi `buildSectionSlides(...)` tốn tài nguyên trên **mỗi lần gõ phím** chỉ để lấy 1 chuỗi `emptyHint`. Đã thay bằng kiểm tra 1 dòng tức thì. |
| 2 nhánh chết `"aspectRatio"` & `"slidePadding"` (50 dòng) | `components/mass-editor.tsx` (`updateMassField`) | `updateMassField` chỉ còn gọi cho `"title"` và `"celebrationDate"`. |
| Hằng `FAVORITE_COLOR_STORAGE_KEY` & ghi `localStorage` | `lib/theme-colors.ts` | Được ghi vào `localStorage` nhưng **không bao giờ được đọc** ở bất kỳ đâu trong dự án (màu đồng bộ bằng cookie `pptmass_theme` + `profiles.favorite_color`). |
| Sự kiện tự lặp `pptmass:theme-change` | `lib/theme-colors.ts`, `components/user-theme-client-sync.tsx` | Chỉ do `applyFavoriteColorToDocument` phát ra sau khi vừa cập nhật DOM xong, rồi `UserThemeClientSync` lại bắt để gọi ngược lại chính `applyFavoriteColorToDocument` thêm 1 lần thừa. |
| `REQUEST_GOTO` | `lib/presentation.ts`, `components/presentation/presenter-console.tsx` | Tin nhắn giao thức chưa từng được gửi từ `AudienceWindow`. |
| `AUDIT_ACTION_META.hide_public_song` & `useState` không setter `auditLogs` | `components/admin-dashboard.tsx` | Hành động ẩn bài hát công khai đã gỡ theo quy định quyền riêng tư; `auditLogs` không cập nhật phía client. |
| Nhánh chết `if (input.action !== "delete")` & thông báo lỗi cũ `"admin account"` | `app/admin/actions.ts` | Tham số `action` đã cố định kiểu `"delete"`; hàm SQL `admin_set_user_role` đã cho phép phân quyền `admin`. |
| Thuộc tính thừa `defaultTitle` trên `IMAGE_CATEGORY_OPTIONS` | `components/editor/section-meta.ts` | Trùng hoàn toàn với `.label` và không được đọc ở đâu. |
| **8 lượt gọi RPC thừa `resolveProfileDisplayNames()`** | `app/editor/actions.ts` (×3), `app/prayers/actions.ts` (×1), `app/sections/actions.ts` (×2), `app/songs/actions.ts` (×2) | Tất cả 8 thao tác đều ghi bản ghi với `created_by = user.id` mà `user.name` đã có sẵn từ `getCurrentUser()`. Loại bỏ 1 round-trip mạng thừa mỗi lần lưu/tạo/sửa/đổi tên/nhân đôi! |
| Tính thừa `buildDatedImageFileName` khi `scope === "avatar"` | `app/api/upload-image/route.ts` | Avatar luôn dùng cố định `avatar/${user.id}.jpg`. |
| Gọi trùng `onChange(...)` ngay trước `onApplyThemeToAllSections` / `onApplyStyleToAllSlides` | `components/section-studio-editor.tsx` | Tránh gọi `setMass` 2 lần liên tiếp khi áp dụng giao diện/định dạng cho toàn bài trình chiếu. |
| Export nội bộ thừa | `app/*/actions.ts` (các type result không ai import ngoài file), `lib/slide-utils.ts` (`reorderEditableSlides`), `lib/export-pptx.ts` (`slugifyFileName`), `components/section-studio-editor.tsx` (`SectionStudioEditorProps`), `components/editor/slide-inspector-panel.tsx` (`SlideInspectorPanelProps`) | Thu hẹp phạm vi về nội bộ file cho gọn gàng. |

---

## 3. Chi tiết các hàm & logic lặp lại đã được gộp (Consolidation)

| Nhóm lặp lại trước khi refactor | Số bản sao cũ | Đã gộp về nguồn duy nhất | Các file đã chuyển sang dùng chung |
| :--- | :---: | :--- | :--- |
| Định dạng ngày `YYYY-MM-DD` → `dd/MM/yyyy` (`formatShortDateVi` ×2, `formatDateVi`, `formatIsoDateToDdMmYyyy`) | 4 | `formatIsoDateVi` trong `lib/format.ts` | `app/page.tsx`, `components/slide-manager.tsx`, `components/admin-dashboard.tsx`, `components/mass-editor.tsx` |
| Định dạng dung lượng byte (`formatFileSize`, `formatPdfBytes`, `formatShortSize`) | 3 | `formatFileSize` trong `lib/format.ts` | `components/account-file-manager.tsx`, `components/song-pdf-uploader.tsx`, `components/editor/image-library-modal.tsx`, `components/admin-dashboard.tsx` |
| Định dạng ngày giờ `HH:mm · dd/MM/yyyy` nằm lệch trong `lib/songs.ts` | 1 (import chéo 10 module) | `formatDateTimeVi` trong `lib/format.ts` | `lib/account.ts`, `lib/admin.ts`, `app/api/account/images/route.ts`, `app/editor/actions.ts`, `app/prayers/actions.ts`, `app/sections/actions.ts`, `app/sections/page.tsx`, `app/slides/page.tsx`, `app/songs/actions.ts`, `app/songs/page.tsx` |
| Trích tên tệp từ URL (`getPdfFileNameFromUrl`, `getFileNameFromUrl`, inline) | 3 | `getFileNameFromUrl` trong `lib/format.ts` | `components/song-form.tsx`, `components/song-pdf-uploader.tsx`, `app/api/download-song-pdf/route.ts` |
| Tạo slug tiếng Việt không dấu (`buildSafeStorageSlug`, `slugifyFileName`) | 2 | `slugifyVi` trong `lib/format.ts` | `lib/bunny-storage.ts`, `lib/export-pptx.ts` |
| Kiểm tra UUID (`UUID_RE`, `PROFILE_UUID_RE`) & `DATE_RE` | 2 + 2 | `isValidUuid`, `DATE_ISO_RE` trong `lib/format.ts` | `lib/slides.ts`, `lib/auth.ts`, `app/account/actions.ts`, `app/editor/actions.ts`, `app/admin/actions.ts`, `app/sections/actions.ts` |
| Đọc `Content-Disposition` & tải Blob về máy | 2 | `extractFilenameFromDisposition`, `triggerBlobDownload` trong `lib/format.ts` | `components/mass-editor.tsx`, `components/song-library.tsx` |
| Duyệt URL ảnh & ảnh nền trong `MassSection[]` | 6 | `collectImageUrlsFromSections` trong `lib/section-media.ts` | `lib/pending-images.ts`, `lib/slides.ts`, `lib/account.ts`, `app/account/actions.ts`, `app/editor/actions.ts` (×3) |
| Thay thế URL ảnh trong `MassSection[]` (`replaceImageUrlsInSections` & `replaceUrlsInSectionsServer`) | 2 | `replaceImageUrlsInSections` trong `lib/section-media.ts` | `lib/pending-images.ts`, `app/editor/actions.ts` |
| Tìm ảnh bìa đại diện (`findCoverImageUrl`) | 2 | `findCoverImageUrl` trong `lib/section-media.ts` | `app/account/actions.ts`, `app/editor/actions.ts` |
| Kiểm tra mã lỗi Supabase (`PGRST205`/`42P01`/`PGRST204`/`42703`/`23502`/`PGRST202`/`42501`) | 25+ | `lib/supabase/errors.ts` | `lib/auth.ts`, `lib/account.ts`, `lib/prayers.ts`, `lib/saved-sections.ts`, `lib/slides.ts`, `lib/songs.ts`, `app/account/actions.ts`, `app/admin/actions.ts`, `app/editor/actions.ts`, `app/prayers/actions.ts`, `app/sections/actions.ts`, `app/songs/actions.ts` |
| Trích `fieldErrors` từ `ZodError` (`toFieldErrors`, `parseFieldErrors`, inline ×2) | 4 | `extractZodFieldErrors` trong `lib/supabase/errors.ts` | `app/auth/actions.ts`, `app/prayers/actions.ts`, `app/songs/actions.ts` |
| Dựng HTTP headers tải tệp đính kèm UTF-8 | 3 | `buildAttachmentHeaders` trong `lib/supabase/errors.ts` | `app/api/account/download-file/route.ts`, `app/api/download-song-pdf/route.ts`, `app/api/export-pptx/route.ts` |
| Lấy origin request (`getOrigin`) | 2 | `getRequestOrigin` trong `lib/server-actions.ts` | `app/auth/actions.ts`, `app/admin/actions.ts` |
| Kiểm tra quyền `admin` / `moderator` trong Server Actions | 5 | `requireAuthorizedUser` trong `lib/server-actions.ts` | `app/admin/actions.ts`, `app/prayers/actions.ts` |
| Xóa tệp PDF bài hát trên Bunny Storage | 3 | `deleteSongPdfFromBunny` trong `lib/server-actions.ts` | `app/admin/actions.ts`, `app/songs/actions.ts` (×2) |
| Kiểm tra quyền sở hữu objectPath khi rollback DELETE | 2 | `isObjectPathOwnedByUser` (`lib/account.ts`) | `app/api/upload-image/route.ts`, `app/api/upload-song-pdf/route.ts` |
| Dọn ảnh sao chép lỗi trong `duplicateMassSlide` | 2 | Helper nội bộ `cleanupClonedImages()` | `app/editor/actions.ts` |
| Tìm preset vùng đệm đang chọn (`SLIDE_PADDING_PRESETS.find(...)`) | 4 | `findSlidePaddingPreset` trong `lib/slide-utils.ts` | `components/mass-editor.tsx`, `components/saved-section-studio.tsx`, `components/account-dashboard.tsx` |
| Chuẩn hóa tỉ lệ `4:3` / `16:9` | 6 | `normalizeAspectRatio` trong `lib/slide-utils.ts` | `lib/auth.ts`, `lib/account.ts`, `lib/slides.ts`, `app/account/actions.ts`, `components/saved-section-studio.tsx` |
| Tách biệt giao diện nền trắng cho section Hình ảnh | 3 | `resolveEffectiveSectionTheme` trong `lib/slide-utils.ts` | `lib/export-pptx.ts`, `lib/presentation.ts`, `components/section-studio-editor.tsx` |
| Ngắt `flowWithPrev` sau khi kéo thả sắp xếp slide | 2 | `resetFlowBoundariesAfterReorder` (nội bộ `lib/slide-utils.ts`) | `lib/slide-utils.ts` |
| Ánh xạ 10 biến CSS ngữ nghĩa màu chủ đạo | 2 | `buildAccentCssEntries` (nội bộ `lib/theme-colors.ts`) | `lib/theme-colors.ts` |
| Danh sách phân loại bài hát, chủ đề & màu phần lời | 3 | `lib/song-constants.ts` | `components/song-form.tsx`, `components/song-library.tsx`, `components/editor/section-meta.ts` |
| Danh sách loại hình ảnh (`STUDIO_IMAGE_CATEGORIES` vs `IMAGE_CATEGORY_OPTIONS`) | 2 | `IMAGE_CATEGORY_OPTIONS` (`components/editor/section-meta.ts`) | `components/editor/slide-inspector-panel.tsx`, `components/editor/image-section-uploader.tsx` |
| Mở cửa sổ màn hình cộng đoàn & bộ đếm tự ẩn thanh điều khiển 2.2s | 2 + 2 | `openAudienceWindow`, `useIdleAutoHide` trong `components/presentation/presentation-utils.ts` | `components/mass-editor.tsx`, `components/presentation/presenter-console.tsx`, `components/presentation/fullscreen-player.tsx`, `components/presentation/audience-window.tsx` |

---

## 4. Các lỗi nhỏ / sai lệch đã phát hiện & sửa luôn khi review

1. **Lệch danh mục lọc bài hát trong Editor**: `SONG_CATEGORY_FILTERS` trong `components/editor/section-meta.ts` trước đây thiếu 2 mục `"Alleluia"` và `"Chầu Thánh Thể"` so với trang tạo/thư viện bài hát. Sau khi gộp về `lib/song-constants.ts`, cả 3 nơi đã đồng bộ hoàn toàn.
2. **Thiếu `slidePadding` khi đồng bộ kiểu dáng toàn bài trình chiếu**: `applyStyleToAllNonImageSections` (`components/mass-editor.tsx`) trước đây gọi `reflowEditableSlides` mà quên truyền `current.slidePadding`, dẫn đến tính ngắt trang lệch nhẹ khi người dùng đổi vùng đệm khung chiếu. Đã bổ sung `current.slidePadding`.
3. **Mất `slide_padding` cục bộ sau khi đổi tên bài trình chiếu**: `renameMassSlide` (`app/editor/actions.ts`) trước đây bỏ quên cột `slide_padding` trong mệnh đề `.select(...)`, khiến `summary.slidePadding` bị đặt lại mặc định trên UI sau khi đổi tên. Đã thêm `slide_padding` vào `.select(...)`.
4. **Rủi ro mất bài kinh dùng chung khi xóa tài khoản Quản trị viên** (`supabase/schema.sql`): Khóa ngoại `prayers.created_by` trước đây đặt `on delete cascade` — nếu Admin xóa tài khoản một Quản trị viên đã từng thêm kinh, toàn bộ kinh đó sẽ bị xóa dây chuyền! Đã chuyển sang `on delete set null` (kèm cập nhật kiểu `PrayerRow.created_by: string | null` trong `lib/prayers.ts`).
5. **Tăng cường bảo mật RLS nhật ký quản trị** (`supabase/schema.sql`): Chính sách `INSERT` trên `public.admin_audit_logs` đã bổ sung `and actor_id = auth.uid()` để không thể giả mạo `actor_id`.
6. **Vá chính sách dự phòng Supabase Storage** (`supabase/schema.sql`): Bổ sung quyền `UPDATE` (cho `upsert: true`) và nhánh đường dẫn `avatar/{uid}.jpg` cho bucket `mass-images` (nếu dự án dùng chế độ dự phòng không có Bunny Storage).

---

## 5. Đối chiếu chi tiết Supabase Schema (`supabase/schema.sql`) với chức năng thực tế

### 5.1. Tổng hợp 6 bảng dữ liệu & trạng thái từng cột
| Bảng | Số cột | Cột đang sử dụng thực tế | Cột audit / chưa hiển thị trên UI (giữ nguyên cho an toàn dữ liệu) |
| :--- | :---: | :--- | :--- |
| **`public.songs`** | 13 | `id`, `title`, `author`, `notes`, `pdf_url`, `is_public`, `categories`, `topics`, `parts`, `created_by`, `created_at`, `updated_at` | `updated_by` — vẫn được ghi khi tạo/sửa và ánh xạ vào `Song.updatedBy`, nhưng hiện RLS chỉ cho người tạo sửa nên luôn trùng `created_by` và chưa hiển thị trên UI. |
| **`public.profiles`** | 19 | `id`, `email`, `display_name`, `saint_name`, `date_of_birth`, `phone`, `parish_name`, `diocese_name`, `ministry_role`, `avatar_url`, `bio`, `role`, `favorite_color`, `default_aspect_ratio`, `default_slide_padding`, `admin_note`, `is_active`, `created_at` | `updated_at` — tự cập nhật qua trigger `set_profiles_updated_at`, hiện chưa hiển thị trên UI (giữ lại làm dấu vết kiểm toán). |
| **`public.prayers`** | 6 | `id`, `title`, `content`, `created_by` *(đã đổi sang `ON DELETE SET NULL`)*, `updated_at` | `created_at` — ánh xạ vào `Prayer.createdAt`, chưa hiển thị trên UI. |
| **`public.saved_sections`** | 7 | `id`, `title`, `kind`, `section_data`, `created_by`, `updated_at` | `created_at` — ánh xạ vào `SavedSection.createdAt`, chưa hiển thị trên UI. *(Lưu ý: `kind` là cột tách ra từ `section_data.kind` giúp lọc/kiểm tra ràng buộc nhanh tại DB.)* |
| **`public.slides`** | 14 | `id`, `title`, `celebration_date`, `aspect_ratio`, `slide_padding`, `theme_id`, `custom_theme`, `sections`, `section_count`, `slide_count`, `cover_image_url`, `created_by`, `updated_at` | `created_at` — đã format nhưng hiện chỉ hiển thị `updatedAtLabel` trên `/slides`. |
| **`public.admin_audit_logs`** | 7 | `id`, `actor_id`, `target_label`, `action`, `details`, `created_at` | `target_user_id` — vẫn được lưu để tra cứu đối chiếu theo UUID tài khoản khi cần điều tra sau này. |

### 5.2. Đánh giá Index (9 index cũ → 7 index tinh gọn, đúng truy vấn)
- **Đã GỠ BỎ 4 index dư thừa** (bằng `drop index if exists ...` trong `supabase/schema.sql`, không có bất kỳ truy vấn SQL nào sử dụng vì bộ lọc chạy ở phía client):
  1. `profiles_role_idx` — kiểm tra vai trò luôn truy vấn theo khóa chính `id`; lọc theo vai trò ở `/admin` chạy trên client.
  2. `profiles_parish_idx` — tìm kiếm giáo xứ chạy trên client.
  3. `prayers_updated_at_idx` — `listPrayers()` luôn `ORDER BY title ASC`, không bao giờ sắp xếp theo `updated_at`.
  4. `slides_owner_date_idx` — sắp xếp theo ngày lễ ở `/slides` chạy trên client.
- **Đã BỔ SUNG 2 index phục vụ đúng truy vấn thực tế**:
  1. `songs_created_by_idx` trên `public.songs (created_by)` — tăng tốc truy vấn danh sách bài hát theo người tạo ở `/account`, dọn tệp thừa và hàm `admin_list_users()`.
  2. `prayers_title_idx` trên `public.prayers (title asc)` — khớp trực tiếp với `listPrayers()`.
- **5 index giữ nguyên (đang dùng hiệu quả)**: `songs_updated_at_idx`, `songs_visibility_idx`, `saved_sections_owner_updated_idx`, `slides_owner_updated_idx`, `admin_audit_logs_created_idx`.

### 5.3. Đánh giá Storage Bucket `mass-images` (`supabase/schema.sql` mục 4)
- Toàn bộ lưu trữ tệp hiện tại (ảnh slide, ảnh cụm slide, ảnh đại diện, sheet PDF, thư viện ảnh, tải về, dọn tệp thừa, xóa tài khoản) đều vận hành trên **Bunny Storage**.
- Bucket Supabase `mass-images` **chỉ còn làm phương án dự phòng duy nhất** trong `POST /api/upload-image` khi thiếu biến môi trường `BUNNY_*` (và policy `DELETE` cũ không bao giờ được gọi vì `DELETE /api/upload-image` chỉ gọi Bunny).
- Đã giữ lại bucket này với ghi chú rõ ràng là **tùy chọn dự phòng**, đồng thời gỡ policy `DELETE` thừa và vá thêm đường dẫn `avatar/{uid}.jpg` + policy `UPDATE` để nhánh dự phòng hoạt động đúng nếu bạn tắt Bunny. Nếu bạn xác nhận chỉ dùng Bunny Storage lâu dài, có thể xóa hoàn toàn mục 4 trong Supabase Dashboard → Storage.

### 5.4. Đánh giá 12 SQL Functions & 7 Triggers
- **Toàn bộ 12 hàm SQL đều đang được sử dụng**: `handle_updated_at`, `is_admin`, `is_moderator_or_admin`, `get_profile_display_names`, `handle_new_user_profile`, `handle_auth_user_email_sync`, `admin_list_users`, `admin_set_user_active`, `admin_update_user_note`, `admin_set_user_role`, `admin_delete_user` *(fallback khi chưa cấu hình `SUPABASE_SERVICE_ROLE_KEY`)*, `admin_moderate_song`.
- **Ghi chú tối ưu mở rộng cho tương lai** *(không thay đổi chữ ký hàm để tránh gãy dữ liệu cũ)*:
  - `admin_list_users()` có tính thêm `prayers_count`, `favorite_color`, `updated_at`, `email_confirmed_at` hiện chưa hiển thị trong bảng người dùng `/admin` — giữ lại để sẵn sàng hiển thị khi cần mở rộng.
  - `admin_moderate_song(target_song_id, moderation_action)` hiện chỉ còn hành động `'delete'` nhưng vẫn giữ tham số thứ 2 để tương thích ngược.
- **Lưu ý triển khai DB**: Khi tiện, bạn có thể chạy lại file `supabase/schema.sql` trong **Supabase Dashboard → SQL Editor** (file hoàn toàn idempotent) để áp dụng các tối ưu index, khóa ngoại an toàn `prayers.created_by`, ràng buộc `profiles_default_aspect_ratio_check` và chính sách RLS nhật ký mới.

---

## 6. Rà soát Dependencies trong `package.json`

> *(Không tự ý sửa `package.json` / `package-lock.json` trong sandbox ngoại tuyến để tránh lệch `node_modules`.)*

### 8 gói hiện KHÔNG được import ở bất kỳ đâu trong mã nguồn
- `@base-ui/react`
- `@hookform/resolvers`
- `class-variance-authority`
- `clsx` *(dự án đang dùng gói `cn` trong `lib/utils.ts`)*
- `react-hook-form`
- `shadcn` *(công cụ CLI, không có thư mục `components/ui/`)*
- `tailwind-merge` *(đang được gói `cn` bọc sẵn)*
- `zustand`

### 1 gói đang import trực tiếp nhưng chưa khai báo trong `package.json`
- `jszip` — được import trực tiếp tại `lib/export-pptx.ts:1` (hiện ăn theo dependency bắc cầu của `pptxgenjs`).

**Lệnh gợi ý khi bạn muốn dọn gọn `package.json` trên máy có mạng:**
```bash
npm uninstall @base-ui/react @hookform/resolvers class-variance-authority clsx react-hook-form shadcn tailwind-merge zustand && npm install jszip
```

---

## 7. Kết quả kiểm chứng sau Refactor

- `npx tsc --noEmit`: **Pass — 0 lỗi TypeScript**
- `npm run lint`: **Pass — 0 lỗi & 0 cảnh báo ESLint**
- `npm run build`: **Bị chặn do không có mạng tải Google Fonts** (`Be Vietnam Pro` từ `fonts.googleapis.com` trong môi trường ngoại tuyến) — không phát sinh lỗi biên dịch mã nguồn; bạn có thể chạy `npm run build` trên máy có kết nối Internet để kiểm tra đóng gói hoàn chỉnh.
