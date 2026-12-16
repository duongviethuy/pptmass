# Danh mục hàm và module
> Sinh bằng `node memory-bank/index.mjs`. Không sửa trực tiếp. Vị trí tính từ 1.

92 tệp · 529 hàm có tên · 941 hàm ẩn danh · 12 hàm SQL

Mỗi dòng: vị trí · tên(tham số) · nhiệm vụ. `↳` là hàm cục bộ. Xem thêm [callback](callbacks.md) và [mô tả gốc](purposes.md).

## app/account/actions.ts

- [95:1](../app/account/actions.ts#L95) `updateAccountProfile(input)` — Cập nhật toàn bộ hồ sơ cá nhân (bao gồm ảnh đại diện & màu yêu thích) vào bảng `public.profiles` và đồng bộ với Auth.
- [223:1](../app/account/actions.ts#L223) `updateAccountPresentationSettings(input)` — Cập nhật cài đặt trình chiếu đồng bộ cho tài khoản (tỉ lệ màn hình & vùng đệm khung chiếu).
- [273:1](../app/account/actions.ts#L273) `updateAccountEmail(input)` — Cập nhật địa chỉ email tài khoản (Supabase sẽ gửi thư xác nhận nếu bật xác thực đổi email).
- [312:1](../app/account/actions.ts#L312) `changeAccountPassword(input)` — Đổi mật khẩu sau khi xác minh đúng mật khẩu hiện tại.
- [355:1](../app/account/actions.ts#L355) `signOutOtherDevices()` — Đăng xuất khỏi tất cả các thiết bị khác (giữ lại phiên hiện tại).
- [374:1](../app/account/actions.ts#L374) `signOutAllDevices()` — Đăng xuất khỏi mọi thiết bị bao gồm cả thiết bị hiện tại.
- [381:1](../app/account/actions.ts#L381) `stripObjectPathFromSections(sections, targetObjectPath)` — Gỡ tham chiếu đến tệp bị xóa trong danh sách mục.
- [419:1](../app/account/actions.ts#L419) `deleteUploadedFile(objectPath)` — Xóa một tệp tin thuộc sở hữu của người dùng trên kho lưu trữ, đồng thời tự động gỡ liên kết (nếu tệp đang gắn vào Slide / Section / Bài hát) để không sinh đường dẫn hỏng.
- [511:1](../app/account/actions.ts#L511) `cleanupOrphanedFiles(objectPaths)` — Dọn hàng loạt các tệp không còn liên kết (mồ côi) của người dùng — server tự kiểm chứng lại trước khi xóa.
- [536:23](../app/account/actions.ts#L536) ↳ cleanupOrphanedFiles → `registerUrl(url)` — Ghi nhận đường dẫn còn sử dụng trước khi dọn tệp.
- [543:28](../app/account/actions.ts#L543) ↳ cleanupOrphanedFiles → `registerSections(sections)` — Duyệt các mục để ghi nhận ảnh còn dùng.

## app/account/page.tsx

- [14:1](../app/account/page.tsx#L14) `AccountPage({ searchParams, })` — Mở trang tài khoản theo tham số URL.
- [31:1](../app/account/page.tsx#L31) `AccountLoader({ searchParams, })` — Nạp dữ liệu cá nhân cho bảng tài khoản.
- [59:1](../app/account/page.tsx#L59) `AccountSkeleton()` — Dựng khung chờ cho nội dung tương ứng trong lúc tải.

## app/admin/actions.ts

- [22:22](../app/admin/actions.ts#L22) `requireAdmin()` — Yêu cầu quyền quản trị cao nhất cho thao tác.
- [23:33](../app/admin/actions.ts#L23) `requireModeratorOrAdmin()` — Chỉ cho phép hai vai trò quản lý nội dung.
- [25:1](../app/admin/actions.ts#L25) `writeAuditLog(supabase, entry)` — Ghi sự kiện quản trị vào nhật ký nghiệp vụ.
- [48:1](../app/admin/actions.ts#L48) `adminToggleUserActive(input)` — Tạm khóa hoặc mở khóa tài khoản thành viên thường.
- [110:1](../app/admin/actions.ts#L110) `adminSendPasswordReset(input)` — Gửi email chứa liên kết đặt lại mật khẩu tới tài khoản người dùng.
- [157:1](../app/admin/actions.ts#L157) `adminSetUserPasswordDirect(input)` — Đặt mật khẩu mới trực tiếp cho tài khoản thường (yêu cầu SUPABASE_SERVICE_ROLE_KEY trên server).
- [215:1](../app/admin/actions.ts#L215) `adminDeleteUserAccount(input)` — Xóa vĩnh viễn tài khoản thành viên thường cùng toàn bộ dữ liệu và tệp tin đã tải lên.
- [295:1](../app/admin/actions.ts#L295) `adminUpdateUserNote(input)` — Cập nhật ghi chú quản trị nội bộ cho một tài khoản.
- [327:1](../app/admin/actions.ts#L327) `verifyAdminPassword(email, password)` — Xác nhận lại người quản trị trước khi đổi quyền.
- [347:1](../app/admin/actions.ts#L347) `adminSetUserRole(input)` — Cấp hoặc thay đổi quyền tài khoản (`member` / `moderator` / `admin`). Luôn yêu cầu xác nhận mật khẩu của Admin hiện tại.
- [417:1](../app/admin/actions.ts#L417) `adminModerateSong(input)` — Quản lý bài hát (Chỉ người tạo mới có quyền chỉnh riêng tư; Admin và Quản trị viên chỉ được xem hoặc xóa bài hát kèm tệp PDF).

## app/admin/page.tsx

- [16:1](../app/admin/page.tsx#L16) `AdminPage({ searchParams, })` — Mở trang quản trị theo tham số URL.
- [33:1](../app/admin/page.tsx#L33) `AdminLoader({ searchParams, })` — Nạp dữ liệu quản trị theo quyền người xem.
- [94:1](../app/admin/page.tsx#L94) `AdminSkeleton()` — Dựng khung chờ cho nội dung tương ứng trong lúc tải.

## app/api/account/download-file/route.ts

- [9:1](../app/api/account/download-file/route.ts#L9) `GET(request)` — Tải về máy một tệp thuộc sở hữu của chính người dùng đang đăng nhập với `Content-Disposition: attachment`.

## app/api/account/images/route.ts

- [17:1](../app/api/account/images/route.ts#L17) `GET()` — Trả về danh sách toàn bộ hình ảnh mà người dùng hiện tại đã tải lên trong `mass-images/{userId}/`.

## app/api/download-song-pdf/route.ts

- [14:1](../app/api/download-song-pdf/route.ts#L14) `GET(request)` — Proxy tải tệp PDF tờ nhạc về máy người dùng với `Content-Disposition: attachment` (tránh bị chặn CORS / chỉ mở tab mới trên domain CDN, đặc biệt dùng cho luồng "Tải về rồi mới xóa").

## app/api/export-pptx/route.ts

- [11:1](../app/api/export-pptx/route.ts#L11) `POST(request)` — Kiểm tra phiên và 1–120 mục, khôi phục payload rồi trả tệp PPTX.

## app/api/upload-image/route.ts

- [24:1](../app/api/upload-image/route.ts#L24) `POST(request)` — Nhận ảnh, kiểm tra và nén trước khi lưu, trả thông tin tệp.
- [146:1](../app/api/upload-image/route.ts#L146) `DELETE(request)` — Xóa các ảnh vừa tải lên (dùng khi rollback nếu bước lưu slide vào Supabase gặp lỗi).

## app/api/upload-song-pdf/route.ts

- [15:1](../app/api/upload-song-pdf/route.ts#L15) `POST(request)` — Nhận và xử lý PDF bản nhạc trước khi tải lên kho.
- [110:1](../app/api/upload-song-pdf/route.ts#L110) `DELETE(request)` — Thu hồi PDF đã tải khi thao tác với bài hát không hoàn tất.

## app/auth/actions.ts

- [36:1](../app/auth/actions.ts#L36) `readForm(formData)` — Lấy dữ liệu biểu mẫu xác thực.
- [45:1](../app/auth/actions.ts#L45) `translateAuthError(error)` — Chuyển lỗi xác thực thành thông báo dễ hiểu.
- [70:1](../app/auth/actions.ts#L70) `login(_prev, formData)` — Đăng nhập tài khoản bằng biểu mẫu.
- [102:1](../app/auth/actions.ts#L102) `signUp(_prev, formData)` — Gửi yêu cầu tạo tài khoản.
- [137:1](../app/auth/actions.ts#L137) `signOut()` — Kết thúc phiên đăng nhập.
- [158:1](../app/auth/actions.ts#L158) `updatePasswordAfterRecovery(input)` — Đặt lại mật khẩu mới sau khi người dùng mở liên kết khôi phục mật khẩu từ email.

## app/auth/callback/route.ts

- [6:1](../app/auth/callback/route.ts#L6) `GET(request)` — Nhận mã xác nhận email từ Supabase và đổi thành session.

## app/editor/actions.ts

- [66:1](../app/editor/actions.ts#L66) `hasUnresolvedBlobUrl(sections)` — Phát hiện URL ảnh chỉ có hiệu lực trong trình duyệt.
- [70:1](../app/editor/actions.ts#L70) `computeSlideCount(sections)` — Đếm trang để lưu tóm tắt, có nhánh cho dữ liệu cũ chưa có slides.
- [89:1](../app/editor/actions.ts#L89) `collectPathsReferencedElsewhere(supabase, userId, excludeSlideId)` — Thu thập tất cả objectPath đang được tham chiếu ở các slide khác (`id !== excludeSlideId`) và các section cá nhân của user.
- [95:23](../app/editor/actions.ts#L95) ↳ collectPathsReferencedElsewhere → `addSections(sections)` — Thêm các đường dẫn ảnh từ mục vào tập tham chiếu.
- [121:1](../app/editor/actions.ts#L121) `saveMassSlide(input)` — Lưu (tạo mới hoặc cập nhật) một bài trình chiếu Thánh lễ vào bảng `public.slides` trên Supabase. Tự động chuẩn hóa dữ liệu `sections` gọn tối đa và dọn các ảnh cũ trên Bunny Storage (`{userId}/{slideId}/...`) nếu ảnh đó không còn được dùng trong bài slide nữa.
- [225:24](../app/editor/actions.ts#L225) ↳ saveMassSlide → `runSaveQuery(payload)` — Thực thi truy vấn ghi bản trình chiếu theo biến thể schema.
- [308:1](../app/editor/actions.ts#L308) `deleteMassSlide(slideId)` — Xóa một bài trình chiếu đã lưu của người dùng và BẮT BUỘC xóa toàn bộ hình ảnh & thư mục slide đó trên Bunny Storage.
- [396:1](../app/editor/actions.ts#L396) `renameMassSlide(input)` — Đổi tên nhanh một bài trình chiếu ngay tại trang Quản lý Slide mà không cần mở trình soạn thảo.
- [440:1](../app/editor/actions.ts#L440) `buildDuplicateSlideTitle(originalTitle)` — Tạo tiêu đề cho bản sao.
- [452:1](../app/editor/actions.ts#L452) `duplicateMassSlide(sourceSlideId)` — Nhân đôi một bài trình chiếu đã lưu thành bản sao hoàn toàn độc lập: - Tự động sao chép các hình ảnh thuộc slide gốc sang thư mục mới `mass-images/{userId}/{newSlideId}/...` để việc sửa hoặc xóa slide gốc sau này không bao giờ làm hỏng ảnh của bản sao (và ngược lại).
- [501:31](../app/editor/actions.ts#L501) ↳ duplicateMassSlide → `cleanupClonedImages()` — Dọn ảnh mới sao chép nếu nhân đôi bài thất bại.

## app/editor/page.tsx

- [15:1](../app/editor/page.tsx#L15) `EditorPage({ searchParams, })` — Bao trình soạn trong Suspense, chuyển tham số id cho loader.
- [27:1](../app/editor/page.tsx#L27) `EditorLoader({ searchParams, })` — Nạp song song người dùng, ba thư viện, bài tùy chọn và đặt ngày Việt Nam.
- [65:1](../app/editor/page.tsx#L65) `EditorSkeleton()` — Dựng khung chờ cho nội dung tương ứng trong lúc tải.

## app/layout.tsx

- [22:1](../app/layout.tsx#L22) `RootLayout({ children })` — Thiết lập HTML tiếng Việt, phông chữ và lớp giao diện chung.
- [35:1](../app/layout.tsx#L35) `UserThemeStyle()` — Kết xuất màu giao diện người dùng từ phía server.

## app/login/page.tsx

- [3:1](../app/login/page.tsx#L3) `LoginPage()` — Mở AuthCard ở chế độ đăng nhập.

## app/page.tsx

- [61:1](../app/page.tsx#L61) `Home()` — Ghép điều hướng, thao tác tạo bài và nội dung gần đây.
- [126:1](../app/page.tsx#L126) `SideNavigation()` — Hiển thị thanh điều hướng máy tính.
- [157:1](../app/page.tsx#L157) `MobileHeader()` — Hiển thị đầu trang trên màn hình nhỏ.
- [166:1](../app/page.tsx#L166) `Greeting()` — Hiển thị lời chào theo người dùng.
- [171:1](../app/page.tsx#L171) `AdminHomeButton()` — Hiện lối vào quản trị theo quyền.
- [180:1](../app/page.tsx#L180) `WorkspaceCard({ item })` — Hiển thị thẻ liên kết khu vực làm việc.
- [185:1](../app/page.tsx#L185) `ContentPanel({ title, subtitle, icon: Icon, actionHref, actionLabel, children })` — Bao nhóm nội dung trên trang chủ.
- [189:1](../app/page.tsx#L189) `RecentSlides()` — Tải và hiển thị các bài trình chiếu gần nhất.
- [195:1](../app/page.tsx#L195) `RecentSongs()` — Tải và hiển thị thánh ca gần đây.
- [201:1](../app/page.tsx#L201) `EmptyState({ icon: Icon, title, description, actionHref, actionLabel })` — Hiển thị gợi ý khi danh sách rỗng.
- [205:1](../app/page.tsx#L205) `ListSkeleton({ rows })` — Dựng khung chờ cho nội dung tương ứng trong lúc tải.

## app/prayers/actions.ts

- [35:1](../app/prayers/actions.ts#L35) `createPrayer(input)` — Tạo lời kinh trong thư viện.
- [84:1](../app/prayers/actions.ts#L84) `updatePrayer(input)` — Cập nhật nội dung kinh đã có.
- [125:1](../app/prayers/actions.ts#L125) `deletePrayer(id)` — Xóa mục kinh được chọn.

## app/prayers/page.tsx

- [7:1](../app/prayers/page.tsx#L7) `PrayersPage()` — Bao bộ chuyển hướng thư viện kinh trong Suspense.
- [19:1](../app/prayers/page.tsx#L19) `PrayersRedirect()` — Thư viện kinh không còn hiển thị công khai để xem trước. Chỉ Admin và Quản trị viên mới được truy cập quản lý kinh ngay trong trang `/admin?tab=prayers`.

## app/present/page.tsx

- [10:1](../app/present/page.tsx#L10) `PresentPage()` — Gắn cửa sổ cộng đoàn, chờ trên nền đen.

## app/reset-password/page.tsx

- [9:1](../app/reset-password/page.tsx#L9) `ResetPasswordPage()` — Hiển thị biểu mẫu đặt lại mật khẩu.

## app/sections/actions.ts

- [30:1](../app/sections/actions.ts#L30) `saveNewSection(input)` — Lưu mục thành mẫu mới của tài khoản.
- [87:1](../app/sections/actions.ts#L87) `updateSavedSection(input)` — Ghi thay đổi cho mẫu đã lưu.
- [161:1](../app/sections/actions.ts#L161) `deleteSavedSection(id)` — Xóa mẫu khỏi thư viện cá nhân.

## app/sections/page.tsx

- [17:1](../app/sections/page.tsx#L17) `SectionsPage()` — Mở khu vực mẫu đã lưu.
- [30:1](../app/sections/page.tsx#L30) `SectionsLoader()` — Chuẩn bị dữ liệu cho studio mẫu.
- [57:1](../app/sections/page.tsx#L57) `SectionsSkeleton()` — Dựng khung chờ cho nội dung tương ứng trong lúc tải.

## app/sign-up/page.tsx

- [3:1](../app/sign-up/page.tsx#L3) `SignUpPage()` — Mở AuthCard ở chế độ đăng ký.

## app/slides/page.tsx

- [14:1](../app/slides/page.tsx#L14) `SlidesPage()` — Mở khu vực quản lý bài trình chiếu.
- [25:1](../app/slides/page.tsx#L25) `SlidesLoader()` — Tải danh sách bài của người dùng cho SlideManager.
- [43:1](../app/slides/page.tsx#L43) `SlidesSkeleton()` — Dựng khung chờ cho nội dung tương ứng trong lúc tải.

## app/songs/[id]/edit/page.tsx

- [16:1](../app/songs/%5Bid%5D/edit/page.tsx#L16) `EditSongPage({ params })` — Chuyển id động vào màn hình chỉnh bài hát.
- [29:1](../app/songs/%5Bid%5D/edit/page.tsx#L29) `EditSongLoader({ params })` — Tải bài được phép chỉnh để điền biểu mẫu.
- [64:1](../app/songs/%5Bid%5D/edit/page.tsx#L64) `EditSongSkeleton()` — Dựng khung chờ cho nội dung tương ứng trong lúc tải.

## app/songs/actions.ts

- [73:1](../app/songs/actions.ts#L73) `createSong(input)` — Chuẩn hóa và lưu bài hát mới.
- [133:1](../app/songs/actions.ts#L133) `updateSong(input)` — Cập nhật bài hát của người dùng hiện tại. Nếu tệp PDF bị thay đổi hoặc bị gỡ bỏ -> tự động xóa tệp PDF cũ trên Bunny Storage sau khi cập nhật DB thành công.
- [217:1](../app/songs/actions.ts#L217) `deleteSong(songId)` — Xóa bài hát thuộc quyền sở hữu của người dùng hiện tại và tự động dọn tệp PDF đã lưu trên Bunny Storage (nếu có).

## app/songs/new/page.tsx

- [13:1](../app/songs/new/page.tsx#L13) `NewSongPage()` — Mở trang thêm thánh ca.
- [26:1](../app/songs/new/page.tsx#L26) `NewSongSection()` — Chuẩn bị biểu mẫu tạo bài mới.
- [31:1](../app/songs/new/page.tsx#L31) `SongFormSkeleton()` — Dựng khung chờ cho nội dung tương ứng trong lúc tải.

## app/songs/page.tsx

- [15:1](../app/songs/page.tsx#L15) `SongsPage({ searchParams, })` — Nhận tham số URL và dựng trang thư viện.
- [32:1](../app/songs/page.tsx#L32) `SongLibrarySection({ searchParams, })` — Nạp dữ liệu và chuyển cho danh sách thánh ca.
- [62:1](../app/songs/page.tsx#L62) `SongLibrarySkeleton()` — Dựng khung chờ cho nội dung tương ứng trong lúc tải.

## components/account-dashboard.tsx

- [74:1](../components/account-dashboard.tsx#L74) `evaluatePasswordStrength(password)` — Đánh giá độ mạnh để phản hồi trên biểu mẫu.
- [88:1](../components/account-dashboard.tsx#L88) `AccountDashboard({ initialProfile, initialStats, initialFiles, storageConfigured, profileTableMissing = false, initialTab = "pr)` — Điều phối các tab hồ sơ, trình chiếu, tài khoản và tệp.
- [185:3](../components/account-dashboard.tsx#L185) ↳ AccountDashboard → `selectTab(tab)` — Chuyển tab tài khoản.
- [193:3](../components/account-dashboard.tsx#L193) ↳ AccountDashboard → `handleSelectAvatarFile(file)` — Tiếp nhận lựa chọn ảnh đại diện.
- [209:3](../components/account-dashboard.tsx#L209) ↳ AccountDashboard → `handleSelectFavoriteColor(nextColor)` — Chọn màu nhấn cho tài khoản.
- [216:3](../components/account-dashboard.tsx#L216) ↳ AccountDashboard → `handleProfileSubmit(event)` — Xử lý ảnh và gửi thay đổi hồ sơ.
- [315:3](../components/account-dashboard.tsx#L315) ↳ AccountDashboard → `handleEmailSubmit(event)` — Gửi yêu cầu thay email.
- [328:3](../components/account-dashboard.tsx#L328) ↳ AccountDashboard → `handlePasswordSubmit(event)` — Gửi biểu mẫu đổi mật khẩu.
- [352:3](../components/account-dashboard.tsx#L352) ↳ AccountDashboard → `handleSignOutOthers()` — Đăng xuất trên thiết bị khác.
- [364:3](../components/account-dashboard.tsx#L364) ↳ AccountDashboard → `handlePresentationSubmit(event)` — Tiếp nhận thay đổi cài đặt trình chiếu trước xác nhận.
- [371:3](../components/account-dashboard.tsx#L371) ↳ AccountDashboard → `handleConfirmSavePresentation()` — Ghi cài đặt trình chiếu đã xác nhận.

## components/account-file-manager.tsx

- [38:1](../components/account-file-manager.tsx#L38) `AccountFileManager({ files, storageConfigured, onFilesChange, })` — Hiển thị và quản lý các tệp đã tải.
- [117:3](../components/account-file-manager.tsx#L117) ↳ AccountFileManager → `handleConfirmDelete(file)` — Thực hiện xóa tệp sau khi xác nhận.
- [143:3](../components/account-file-manager.tsx#L143) ↳ AccountFileManager → `handleCleanupOrphans()` — Yêu cầu dọn các tệp không còn được tham chiếu.

## components/admin-dashboard.tsx

- [80:1](../components/admin-dashboard.tsx#L80) `AdminDashboard({ viewerRole, initialTab, currentAdminId, currentAdminName, initialUsers, initialPrayers, initialPublicSongs, )` — Điều phối bảng quản trị tài khoản và nội dung.
- [238:3](../components/admin-dashboard.tsx#L238) ↳ AdminDashboard → `openDetailModal(user)` — Mở chi tiết tài khoản được chọn.
- [243:3](../components/admin-dashboard.tsx#L243) ↳ AdminDashboard → `handleSaveNote()` — Lưu ghi chú nội bộ cho tài khoản.
- [266:3](../components/admin-dashboard.tsx#L266) ↳ AdminDashboard → `handleToggleActiveConfirm()` — Xác nhận khóa hoặc mở tài khoản.
- [297:3](../components/admin-dashboard.tsx#L297) ↳ AdminDashboard → `handleSendPasswordReset()` — Yêu cầu gửi email đặt lại mật khẩu.
- [318:3](../components/admin-dashboard.tsx#L318) ↳ AdminDashboard → `handleDirectPasswordReset()` — Gửi yêu cầu quản trị đặt mật khẩu mới trực tiếp.
- [340:3](../components/admin-dashboard.tsx#L340) ↳ AdminDashboard → `handleDeleteUserConfirm()` — Xác nhận xóa người dùng.
- [364:3](../components/admin-dashboard.tsx#L364) ↳ AdminDashboard → `openRoleChangeModal(user, nextRole)` — Mở hộp thoại chọn quyền mới.
- [372:3](../components/admin-dashboard.tsx#L372) ↳ AdminDashboard → `handleConfirmRoleChange()` — Gửi xác nhận thay đổi vai trò.
- [407:3](../components/admin-dashboard.tsx#L407) ↳ AdminDashboard → `handleSavePrayer()` — Gửi nội dung kinh mới hoặc đã sửa.
- [446:3](../components/admin-dashboard.tsx#L446) ↳ AdminDashboard → `handleDeletePrayer(prayer)` — Xử lý xóa kinh từ giao diện quản trị.
- [468:3](../components/admin-dashboard.tsx#L468) ↳ AdminDashboard → `handleDeleteSongConfirm()` — Xác nhận thao tác xóa bài hát từ quản trị.
- [1966:1](../components/admin-dashboard.tsx#L1966) `InfoRow({ icon: Icon, label, value })` — Trình bày một cặp nhãn và giá trị.

## components/app-header-nav.tsx

- [16:1](../components/app-header-nav.tsx#L16) `AppHeaderNav()` — Dựng các mục điều hướng đầu trang.

## components/app-header.tsx

- [9:1](../components/app-header.tsx#L9) `AppHeader({ wide = false })` — Thanh điều hướng dùng chung cho các khu vực quản lý nội dung.

## components/auth-card.tsx

- [22:1](../components/auth-card.tsx#L22) `AuthCard({ mode })` — Điều phối biểu mẫu đăng nhập hoặc đăng ký.
- [87:1](../components/auth-card.tsx#L87) `TextField({ name, label, icon, type = "text", autoComplete, defaultValue, invalid, placeholder, error })` — Hiển thị trường nhập văn bản.
- [91:1](../components/auth-card.tsx#L91) `PasswordField({ name, label, autoComplete, invalid, help, error })` — Hiển thị trường nhập mật khẩu.
- [96:1](../components/auth-card.tsx#L96) `FieldError({ message })` — Hiển thị lỗi của một trường.
- [101:1](../components/auth-card.tsx#L101) `UrlError()` — Hiển thị lỗi xác thực từ URL.

## components/editor/editable-dom.ts

- [8:1](../components/editor/editable-dom.ts#L8) `readEditableBodyState(root)` — Các hàm tiện ích thao tác trực tiếp trên DOM `contentEditable` của khung nội dung slide: - Đọc văn bản thuần + vùng chọn [start, end] (bỏ qua tiền tố ĐK:/1./2. và thẻ <br> giữ chỗ). - Đặt lại con trỏ văn bản chính xác sau reflow 2 chiều. - Đồng bộ cây DOM giữ nguyên 100% căn đều (justify) và bảo vệ tiền tố số câu hát không bị xóa.
- [17:22](../components/editor/editable-dom.ts#L17) ↳ readEditableBodyState → `isPrefixEl(node)` — Nhận diện phần tử tiền tố câu hát trong vùng sửa.
- [19:24](../components/editor/editable-dom.ts#L19) ↳ readEditableBodyState → `isSentinelBr(node)` — Phân biệt thẻ xuống dòng kỹ thuật với nội dung.
- [24:16](../components/editor/editable-dom.ts#L24) ↳ readEditableBodyState → `walk(parent)` — Duyệt nút DOM để xử lý nội dung hoặc vị trí con trỏ.
- [74:1](../components/editor/editable-dom.ts#L74) `setEditableCaret(root, offset)` — Đặt con trỏ theo vị trí văn bản trong vùng sửa.
- [105:1](../components/editor/editable-dom.ts#L105) `syncEditableBodyDom(root, text, prefix, prefixClassName, prefixColor)` — Đồng bộ vùng contentEditable với nội dung và tiền tố.

## components/editor/image-library-modal.tsx

- [10:1](../components/editor/image-library-modal.tsx#L10) `ImageLibraryModal({ currentImageUrl, onSelect, onClose, })` — Hiển thị hộp chọn ảnh từ kho tài khoản.
- [27:5](../components/editor/image-library-modal.tsx#L27) ↳ ImageLibraryModal → `loadImages()` — Nạp danh sách ảnh từ API.
- [56:3](../components/editor/image-library-modal.tsx#L56) ↳ ImageLibraryModal → `handleReload()` — Yêu cầu làm mới kho ảnh.

## components/editor/image-section-uploader.tsx

- [12:1](../components/editor/image-section-uploader.tsx#L12) `ImageSectionUploader({ imageCategory, imageUrl, imageFit, coverSectionCount, existingCoverImage, readOnly, hideApplyToAllCovers = f)` — Cho phép chọn hoặc thả ảnh vào mục.
- [47:3](../components/editor/image-section-uploader.tsx#L47) ↳ ImageSectionUploader → `stageLocalFile(file)` — Chuẩn bị tệp ảnh cục bộ trước khi lưu.
- [64:3](../components/editor/image-section-uploader.tsx#L64) ↳ ImageSectionUploader → `handleDrop(event)` — Tiếp nhận tệp thả vào vùng tải của component tương ứng.

## components/editor/prayer-library-modal.tsx

- [8:1](../components/editor/prayer-library-modal.tsx#L8) `PrayerLibraryModal({ prayers, readOnly, onSelectPrayer, onClose, })` — Chọn lời kinh để chèn vào bài.

## components/editor/save-section-modal.tsx

- [10:1](../components/editor/save-section-modal.tsx#L10) `SaveSectionModal({ initialName, section, slideHeading, isExistingSaved = false, isSaving = false, onConfirm, onClose, })` — Thu nhận thông tin lưu mục thành mẫu.
- [41:27](../components/editor/save-section-modal.tsx#L41) ↳ SaveSectionModal → `handleKeyDown(event)` — Xử lý phím trong phạm vi hộp thoại, trình soạn hoặc trình phát đang mở; xem hàm bao để xác định phím.

## components/editor/section-meta.ts

Không có triển khai hàm có tên.

## components/editor/slide-canvas.tsx

- [13:1](../components/editor/slide-canvas.tsx#L13) `SlideScaledFrame({ aspectRatio, dims, resolvedTheme, backgroundImage, initialWidthPx = 640, className, children, })` — Khung canvas tự động scale đúng tỉ lệ 1:1 PowerPoint (1280×720 hoặc 960×720) theo bề rộng thực tế.
- [37:20](../components/editor/slide-canvas.tsx#L37) ↳ SlideScaledFrame → `update(width)` — Tính lại khung slide khi kích thước hiển thị thay đổi.
- [90:1](../components/editor/slide-canvas.tsx#L90) `SortableSlideThumbnail({ slideId, index, totalSlides, aspectRatio, isActive, isSelected = false, isMultiSelected = false, isInDragged)` — Hình thu nhỏ từng slide trong dải filmstrip phía dưới viewport — hỗ trợ chọn nhiều bằng Shift/Ctrl và kéo thả theo cụm.

## components/editor/slide-inspector-panel.tsx

- [103:1](../components/editor/slide-inspector-panel.tsx#L103) `SlideInspectorPanel({ section, savedSectionTitle, onSavedSectionTitleChange, readOnly, workspaceMode, effectiveTarget, effectiveTh)` — Cột Inspector bên phải: Tên section, Giao diện & ảnh nền slide, Định dạng chữ hợp nhất, Áp dụng cho tất cả slide.

## components/editor/song-library-modal.tsx

- [11:1](../components/editor/song-library-modal.tsx#L11) `SongLibraryModal({ songs, usingDemoSongs, currentUserId, readOnly, onSelectSong, onClose, })` — Tìm và chọn thánh ca để đưa vào bài.

## components/editor/sortable-section-row.tsx

- [11:1](../components/editor/sortable-section-row.tsx#L11) `SortableSectionRow({ section, slideCount, selected, readOnly, canDelete, isSaved, isSaving, anyDragging = false, onSelect, onInse)` — Hiển thị hàng mục có thể kéo đổi thứ tự.
- [171:1](../components/editor/sortable-section-row.tsx#L171) `SectionRowOverlay({ section, slideCount })` — Dựng hình hàng nổi trong khi kéo.

## components/mass-editor.tsx

- [95:1](../components/mass-editor.tsx#L95) `createInitialMass(currentUser, defaultDate)` — Chuẩn bị bản Thánh lễ ban đầu cho editor.
- [115:1](../components/mass-editor.tsx#L115) `MassEditor({ userMenu, initialMass = null, initialSongs = [], initialPrayers = [], initialSavedSections = [], currentUser)` — Quản lý bài, mục đang chọn, kho mẫu, lưu, xuất và trình chiếu.
- [189:23](../components/mass-editor.tsx#L189) ↳ MassEditor → `showSuccess(message)` — Thông báo thao tác thành công.
- [190:21](../components/mass-editor.tsx#L190) ↳ MassEditor → `showError(message)` — Thông báo lỗi thao tác cho người soạn.
- [245:3](../components/mass-editor.tsx#L245) ↳ MassEditor → `updateMassField(key, value)` — Thay một thuộc tính của bài hiện tại.
- [252:5](../components/mass-editor.tsx#L252) ↳ MassEditor → `applyThemeToAllNonImageSections(nextThemeId, nextCustomTheme, nextBgImage)` — Áp dụng nền chung cho các mục không phải ảnh.
- [284:5](../components/mass-editor.tsx#L284) ↳ MassEditor → `applyStyleToAllNonImageSections(sourceSection, activeBgImage)` — Đồng bộ định dạng chữ cho các mục không phải ảnh.
- [373:5](../components/mass-editor.tsx#L373) ↳ MassEditor → `updateSection(id, updater)` — Ghi thay đổi vào mục đích trong danh sách của bài.
- [386:5](../components/mass-editor.tsx#L386) ↳ MassEditor → `handleSelectedSectionChange(nextSection)` — Chuyển thay đổi ở studio về mục đang chọn.
- [393:3](../components/mass-editor.tsx#L393) ↳ MassEditor → `insertSectionAt(newSection, targetIndex)` — Chèn mục vào vị trí xác định.
- [406:3](../components/mass-editor.tsx#L406) ↳ MassEditor → `openAddSectionModal(insertIndex, contextLabel)` — Mở lựa chọn loại mục cần thêm.
- [415:3](../components/mass-editor.tsx#L415) ↳ MassEditor → `addSong(song)` — Chèn bài hát vào trình tự Thánh lễ.
- [435:3](../components/mass-editor.tsx#L435) ↳ MassEditor → `addSection(kind, targetIndex)` — Tạo mục theo loại đã chọn.
- [466:3](../components/mass-editor.tsx#L466) ↳ MassEditor → `removeSection(id)` — Bỏ mục khỏi bài hiện tại.
- [478:3](../components/mass-editor.tsx#L478) ↳ MassEditor → `duplicateSection(id)` — Tạo bản sao của mục trong cùng bài.
- [494:3](../components/mass-editor.tsx#L494) ↳ MassEditor → `openSaveSectionPrompt(section)` — Mở hộp thoại lưu mục thành mẫu.
- [503:3](../components/mass-editor.tsx#L503) ↳ MassEditor → `handleConfirmSaveSectionRow(section, savedName, mode)` — Xác nhận lưu mẫu từ một hàng mục.
- [572:3](../components/mass-editor.tsx#L572) ↳ MassEditor → `insertSavedSection(saved)` — Chèn mẫu từ thư viện vào bài hiện tại.
- [580:3](../components/mass-editor.tsx#L580) ↳ MassEditor → `handleDeleteSavedSection(saved)` — Xóa mẫu trong thư viện của editor.
- [596:3](../components/mass-editor.tsx#L596) ↳ MassEditor → `openSavedSectionInModal(saved)` — Mở mẫu trong hộp thoại biên tập.
- [604:3](../components/mass-editor.tsx#L604) ↳ MassEditor → `handleSaveModalToLibrary()` — Ghi kết quả biên tập từ hộp thoại về thư viện mẫu.
- [669:3](../components/mass-editor.tsx#L669) ↳ MassEditor → `handleDragStart({ active })` — Ghi nhận mục bắt đầu kéo.
- [673:3](../components/mass-editor.tsx#L673) ↳ MassEditor → `handleDragEnd({ active, over })` — Kết thúc kéo và áp dụng thứ tự mục mới nếu hợp lệ.
- [685:3](../components/mass-editor.tsx#L685) ↳ MassEditor → `openPresentationModal()` — Mở lựa chọn chế độ và điểm bắt đầu trình chiếu.
- [695:3](../components/mass-editor.tsx#L695) ↳ MassEditor → `handleStartPresentation(startFrom, displayMode)` — Chuẩn bị bộ trang và mở chế độ trình chiếu đã chọn.
- [727:3](../components/mass-editor.tsx#L727) ↳ MassEditor → `handleSaveSlide()` — Điều phối ảnh tạm, gọi lưu bài và xử lý kết quả.
- [791:3](../components/mass-editor.tsx#L791) ↳ MassEditor → `handleExportPptx()` — Chuẩn bị nội dung, gọi API và tải PowerPoint.

## components/presentation/audience-window.tsx

- [25:31](../components/presentation/audience-window.tsx#L25) `subscribeScreenChange()` — Đăng ký theo dõi thay đổi màn hình.
- [26:35](../components/presentation/audience-window.tsx#L26) `getExtendedScreenSnapshot()` — Đọc trạng thái màn hình mở rộng phía trình duyệt.
- [32:41](../components/presentation/audience-window.tsx#L32) `getExtendedScreenServerSnapshot()` — Cung cấp trạng thái dự phòng khi kết xuất server.
- [34:1](../components/presentation/audience-window.tsx#L34) `AudienceWindow()` — Nhận trạng thái và hiển thị trang cho cộng đoàn.
- [52:39](../components/presentation/audience-window.tsx#L52) ↳ AudienceWindow → `sendToPresenter(msg)` — Gửi sự kiện về cửa sổ điều khiển.
- [68:20](../components/presentation/audience-window.tsx#L68) ↳ AudienceWindow → `syncFs()` — Đồng bộ trạng thái toàn màn hình với trình duyệt.
- [79:28](../components/presentation/audience-window.tsx#L79) ↳ AudienceWindow → `handleIncoming(msg)` — Xử lý thông điệp phiên tại cửa sổ nhận.
- [99:25](../components/presentation/audience-window.tsx#L99) ↳ AudienceWindow → `channel.onmessage(event)` — Tiếp nhận thông điệp từ BroadcastChannel.
- [100:29](../components/presentation/audience-window.tsx#L100) ↳ AudienceWindow → `onWindowMessage(event)` — Tiếp nhận thông điệp qua sự kiện message của cửa sổ.
- [107:27](../components/presentation/audience-window.tsx#L107) ↳ AudienceWindow → `announceReady()` — Báo màn hình cộng đoàn sẵn sàng nhận bộ trang.
- [119:28](../components/presentation/audience-window.tsx#L119) ↳ AudienceWindow → `onBeforeUnload()` — Báo cửa sổ cộng đoàn sắp đóng.
- [133:40](../components/presentation/audience-window.tsx#L133) ↳ AudienceWindow → `toggleFullscreen()` — Bật hoặc thoát toàn màn hình.
- [145:49](../components/presentation/audience-window.tsx#L145) ↳ AudienceWindow → `openFullscreenOnProjector()` — Yêu cầu hiển thị toàn màn hình trên máy chiếu.
- [171:23](../components/presentation/audience-window.tsx#L171) ↳ AudienceWindow → `onKeyDown(event)` — Xử lý phím trong phạm vi hộp thoại, trình soạn hoặc trình phát đang mở; xem hàm bao để xác định phím.

## components/presentation/fullscreen-player.tsx

- [11:1](../components/presentation/fullscreen-player.tsx#L11) `FullscreenPlayer({ deck, initialIndex, onExit, })` — Điều khiển trình chiếu trên một màn hình.
- [31:30](../components/presentation/fullscreen-player.tsx#L31) ↳ FullscreenPlayer → `goNext()` — Tiến đến trang kế tiếp.
- [35:30](../components/presentation/fullscreen-player.tsx#L35) ↳ FullscreenPlayer → `goPrev()` — Lùi về trang trước.
- [39:40](../components/presentation/fullscreen-player.tsx#L39) ↳ FullscreenPlayer → `exitPresentation()` — Thoát chế độ chiếu một màn hình.
- [47:20](../components/presentation/fullscreen-player.tsx#L47) ↳ FullscreenPlayer → `syncFs()` — Đồng bộ trạng thái toàn màn hình với trình duyệt.
- [63:23](../components/presentation/fullscreen-player.tsx#L63) ↳ FullscreenPlayer → `onKeyDown(event)` — Xử lý phím trong phạm vi hộp thoại, trình soạn hoặc trình phát đang mở; xem hàm bao để xác định phím.

## components/presentation/presentation-launch-modal.tsx

- [13:1](../components/presentation/presentation-launch-modal.tsx#L13) `PresentationLaunchModal({ deck, currentSlideIndex, onStart, onClose, })` — Chọn chế độ chiếu và trang xuất phát.

## components/presentation/presentation-slide-stage.tsx

- [23:1](../components/presentation/presentation-slide-stage.tsx#L23) `PresentationSlideStage({ slide, aspectRatio, slidePadding, fillViewport = false, className, })` — Hiển thị 1 slide trình chiếu đúng chuẩn tỉ lệ 1:1 PowerPoint (1280×720 hoặc 960×720): - `fillViewport = true`: căn giữa trên nền đen toàn màn hình (tự động letterbox/pillarbox theo màn hình chiếu thật). - `fillViewport = false`: vừa khít khung tỉ lệ 16:9 / 4:3 dùng cho khung xem trước LIVE, NEXT và thumbnail.
- [44:26](../components/presentation/presentation-slide-stage.tsx#L44) ↳ PresentationSlideStage → `computeScale(width, height)` — Tính tỷ lệ khung chiếu theo vùng hiển thị.

## components/presentation/presentation-utils.ts

- [6:1](../components/presentation/presentation-utils.ts#L6) `openAudienceWindow(sessionId)` — Mở cửa sổ màn hình chiếu cho cộng đoàn (dùng chung cho MassEditor và PresenterConsole).
- [16:1](../components/presentation/presentation-utils.ts#L16) `useIdleAutoHide(delayMs)` — Tự động ẩn thanh điều khiển và con trỏ chuột sau khoảng thời gian không thao tác (mặc định 2.2s).
- [20:36](../components/presentation/presentation-utils.ts#L20) ↳ useIdleAutoHide → `revealChrome()` — Hiện lại thanh điều khiển sau tương tác.

## components/presentation/presenter-console.tsx

- [25:1](../components/presentation/presenter-console.tsx#L25) `formatElapsed(seconds)` — Định dạng thời lượng trình chiếu.
- [34:1](../components/presentation/presenter-console.tsx#L34) `PresenterConsole({ sessionId, deck, initialIndex, initialAudienceWindow, onExit, })` — Điều khiển bộ trang, thời gian và cửa sổ cộng đoàn.
- [70:38](../components/presentation/presenter-console.tsx#L70) ↳ PresenterConsole → `postToAudience(message)` — Chuyển thông điệp tới cửa sổ cộng đoàn.
- [86:36](../components/presentation/presenter-console.tsx#L86) ↳ PresenterConsole → `pushFullSync()` — Gửi lại cả bộ trang và vị trí hiện tại.
- [100:28](../components/presentation/presenter-console.tsx#L100) ↳ PresenterConsole → `handleIncoming(msg)` — Xử lý thông điệp phiên tại cửa sổ nhận.
- [115:25](../components/presentation/presenter-console.tsx#L115) ↳ PresenterConsole → `channel.onmessage(event)` — Tiếp nhận thông điệp từ BroadcastChannel.
- [116:29](../components/presentation/presenter-console.tsx#L116) ↳ PresenterConsole → `onWindowMessage(event)` — Tiếp nhận thông điệp qua sự kiện message của cửa sổ.
- [165:44](../components/presentation/presenter-console.tsx#L165) ↳ PresenterConsole → `reopenAudienceWindow()` — Mở lại cửa sổ cộng đoàn.
- [177:34](../components/presentation/presenter-console.tsx#L177) ↳ PresenterConsole → `handleExit()` — Kết thúc phiên từ bàn điều khiển.
- [188:30](../components/presentation/presenter-console.tsx#L188) ↳ PresenterConsole → `goNext()` — Tiến đến trang kế tiếp.
- [192:30](../components/presentation/presenter-console.tsx#L192) ↳ PresenterConsole → `goPrev()` — Lùi về trang trước.
- [197:5](../components/presentation/presenter-console.tsx#L197) ↳ PresenterConsole → `jumpToSlide(idx)` — Chuyển tới trang theo chỉ số.
- [205:23](../components/presentation/presenter-console.tsx#L205) ↳ PresenterConsole → `onKeyDown(event)` — Xử lý phím trong phạm vi hộp thoại, trình soạn hoặc trình phát đang mở; xem hàm bao để xác định phím.

## components/reset-password-form.tsx

- [9:1](../components/reset-password-form.tsx#L9) `ResetPasswordForm()` — Nhận mật khẩu mới trong luồng khôi phục.
- [16:3](../components/reset-password-form.tsx#L16) ↳ ResetPasswordForm → `handleSubmit(event)` — Gửi biểu mẫu đặt lại mật khẩu.

## components/saved-section-studio.tsx

- [57:1](../components/saved-section-studio.tsx#L57) `createBlankTextSection()` — Khởi tạo mẫu văn bản trống.
- [80:1](../components/saved-section-studio.tsx#L80) `createBlankImageSection()` — Khởi tạo mẫu ảnh trống.
- [90:1](../components/saved-section-studio.tsx#L90) `createSongDraftSection(song)` — Tạo bản nháp mục bài hát.
- [104:1](../components/saved-section-studio.tsx#L104) `SavedSectionStudio({ initialSections, songs, prayers = [], currentUserId, isLoggedIn, tableMissing, defaultAspectRatio = "16:9", )` — Điều phối chọn, sửa và lưu mẫu độc lập với bài.
- [148:23](../components/saved-section-studio.tsx#L148) ↳ SavedSectionStudio → `onKeyDown(event)` — Xử lý phím trong phạm vi hộp thoại, trình soạn hoặc trình phát đang mở; xem hàm bao để xác định phím.
- [166:3](../components/saved-section-studio.tsx#L166) ↳ SavedSectionStudio → `selectSaved(item)` — Đưa mẫu đã chọn vào trình biên tập.
- [173:3](../components/saved-section-studio.tsx#L173) ↳ SavedSectionStudio → `startDraftOfKind(kind)` — Mở bản nháp theo loại mục.
- [181:3](../components/saved-section-studio.tsx#L181) ↳ SavedSectionStudio → `startDraftFromSong(song)` — Khởi tạo bản nháp từ thánh ca đã chọn.
- [190:3](../components/saved-section-studio.tsx#L190) ↳ SavedSectionStudio → `handleQuickKindSelect(kind)` — Xử lý lối tắt chọn loại mẫu.
- [200:3](../components/saved-section-studio.tsx#L200) ↳ SavedSectionStudio → `openSavePrompt()` — Mở bước xác nhận lưu mẫu.
- [208:3](../components/saved-section-studio.tsx#L208) ↳ SavedSectionStudio → `performSave(targetSavedName, mode)` — Thực hiện lưu mới hoặc cập nhật mẫu.
- [282:3](../components/saved-section-studio.tsx#L282) ↳ SavedSectionStudio → `handleDelete(id)` — Xử lý xóa mẫu trong studio.

## components/section-studio-editor.tsx

- [98:1](../components/section-studio-editor.tsx#L98) `isUntouchedDefaultBody(body)` — Nhận diện nội dung mặc định chưa sửa.
- [107:1](../components/section-studio-editor.tsx#L107) `isDefaultTextSectionTitle(title)` — Kiểm tra tiêu đề mục văn bản còn mặc định.
- [160:1](../components/section-studio-editor.tsx#L160) `SectionStudioEditorInner({ section, savedSectionTitle, onSavedSectionTitleChange, aspectRatio, slidePadding, themeId, customTheme, song)` — Trình chỉnh sửa Section trực tiếp phong cách PowerPoint/Canva (1:1 với bản xuất .pptx): - Cột chính (giữa): 1 slide lớn WYSIWYG + dải hình thu nhỏ kéo thả phía dưới (nút < > hiện đại). - Cột phải (Inspector): giao cho `SlideInspectorPanel` (giao diện & ảnh nền, định dạng chữ hợp nhất, đồng bộ). - Chảy chữ 2 chiều (bidirectional reflow) + giữ nguyên căn đều justify & tiền tố câu hát bất biến.
- [289:27](../components/section-studio-editor.tsx#L289) ↳ SectionStudioEditorInner → `handleKeyDown(event)` — Xử lý phím trong phạm vi hộp thoại, trình soạn hoặc trình phát đang mở; xem hàm bao để xác định phím.
- [394:27](../components/section-studio-editor.tsx#L394) ↳ SectionStudioEditorInner → `checkOverflow()` — Kiểm tra nội dung vượt vùng hiển thị.
- [466:29](../components/section-studio-editor.tsx#L466) ↳ SectionStudioEditorInner → `syncScrollState()` — Đồng bộ trạng thái cuộn dải hình thu nhỏ.
- [498:3](../components/section-studio-editor.tsx#L498) ↳ SectionStudioEditorInner → `scrollThumbTrack(direction)` — Cuộn dải trang thu nhỏ.
- [505:3](../components/section-studio-editor.tsx#L505) ↳ SectionStudioEditorInner → `registerThumbEl(id, el)` — Lưu tham chiếu phần tử trang thu nhỏ.
- [513:3](../components/section-studio-editor.tsx#L513) ↳ SectionStudioEditorInner → `selectSlide(idx, focusBody)` — Đổi trang đang sửa.
- [543:3](../components/section-studio-editor.tsx#L543) ↳ SectionStudioEditorInner → `handleThumbnailClick(idx, event)` — Xử lý chọn trang qua hình thu nhỏ.
- [589:3](../components/section-studio-editor.tsx#L589) ↳ SectionStudioEditorInner → `clearMultiSelection()` — Bỏ nhóm trang đang chọn.
- [595:3](../components/section-studio-editor.tsx#L595) ↳ SectionStudioEditorInner → `handleThumbTrackPointerDown(event)` — Kéo chuột tạo khung chọn nhanh nhiều slide trên dải hình thu nhỏ (tự động cuộn ngang khi kéo sát 2 mép).
- [616:40](../components/section-studio-editor.tsx#L616) ↳ handleThumbTrackPointerDown → `updateSelectionFromPointer()` — Tính nhóm trang được chọn theo vị trí con trỏ.
- [661:28](../components/section-studio-editor.tsx#L661) ↳ handleThumbTrackPointerDown → `tickAutoScroll()` — Cuộn tự động từng nhịp khi kéo chọn sát biên.
- [681:31](../components/section-studio-editor.tsx#L681) ↳ handleThumbTrackPointerDown → `handlePointerMove(moveEvent)` — Cập nhật vùng chọn khi di chuyển con trỏ.
- [696:29](../components/section-studio-editor.tsx#L696) ↳ handleThumbTrackPointerDown → `handlePointerUp()` — Kết thúc thao tác kéo chọn.
- [717:3](../components/section-studio-editor.tsx#L717) ↳ SectionStudioEditorInner → `commitSlides(nextSlides, extraPatch)` — Chuyển danh sách trang đã sửa về dữ liệu mục.
- [759:3](../components/section-studio-editor.tsx#L759) ↳ SectionStudioEditorInner → `updateActiveSlide(patch)` — Áp dụng thay đổi cho trang đang hoạt động.
- [765:3](../components/section-studio-editor.tsx#L765) ↳ SectionStudioEditorInner → `runBodyEditOp(op)` — Điều phối sửa thân bài, chảy chữ và vị trí con trỏ.
- [793:3](../components/section-studio-editor.tsx#L793) ↳ SectionStudioEditorInner → `handleEditableBodyInput()` — Nhận nội dung gõ trực tiếp từ DOM.
- [806:3](../components/section-studio-editor.tsx#L806) ↳ SectionStudioEditorInner → `handleEditableBodyPaste(event)` — Xử lý văn bản dán vào nội dung.
- [821:3](../components/section-studio-editor.tsx#L821) ↳ SectionStudioEditorInner → `handleEditableBodyMouseUp()` — Cập nhật trạng thái sau khi chọn bằng chuột.
- [836:3](../components/section-studio-editor.tsx#L836) ↳ SectionStudioEditorInner → `handleEditableBodyKeyDown(event)` — Xử lý phím trong vùng nội dung có thể sửa.
- [897:3](../components/section-studio-editor.tsx#L897) ↳ SectionStudioEditorInner → `commitStyleChange(nextSection)` — Ghi thay đổi định dạng về mục.
- [916:3](../components/section-studio-editor.tsx#L916) ↳ SectionStudioEditorInner → `updateRibbonFont(nextFont)` — Chọn họ chữ trên thanh công cụ.
- [929:3](../components/section-studio-editor.tsx#L929) ↳ SectionStudioEditorInner → `updateRibbonPt(nextPt)` — Chỉnh cỡ chữ theo point.
- [960:3](../components/section-studio-editor.tsx#L960) ↳ SectionStudioEditorInner → `updateRibbonLinePt(nextLinePt)` — Chỉnh khoảng cách dòng theo point.
- [978:3](../components/section-studio-editor.tsx#L978) ↳ SectionStudioEditorInner → `selectSectionTheme(nextThemeId)` — Chọn giao diện nền của mục.
- [992:3](../components/section-studio-editor.tsx#L992) ↳ SectionStudioEditorInner → `updateSectionCustomTheme(patch)` — Chỉnh thuộc tính nền tùy chọn.
- [1003:3](../components/section-studio-editor.tsx#L1003) ↳ SectionStudioEditorInner → `handleApplyThemeToCurrentSection()` — Áp dụng giao diện cho mục hiện tại.
- [1023:3](../components/section-studio-editor.tsx#L1023) ↳ SectionStudioEditorInner → `handleApplyThemeToAll()` — Yêu cầu áp dụng giao diện trên toàn bài.
- [1047:3](../components/section-studio-editor.tsx#L1047) ↳ SectionStudioEditorInner → `handleApplyAllSettingsToAllSlides()` — Chuyển bộ thiết lập hiện tại sang các trang khác.
- [1069:3](../components/section-studio-editor.tsx#L1069) ↳ SectionStudioEditorInner → `updateRibbonAlign(nextAlign)` — Chỉnh căn lề đoạn chữ.
- [1082:3](../components/section-studio-editor.tsx#L1082) ↳ SectionStudioEditorInner → `updateRibbonColor(nextColor)` — Chỉnh màu chữ.
- [1111:3](../components/section-studio-editor.tsx#L1111) ↳ SectionStudioEditorInner → `appendDedicatedTitleAndContinuationSlide()` — Thêm 1 Slide tiêu đề riêng và tự động sinh kèm 1 Slide nội dung tiếp nối ở cuối mục.
- [1164:3](../components/section-studio-editor.tsx#L1164) ↳ SectionStudioEditorInner → `toggleActiveSlideHeading()` — Bật/tắt dòng tiêu đề phía trên nội dung ngay tại slide đang chọn.
- [1212:3](../components/section-studio-editor.tsx#L1212) ↳ SectionStudioEditorInner → `stageLocalImage(file)` — Đưa ảnh cục bộ vào trạng thái tạm để xem trước.
- [1222:3](../components/section-studio-editor.tsx#L1222) ↳ SectionStudioEditorInner → `handleMainImageUpload(file)` — Đặt ảnh chính cho mục ảnh.
- [1229:3](../components/section-studio-editor.tsx#L1229) ↳ SectionStudioEditorInner → `handleBgImageUpload(file)` — Chọn ảnh nền cho trang.
- [1246:3](../components/section-studio-editor.tsx#L1246) ↳ SectionStudioEditorInner → `updateActiveBg(patch)` — Sửa thiết lập ảnh nền trang đang chọn.
- [1253:3](../components/section-studio-editor.tsx#L1253) ↳ SectionStudioEditorInner → `handleThumbDragStart(event)` — Khởi tạo kéo trang từ dải thu nhỏ.
- [1266:3](../components/section-studio-editor.tsx#L1266) ↳ SectionStudioEditorInner → `handleThumbDragEnd(event)` — Áp dụng thứ tự trang sau khi thả.
- [1296:3](../components/section-studio-editor.tsx#L1296) ↳ SectionStudioEditorInner → `addBlankSlideAfterCurrent()` — Chèn trang trống sau trang hiện hành.
- [1319:3](../components/section-studio-editor.tsx#L1319) ↳ SectionStudioEditorInner → `duplicateSlideAt(targetIdx)` — Nhân đôi trang theo vị trí.
- [1337:3](../components/section-studio-editor.tsx#L1337) ↳ SectionStudioEditorInner → `duplicateSelectedSlides()` — Nhân đôi cả nhóm trang được chọn.
- [1363:3](../components/section-studio-editor.tsx#L1363) ↳ SectionStudioEditorInner → `removeSlideAt(targetIdx)` — Bỏ trang theo vị trí.
- [1379:3](../components/section-studio-editor.tsx#L1379) ↳ SectionStudioEditorInner → `removeSelectedSlides()` — Bỏ các trang đã chọn.
- [1396:3](../components/section-studio-editor.tsx#L1396) ↳ SectionStudioEditorInner → `clearAllSlidesInSection()` — Xóa nội dung các trang trong mục hiện tại.
- [1411:3](../components/section-studio-editor.tsx#L1411) ↳ SectionStudioEditorInner → `appendSongPartSlides(partId)` — Nối các trang của một phần lời hát vào mục.
- [1436:3](../components/section-studio-editor.tsx#L1436) ↳ SectionStudioEditorInner → `applyRepeatChorusSlides()` — Áp dụng thứ tự có lặp điệp khúc.
- [1461:3](../components/section-studio-editor.tsx#L1461) ↳ SectionStudioEditorInner → `insertPresetPrayer(prayer)` — Chèn nhanh Kinh có sẵn từ thư viện vào cuối mục Văn bản hiện tại (hoặc thay thế nếu mục đang trống/chưa gõ).
- [1497:3](../components/section-studio-editor.tsx#L1497) ↳ SectionStudioEditorInner → `insertPresetSongAsText(song)` — Chèn lời Bài hát từ thư viện dưới dạng slide văn bản tự do vào cuối mục Văn bản hiện tại.
- [1570:3](../components/section-studio-editor.tsx#L1570) ↳ SectionStudioEditorInner → `renderStaticSlideContent(slideItem, idx)` — Dựng nội dung trang ở chế độ không chỉnh sửa.

## components/slide-manager.tsx

- [40:1](../components/slide-manager.tsx#L40) `SlideManager({ initialSlides, isLoggedIn, tableMissing, })` — Quản lý danh sách bài đã lưu và thao tác trên từng bài.
- [90:3](../components/slide-manager.tsx#L90) ↳ SlideManager → `startRename(slide)` — Bắt đầu chỉnh tên bài.
- [96:3](../components/slide-manager.tsx#L96) ↳ SlideManager → `cancelRename()` — Hủy trạng thái đổi tên.
- [103:3](../components/slide-manager.tsx#L103) ↳ SlideManager → `submitRename(slide)` — Gửi tên mới của bài.
- [142:3](../components/slide-manager.tsx#L142) ↳ SlideManager → `handleDuplicate(slide)` — Yêu cầu nhân đôi bài đã lưu.
- [167:3](../components/slide-manager.tsx#L167) ↳ SlideManager → `confirmDelete(slide)` — Xác nhận xóa bài trình chiếu.

## components/song-form.tsx

- [66:1](../components/song-form.tsx#L66) `suggestPartLabel(parts, kind, excludeId)` — Đề xuất nhãn phần lời theo loại và thứ tự.
- [73:1](../components/song-form.tsx#L73) `countWords(text)` — Đếm từ trong văn bản.
- [79:1](../components/song-form.tsx#L79) `SongForm({ currentUserName, initialSong, })` — Điều phối nhập thông tin, lời hát, PDF và lưu bài.
- [138:5](../components/song-form.tsx#L138) ↳ SongForm → `handleKeyDown(event)` — Xử lý phím trong phạm vi hộp thoại, trình soạn hoặc trình phát đang mở; xem hàm bao để xác định phím.
- [171:3](../components/song-form.tsx#L171) ↳ SongForm → `clearFormFields()` — Đặt lại các trường nhập.
- [191:5](../components/song-form.tsx#L191) ↳ SongForm → `handlePageShow(event)` — Xử lý khi trình duyệt hiển thị lại trang biểu mẫu.
- [207:3](../components/song-form.tsx#L207) ↳ SongForm → `toggleSelection(value, setter)` — Bật hoặc bỏ một giá trị trong lựa chọn nhiều mục.
- [212:3](../components/song-form.tsx#L212) ↳ SongForm → `addPart(kind)` — Thêm phần lời mới.
- [217:3](../components/song-form.tsx#L217) ↳ SongForm → `updatePart(id, patch)` — Sửa trường của một phần lời.
- [223:3](../components/song-form.tsx#L223) ↳ SongForm → `changePartKind(part, nextKind)` — Thay loại phần lời.
- [233:3](../components/song-form.tsx#L233) ↳ SongForm → `removePart(id)` — Loại phần lời khỏi bản nháp.
- [239:3](../components/song-form.tsx#L239) ↳ SongForm → `fillSampleSong()` — Điền dữ liệu bài hát mẫu.
- [270:3](../components/song-form.tsx#L270) ↳ SongForm → `handleSave()` — Điều phối tải PDF và lưu biểu mẫu thánh ca.
- [1144:1](../components/song-form.tsx#L1144) `ChipGroup({ label, hint, options, selected, onToggle, })` — Hiển thị nhóm lựa chọn dạng thẻ.
- [1187:1](../components/song-form.tsx#L1187) `ChecklistBadge({ done, label, optional = false, })` — Thể hiện trạng thái hoàn thành của một tiêu chí.
- [1213:1](../components/song-form.tsx#L1213) `SummaryRow({ label, value })` — Dựng một hàng tóm tắt thông tin.

## components/song-library.tsx

- [41:1](../components/song-library.tsx#L41) `SongLibrary({ songs, currentUserId, canModerate = false, tableMissing, initialSelectedSongId, })` — Hiển thị danh sách và thao tác trên thánh ca.
- [149:3](../components/song-library.tsx#L149) ↳ SongLibrary → `executeDelete(song, downloadFirst)` — Thực hiện xóa bài hát theo lựa chọn người dùng.

## components/song-pdf-uploader.tsx

- [9:1](../components/song-pdf-uploader.tsx#L9) `formatPdfBytes(bytes)` — Định dạng dung lượng PDF.
- [18:1](../components/song-pdf-uploader.tsx#L18) `SongPdfUploader({ value, existingPdfUrl, removeExistingPdf = false, saveActionLabel = "Lưu bài hát", disabled = false, statusM)` — Khung chọn tệp PDF cục bộ (chỉ giữ trên trình duyệt, CHƯA tải lên Bunny Storage cho tới khi người dùng bấm "Lưu bài hát" / "Lưu thay đổi" — tránh 100% tệp rác). Ở chế độ chỉnh sửa, hiển thị thêm tệp PDF hiện đang lưu trên Bunny và cho phép đổi/gỡ.
- [52:3](../components/song-pdf-uploader.tsx#L52) ↳ SongPdfUploader → `handleSelectFile(file)` — Xử lý chọn tệp bản nhạc.
- [74:3](../components/song-pdf-uploader.tsx#L74) ↳ SongPdfUploader → `handleDrop(event)` — Tiếp nhận tệp thả vào vùng tải của component tương ứng.

## components/user-menu.tsx

- [9:1](../components/user-menu.tsx#L9) `UserMenu({ variant = "inline" })` — Server Component: đọc người dùng hiện tại (phụ thuộc request) — cần đặt trong <Suspense>.
- [60:1](../components/user-menu.tsx#L60) `UserMenuSkeleton({ variant = "inline" })` — Dựng khung chờ cho nội dung tương ứng trong lúc tải.

## components/user-theme-client-sync.tsx

- [13:1](../components/user-theme-client-sync.tsx#L13) `UserThemeClientSync({ favoriteColor, userId, })` — Đồng bộ màu yêu thích của tài khoản đang đăng nhập lên biến CSS toàn cục (`:root`) ngay trên trình duyệt.

## eslint.config.mjs

Không có triển khai hàm có tên.

## lib/account.ts

- [110:1](../lib/account.ts#L110) `readStringMeta(meta, keys)` — Lấy giá trị chuỗi từ metadata hồ sơ.
- [118:1](../lib/account.ts#L118) `getFileExtension(fileName)` — Tách đuôi tên tệp.
- [124:1](../lib/account.ts#L124) `detectFileKind(fileName, contentType, objectPath)` — Phân loại kiểu tệp đã tải.
- [132:1](../lib/account.ts#L132) `detectFileCategory(objectPath, userId)` — Phân nhóm tệp theo mục đích sử dụng.
- [146:1](../lib/account.ts#L146) `isObjectPathOwnedByUser(objectPath, userId)` — Kiểm tra một objectPath có thuộc quyền sở hữu hợp lệ của `userId` hay không.
- [158:1](../lib/account.ts#L158) `collectSectionBunnyPaths(sections)` — Gom đường dẫn Bunny từ nội dung một mục.
- [172:1](../lib/account.ts#L172) `getAccountOverview()` — Tải toàn bộ thông tin tài khoản, thống kê dữ liệu và danh sách tất cả tệp tin (hình ảnh slide, hình ảnh section, tờ nhạc PDF) mà người dùng đã tải lên, đồng thời đối chiếu liên kết thực tế với các bản ghi trên Supabase để nhận diện tệp thừa.
- [249:25](../lib/account.ts#L249) ↳ getAccountOverview → `registerUsage(objectPath, link)` — Ghi nhận nơi tệp đang được dùng để hiển thị trong tài khoản.

## lib/admin.ts

- [129:1](../lib/admin.ts#L129) `extractOwnerIdFromBunnyPath(objectPath)` — Lấy mã chủ sở hữu theo cấu trúc đường dẫn kho.
- [142:1](../lib/admin.ts#L142) `toNumber(val)` — Đưa dữ liệu thống kê về số.
- [152:1](../lib/admin.ts#L152) `getAdminOverview()` — Tải dữ liệu cho trang `/admin`: Admin thấy toàn bộ hệ thống & tài khoản; Quản trị viên (moderator) chỉ thấy phần kiểm duyệt nội dung.

## lib/auth.ts

- [32:1](../lib/auth.ts#L32) `getCurrentUser()` — Đọc người dùng đang đăng nhập kèm ảnh đại diện và màu yêu thích từ `public.profiles`. Phụ thuộc request nên phải gọi bên trong <Suspense>. `use cache: private` cho phép đọc cookies và dùng thời gian (Supabase kiểm tra hạn token) trong lúc prerender/prefetch; kết quả chỉ được giữ theo từng phiên, không lưu chung trên server.
- [120:1](../lib/auth.ts#L120) `getUserRole(userId)` — Đọc vai trò hiện tại của tài khoản từ `public.profiles` (`admin` | `moderator` | `member`).
- [145:1](../lib/auth.ts#L145) `isAdminUser(userId)` — Kiểm tra tài khoản hiện tại có quyền Admin tối cao (`role = 'admin'`) hay không.
- [151:1](../lib/auth.ts#L151) `isModeratorOrAdmin(userId)` — Kiểm tra tài khoản hiện tại có quyền Quản trị viên nội dung (`moderator`) hoặc `admin` hay không.
- [161:1](../lib/auth.ts#L161) `resolveProfileDisplayNames(userIds, fallbackUsers)` — Tra cứu tên hiển thị (`display_name`) từ bảng `public.profiles` theo danh sách UUID. Dùng RPC `get_profile_display_names` (SECURITY DEFINER) để đọc được tên tác giả của bài hát/kinh công khai mà không để lộ thông tin cá nhân khác (email, số điện thoại, ngày sinh...).

## lib/bunny-storage.ts

- [50:1](../lib/bunny-storage.ts#L50) `getBunnyStorageConfig()` — Đọc cấu hình Bunny Storage từ biến môi trường server-side. Trả về `null` nếu chưa cấu hình đủ 3 biến bắt buộc: - BUNNY_STORAGE_ZONE - BUNNY_STORAGE_ACCESS_KEY - BUNNY_CDN_BASE_URL (Tùy chọn: BUNNY_STORAGE_REGION, khuyến nghị `sg` cho Việt Nam)
- [71:1](../lib/bunny-storage.ts#L71) `isBunnyStorageConfigured()` — Kiểm tra có đủ cấu hình kho Bunny.
- [75:1](../lib/bunny-storage.ts#L75) `sanitizeObjectPath(objectPath)` — Chuẩn hóa đường dẫn đối tượng trong kho.
- [88:1](../lib/bunny-storage.ts#L88) `uploadToBunnyStorage(options)` — Tải một buffer nhị phân (PDF hoặc Hình ảnh) lên Bunny Edge Storage qua HTTP PUT. Tự động đính kèm SHA-256 `Checksum` để Bunny kiểm chứng toàn vẹn dữ liệu trên đường truyền.
- [138:1](../lib/bunny-storage.ts#L138) `downloadFromBunnyStorage(objectPath)` — Tải nội dung nhị phân của một tệp trực tiếp từ Bunny Storage (dùng khi nhân đôi ảnh cho slide mới).
- [160:1](../lib/bunny-storage.ts#L160) `deleteFromBunnyStorage(objectPath)` — Xóa tệp khỏi Bunny Storage (hữu ích khi rollback lỗi lưu hoặc khi người dùng xóa bài hát).
- [181:1](../lib/bunny-storage.ts#L181) `deleteDirectoryFromBunnyStorage(dirPath)` — Xóa đệ quy toàn bộ một thư mục (và mọi tệp bên trong) trên Bunny Storage bằng HTTP DELETE có dấu `/` ở cuối. Ràng buộc an toàn: chỉ chấp nhận đường dẫn có tối thiểu 2 cấp thư mục (VD: `mass-images/{userId}/{slideId}`) để tránh bao giờ xóa nhầm thư mục gốc.
- [210:1](../lib/bunny-storage.ts#L210) `listBunnyFilesRecursive(rootDirPath, maxDepth)` — Liệt kê đệ quy toàn bộ các tệp bên trong một thư mục trên Bunny Storage (VD: `mass-images/{userId}` hoặc `songs/pdfs/{userId}`). Trả về `[]` nếu thư mục chưa tồn tại.
- [223:3](../lib/bunny-storage.ts#L223) ↳ listBunnyFilesRecursive → `walk(currentDir, depth)` — Duyệt đệ quy thư mục kho để thu thập tệp.
- [275:1](../lib/bunny-storage.ts#L275) `extractBunnyObjectPathFromUrl(publicUrl)` — Trích xuất `objectPath` nội bộ trên Bunny Storage từ URL CDN công khai (chỉ chấp nhận đúng domain `BUNNY_CDN_BASE_URL`).
- [299:1](../lib/bunny-storage.ts#L299) `buildSafeStorageSlug(raw, fallback)` — Chuyển tên bài hát / tên tệp tiếng Việt sang slug ASCII an toàn cho URL trên Bunny CDN.
- [307:1](../lib/bunny-storage.ts#L307) `buildDatedImageFileName(ext, date)` — Tạo tên tệp hình ảnh chuẩn hóa theo định dạng `ddmmyyyy-{id}.{ext}` (theo múi giờ Việt Nam), VD: `21112026-7f3a9c12.jpg`.
- [326:1](../lib/bunny-storage.ts#L326) `sanitizePreservedPdfFileName(rawFileName, fallbackBase)` — Giữ nguyên tên tệp PDF gốc người dùng tải lên, chỉ loại bỏ ký tự đường dẫn nguy hiểm (`/\?*#<>:|"`), bảo đảm luôn kết thúc bằng `.pdf`.
- [337:1](../lib/bunny-storage.ts#L337) `bunnyFileExists(objectPath)` — Kiểm tra một đường dẫn tệp đã tồn tại trên Bunny Storage hay chưa (tránh ghi đè tệp trùng tên).

## lib/demo-data.ts

Không có triển khai hàm có tên.

## lib/export-pptx.ts

- [36:1](../lib/export-pptx.ts#L36) `toPptxHex(color, fallback)` — Chuyển mã màu #HEX sang dạng 6 ký tự in hoa không có dấu # cho PptxGenJS.
- [43:1](../lib/export-pptx.ts#L43) `angleToSvgGradientCoords(angleDeg)` — Tính tọa độ (x1, y1, x2, y2) theo phần trăm cho thẻ <linearGradient> từ góc độ CSS (0-360deg).
- [52:1](../lib/export-pptx.ts#L52) `resolvePptxTheme(themeId, customTheme)` — Chọn màu và nền phù hợp khi xuất PowerPoint.
- [78:24](../lib/export-pptx.ts#L78) ↳ resolvePptxTheme → `bgGradientSvg(w, h)` — Dựng SVG nền chuyển sắc cho biến thể giao diện tương ứng.
- [87:24](../lib/export-pptx.ts#L87) ↳ resolvePptxTheme → `bgGradientSvg(w, h)` — Dựng SVG nền chuyển sắc cho biến thể giao diện tương ứng.
- [96:24](../lib/export-pptx.ts#L96) ↳ resolvePptxTheme → `bgGradientSvg(w, h)` — Dựng SVG nền chuyển sắc cho biến thể giao diện tương ứng.
- [113:1](../lib/export-pptx.ts#L113) `renderGradientDataUrl(svgBuilder, widthPx, heightPx)` — Kết xuất nền chuyển sắc thành URL dữ liệu.
- [124:1](../lib/export-pptx.ts#L124) `loadImageBuffer(imageUrl)` — Nạp dữ liệu nhị phân của ảnh cho bộ xuất.
- [138:1](../lib/export-pptx.ts#L138) `hexToRgb(hex)` — Tách màu HEX thành ba kênh RGB.
- [151:1](../lib/export-pptx.ts#L151) `renderCompositedBackgroundDataUrl(themeColors, widthPx, heightPx, bgImage)` — Hòa trộn ảnh nền (có độ trong suốt `opacity` 0–100% và chế độ `cover`/`contain`) lên trên nền màu/gradient của slide để file PowerPoint xuất ra giống hệt 100% bản xem trước trên web.
- [225:1](../lib/export-pptx.ts#L225) `prepareSlideImageDataUrl(imageUrl, widthPx, heightPx, fit)` — Chuẩn hóa ảnh slide (từ Data URL hoặc HTTPS Supabase Storage) về đúng tỉ lệ khung chiếu (16:9 hoặc 4:3) theo chế độ `cover` (phủ kín) hoặc `contain` (vừa khung, nền trong suốt) để khớp 100% với bản xem trước web.
- [263:1](../lib/export-pptx.ts#L263) `slugifyFileName(title, celebrationDate)` — Chuẩn hóa tên tệp PowerPoint để tải về.
- [273:1](../lib/export-pptx.ts#L273) `sanitizePptxDuplicateParagraphProps(buffer)` — Khắc phục lỗi của pptxgenjs@4.0.0 khi render nhiều text run trong cùng 1 đoạn (<a:p>): thư viện chèn thừa thẻ <a:pPr> sau thẻ </a:r>, khiến PowerPoint cảnh báo lỗi định dạng.
- [293:1](../lib/export-pptx.ts#L293) `generateMassPptxBuffer(mass, songs)` — Tạo file PowerPoint (.pptx) dạng Buffer trên server khớp 1:1 về tọa độ, font Arial, cỡ chữ (pt) và khoảng cách dòng (pt) với bản xem trước web.
- [310:31](../lib/export-pptx.ts#L310) ↳ generateMassPptxBuffer → `getGradientForTheme(tId, cTheme, colors)` — Lấy nền chuyển sắc cần dùng cho giao diện đang xuất.

## lib/format.ts

- [6:1](../lib/format.ts#L6) `isValidUuid(value)` — Kiểm tra định dạng UUID.
- [11:1](../lib/format.ts#L11) `formatDateTimeVi(iso)` — Định dạng ISO timestamp sang `HH:mm · dd/MM/yyyy` theo múi giờ Việt Nam.
- [24:15](../lib/format.ts#L24) ↳ formatDateTimeVi → `get(type)` — Lấy thành phần ngày giờ theo loại khi định dạng.
- [29:1](../lib/format.ts#L29) `formatIsoDateVi(isoDate, fallback)` — Chuyển chuỗi ngày `YYYY-MM-DD` sang định dạng `dd/MM/yyyy`.
- [37:1](../lib/format.ts#L37) `formatFileSize(bytes, options)` — Định dạng dung lượng byte sang chuỗi đọc thân thiện (B / KB / MB / GB).
- [58:1](../lib/format.ts#L58) `getFileNameFromUrl(url, fallback)` — Trích xuất tên tệp đã giải mã từ một URL (có giá trị dự phòng khi URL không hợp lệ).
- [69:1](../lib/format.ts#L69) `slugifyVi(input, fallback, maxLength)` — Chuyển chuỗi tiếng Việt sang slug ASCII an toàn cho đường dẫn lưu trữ & tên tệp tải về.
- [83:1](../lib/format.ts#L83) `extractFilenameFromDisposition(disposition, fallback)` — Đọc tên tệp từ header `Content-Disposition` (ưu tiên `filename*` UTF-8 rồi tới `filename`).
- [97:1](../lib/format.ts#L97) `triggerBlobDownload(blob, fileName)` — Kích hoạt tải tệp Blob về máy trên trình duyệt và tự động giải phóng Object URL.

## lib/image-processor.ts

- [60:3](../lib/image-processor.ts#L60) `constructor(code, message)` — Khởi tạo lỗi xử lý ảnh với mã và thông báo.
- [78:1](../lib/image-processor.ts#L78) `detectRealTransparency(rawAlphaBuffer)` — Kiểm tra xem ảnh có thực sự chứa điểm ảnh trong suốt hay không. Rất nhiều ảnh PNG xuất từ Canva/Photoshop khai báo `hasAlpha = true` nhưng mọi pixel đều đục (alpha = 255); phát hiện chính xác giúp chuyển sang MozJPEG/WebP giảm 70–90% dung lượng mà không mất bất kỳ chi tiết nào.
- [99:1](../lib/image-processor.ts#L99) `encodeMozJpeg(basePngBuffer, quality, flattenBg)` — Mã hóa MozJPEG chất lượng cao nhất với trellis quantisation + progressive scans.
- [118:1](../lib/image-processor.ts#L118) `encodeWebp(basePngBuffer, quality, hasAlpha)` — Mã hóa WebP tối ưu nén cao (hỗ trợ cả ảnh đục lẫn ảnh có nền trong suốt alpha).
- [133:1](../lib/image-processor.ts#L133) `binarySearchMaxQuality(encode, minQ, maxQ, maxBytes)` — Tìm kiếm nhị phân (binary search) mức chất lượng CAO NHẤT trong `[minQ, maxQ]` sao cho dung lượng sau nén `<= maxBytes`. Luôn ưu tiên chất lượng cao nhất có thể trong ngân sách.
- [179:1](../lib/image-processor.ts#L179) `validateAndCompressImage(input, options)` — Module kiểm tra hợp lệ và nén hình ảnh chuẩn Full HD (`1920×1080`) dưới 1MB: 1. Xác thực định dạng thật bằng bộ giải mã libvips (không tin mù MIME header), tự xoay theo EXIF, chuẩn hóa màu sRGB. 2. Chuẩn hóa kích thước tối đa Full HD (`1920×1080`, giữ nguyên tỷ lệ khung hình, không phóng to ảnh nhỏ). 3. Tự phát hiện ảnh có nền trong suốt thực sự hay không để chọn bộ mã hóa tối ưu: - Ảnh đục (ảnh bìa, ảnh nền): ưu tiên MozJPEG (tìm kiếm nhị phân chất lượng cao nhất ≤ 1MB, mặc định Q=90), chỉ chuyển sang WebP khi ảnh quá phức tạp để vẫn giữ trọn độ phân giải Full HD. - Ảnh trong suốt (logo, khung trang trí): giữ PNG lossless nếu ≤ 1MB, nếu lớn hơn chuyển sang WebP alpha Full HD. 4. Tầng dự phòng cuối (chỉ kích hoạt với ảnh nhiễu nhân tạo cực đoan): giảm nhẹ kích thước theo bậc nhỏ cho tới khi ≤ 1MB.
- [244:20](../lib/image-processor.ts#L244) ↳ validateAndCompressImage → `finalize(buffer, format, quality, width, height)` — Đóng gói kết quả nén ảnh và thông tin đầu ra.

## lib/payload-normalizer.ts

- [64:1](../lib/payload-normalizer.ts#L64) `normalizeMultilineText(value)` — Chuẩn hóa văn bản nhiều dòng: thống nhất \n, xóa khoảng trắng thừa cuối dòng và gộp dòng trống dư.
- [74:1](../lib/payload-normalizer.ts#L74) `normalizeSlideBody(value)` — Chuẩn hóa văn bản thân trang trước khi lưu.
- [78:1](../lib/payload-normalizer.ts#L78) `deduplicateStrings(items)` — Loại các chuỗi trùng lặp.
- [92:1](../lib/payload-normalizer.ts#L92) `normalizeCustomTheme(theme)` — Chuẩn hóa thiết lập giao diện tùy biến.
- [109:1](../lib/payload-normalizer.ts#L109) `normalizeBackgroundImage(bg, transformUrl)` — Chuẩn hóa cấu hình ảnh nền.
- [127:1](../lib/payload-normalizer.ts#L127) `normalizeTextStyle(style, legacyTextProps)` — Chuẩn hóa định dạng văn bản của mục.
- [213:1](../lib/payload-normalizer.ts#L213) `normalizeEditableSlide(slide, sectionTitle, options)` — Chuẩn hóa dữ liệu trang chỉnh sửa trực tiếp.
- [260:1](../lib/payload-normalizer.ts#L260) `normalizeSectionForStorage(section, options)` — Chuẩn hóa một section trước khi lưu lên Supabase (`saved_sections`) hoặc gửi tới API xuất `.pptx`: - Loại bỏ trường trùng lặp, trường legacy (`extraSlides`, `showPartPrefix`, `partOrder` khi đã có `slides`), `customTheme` không dùng tới, và các giá trị mặc định/rỗng gây phình JSONB.
- [364:1](../lib/payload-normalizer.ts#L364) `buildExportPptxPayload(mass, songLookup)` — Đóng gói payload tối giản cho `POST /api/export-pptx`: 1) Chỉ giữ các trường cần thiết cho việc dựng file PowerPoint (bỏ toàn bộ metadata UI/DB). 2) Chỉ gửi các bài hát thật sự cần (những section bài hát cũ chưa có `slides`) thay vì gửi toàn bộ thư viện 200+ bài! 3) Khử trùng lặp ảnh nội tuyến (Data URL / URL dài lặp lại trên nhiều slide) sang bảng `assets`.
- [369:31](../lib/payload-normalizer.ts#L369) ↳ buildExportPptxPayload → `deduplicateImageUrl(url)` — Gom ảnh trùng vào bảng tài nguyên của yêu cầu xuất.
- [436:1](../lib/payload-normalizer.ts#L436) `hydrateExportPptxPayload(payload)` — Giải nén & chuẩn hóa payload nhận được tại server route `POST /api/export-pptx`.
- [438:27](../lib/payload-normalizer.ts#L438) ↳ hydrateExportPptxPayload → `resolveAssetUrl(url)` — Khôi phục URL từ tham chiếu trong bảng tài nguyên.
- [480:1](../lib/payload-normalizer.ts#L480) `normalizeSongLyrics(value)` — Chuẩn hóa lời của từng phần bài hát (Phiên khúc / Điệp khúc / Coda): - Xóa toàn bộ ký tự xuống dòng (\r, \n) để mỗi câu/phần hát là 1 dòng xuyên suốt. - Gộp mọi khoảng trắng dư (nhiều space, tab, NBSP) thành đúng 1 dấu cách và xóa khoảng trắng đầu cuối.
- [485:1](../lib/payload-normalizer.ts#L485) `normalizeSongPayload(input)` — Chuẩn hóa dữ liệu bài hát trước khi gửi lên Server Action `createSong` / `updateSong`.
- [514:1](../lib/payload-normalizer.ts#L514) `normalizePrayerPayload(input)` — Chuẩn hóa dữ liệu kinh trước khi gửi lên Server Action `createPrayer` / `updatePrayer`.

## lib/pdf-processor.ts

- [50:1](../lib/pdf-processor.ts#L50) `hasPdfMagicHeader(bytes)` — Kiểm tra nhanh chữ ký nhị phân `%PDF-` trong 1024 byte đầu tiên.
- [57:1](../lib/pdf-processor.ts#L57) `hasPdfEofMarker(bytes)` — Kiểm tra dấu kết thúc `%%EOF` ở cuối tệp để phát hiện PDF tải dở / bị cắt cụt.
- [69:1](../lib/pdf-processor.ts#L69) `validatePdfBuffer(input)` — Kiểm tra tính khả dụng của tệp PDF trước khi nén & lưu trữ: - Định dạng nhị phân chuẩn (%PDF- & %%EOF), không quá 30MB. - Không bị khóa mật khẩu / mã hóa. - Đọc được toàn bộ cấu trúc trang (1–30 trang), không hỏng/lỗi luồng dữ liệu.
- [91:25](../lib/pdf-processor.ts#L91) ↳ validatePdfBuffer → `error()` — Tiếp nhận thông báo lỗi từ bộ xử lý PDF.
- [91:44](../lib/pdf-processor.ts#L91) ↳ validatePdfBuffer → `warning()` — Tiếp nhận cảnh báo từ bộ xử lý PDF.
- [179:1](../lib/pdf-processor.ts#L179) `isNearGrayscaleRgb(pixels, width, height)` — Phát hiện trang nhạc đen trắng / xám (tờ nhạc phổ thông) bằng lấy mẫu pixel nhanh: nếu >= 98% pixel có sai lệch R/G/B <= 18 thì mã hóa Grayscale giúp giảm ~35-45% dung lượng mà giữ nét 300 PPI.
- [203:1](../lib/pdf-processor.ts#L203) `computePageTargetScale(widthPt, heightPt, targetPpi)` — Tính kích thước mục tiêu (pixel) theo PPI và trần A4 300 PPI (2480 × 3508 px).
- [214:1](../lib/pdf-processor.ts#L214) `encodeRenderedPageToJpeg(rgbBuffer, width, height, grayscale, quality, scaleFactor)` — Mã hóa ảnh kết xuất của một trang thành JPEG.
- [245:1](../lib/pdf-processor.ts#L245) `assembleJpegsToPdf(pages)` — Ghép ảnh trang thành tài liệu PDF.
- [270:1](../lib/pdf-processor.ts#L270) `compressPdfForStorage(input)` — Xác thực & nén PDF tờ nhạc tối ưu cho lưu trữ trên Bunny Storage: 1) Kiểm tra toàn diện PDF có khả dụng không (`validatePdfBuffer`). 2) Nếu PDF gốc (hoặc sau nén không mất dữ liệu `useObjectStreams`) đã <= 200 KB/trang -> giữ nguyên nét vector! 3) Nếu vượt 200 KB/trang -> render ở chuẩn 300 PPI (tối đa A4 2480 × 3508 px) bằng MuPDF WASM, tự phát hiện tờ nhạc đen trắng (Grayscale) và nén MozJPEG thích ứng theo ngân sách 200 KB × số trang.

## lib/pending-images.ts

- [14:1](../lib/pending-images.ts#L14) `validateLocalImageFile(file)` — Kiểm tra tệp ảnh được chọn tại máy.
- [25:1](../lib/pending-images.ts#L25) `registerPendingImageFile(file)` — Đăng ký ảnh cục bộ để xem trước tức thì bằng `blob:` URL mà chưa tải lên server.
- [31:1](../lib/pending-images.ts#L31) `isPendingImageUrl(url)` — Xác định URL ảnh đang chờ xử lý.
- [35:1](../lib/pending-images.ts#L35) `revokePendingImageUrl(blobUrl)` — Giải phóng URL tạm khi không còn dùng.
- [46:1](../lib/pending-images.ts#L46) `collectImageUrlsFromSections(sections)` — Gom tất cả URL ảnh (ảnh bìa + ảnh nền slide) hiện đang dùng trong danh sách section.
- [55:1](../lib/pending-images.ts#L55) `countPendingImagesInSections(sections)` — Đếm ảnh chưa tải trong danh sách mục.
- [64:1](../lib/pending-images.ts#L64) `rollbackUploadedImages(objectPaths)` — Gọi API xóa các tệp vừa tải lên Bunny để rollback sạch sẽ nếu bước lưu DB bị lỗi.
- [82:1](../lib/pending-images.ts#L82) `uploadPendingImagesForSections(sections, options)` — Tải toàn bộ các ảnh cục bộ (`blob:`) còn đang chờ trong `sections` lên Bunny Storage theo cấu trúc `{userId}/{slideId}/{image}` (hoặc `{userId}/sections/{sectionId}/{image}`), tự động khử trùng lặp nếu 1 ảnh được gắn cho nhiều slide, và rollback sạch nếu tải lỗi giữa chừng.
- [149:1](../lib/pending-images.ts#L149) `readFileAsDataUrl(file)` — Đọc tệp trình duyệt thành Data URL.
- [152:21](../lib/pending-images.ts#L152) ↳ readFileAsDataUrl → `reader.onload()` — Trả dữ liệu khi FileReader đọc xong.
- [156:22](../lib/pending-images.ts#L156) ↳ readFileAsDataUrl → `reader.onerror()` — Báo lỗi đọc tệp cục bộ.
- [161:1](../lib/pending-images.ts#L161) `loadImageElement(src)` — Nạp ảnh vào phần tử ảnh của trình duyệt.
- [164:18](../lib/pending-images.ts#L164) ↳ loadImageElement → `img.onload()` — Hoàn tất lời hứa khi tải được ảnh.
- [165:19](../lib/pending-images.ts#L165) ↳ loadImageElement → `img.onerror()` — Báo lỗi khi trình duyệt không nạp được ảnh.
- [174:1](../lib/pending-images.ts#L174) `optimizeLocalImageForExportDataUrl(file, existingBlobUrl)` — Thu gọn ảnh cục bộ về đúng độ phân giải Full HD (≤ 1920×1080) ngay trên trình duyệt trước khi nhúng vào payload xuất `.pptx`, giúp giảm dung lượng từ hàng chục MB xuống ~150–350KB mà vẫn sắc nét 1:1.
- [228:1](../lib/pending-images.ts#L228) `inlinePendingImagesForExport(mass)` — Chuyển tạm các ảnh cục bộ (`blob:`) sang Data URL đã tối ưu Full HD trong bộ nhớ trình duyệt để xuất `.pptx` ngay cả khi người dùng chưa bấm Lưu slide.

## lib/pptmass-types.ts

Không có triển khai hàm có tên.

## lib/prayers.ts

- [21:1](../lib/prayers.ts#L21) `mapPrayerRow(row, displayNames)` — Ánh xạ hàng dữ liệu thành Prayer.
- [34:1](../lib/prayers.ts#L34) `listPrayers(limit)` — Lấy danh sách các kinh từ Supabase (gọi bên trong <Suspense>).

## lib/presentation.ts

- [67:1](../lib/presentation.ts#L67) `getPresentationChannelName(sessionId)` — Sinh tên kênh theo mã phiên trình chiếu.
- [75:1](../lib/presentation.ts#L75) `buildPresentationDeck(mass, songLookup)` — Biên dịch toàn bộ các section của bài Thánh lễ thành một bộ slide hoàn chỉnh, phẳng, tự chứa đủ giao diện/màu sắc/font chữ/ảnh nền để trình chiếu tức thì không cần tính lại.
- [130:1](../lib/presentation.ts#L130) `findGlobalSlideIndex(deck, sectionId, slideIndexInSection)` — Tìm vị trí slide toàn cục (0-based) tương ứng với section và trang đang chọn trong trình soạn thảo.

## lib/saved-sections.ts

- [22:1](../lib/saved-sections.ts#L22) `mapSavedSectionRow(row, displayNames)` — Ánh xạ hàng dữ liệu thành mẫu SavedSection.
- [39:1](../lib/saved-sections.ts#L39) `listSavedSections(limit)` — Lấy danh sách section đã lưu của chính người đang đăng nhập (gọi bên trong <Suspense>).

## lib/section-media.ts

- [4:1](../lib/section-media.ts#L4) `collectImageUrlsFromSections(sections)` — Thu thập toàn bộ URL ảnh (ảnh chính của section Hình ảnh + ảnh nền từng slide) từ danh sách `MassSection`.
- [23:1](../lib/section-media.ts#L23) `replaceImageUrlsInSections(sections, urlMap, options)` — Thay thế bất biến toàn bộ URL ảnh và ảnh nền trong danh sách `MassSection` theo bảng ánh xạ `urlMap`.
- [30:18](../lib/section-media.ts#L30) ↳ replaceImageUrlsInSections → `lookup(raw)` — Tra URL thay thế cho ảnh trong mục.
- [61:1](../lib/section-media.ts#L61) `findCoverImageUrl(sections)` — Tìm URL ảnh bìa đại diện đầu tiên của bài trình chiếu (ưu tiên `Ảnh bìa lễ`, rồi tới ảnh bất kỳ).

## lib/server-actions.ts

- [7:1](../lib/server-actions.ts#L7) `getRequestOrigin()` — Lấy origin hiện tại từ request headers (dùng làm `redirectTo` cho email xác thực / đặt lại mật khẩu).
- [17:1](../lib/server-actions.ts#L17) `requireAuthorizedUser(allowedRoles)` — Kiểm tra phiên đăng nhập và vai trò được phép (trả về `null` nếu chưa đăng nhập hoặc không đủ quyền).
- [25:1](../lib/server-actions.ts#L25) `deleteSongPdfFromBunny(pdfUrl)` — Xóa tệp PDF tờ nhạc thuộc thư mục `songs/pdfs/` trên Bunny Storage (bỏ qua nếu không thuộc CDN của hệ thống).

## lib/slide-utils.ts

- [67:1](../lib/slide-utils.ts#L67) `normalizeSlidePadding(padding)` — Chuẩn hóa bốn cạnh vùng đệm slide.
- [71:17](../lib/slide-utils.ts#L71) ↳ normalizeSlidePadding → `clamp(val, fallback, max)` — Giới hạn giá trị trong khoảng hợp lệ.
- [83:1](../lib/slide-utils.ts#L83) `isDefaultSlidePadding(padding)` — So sánh vùng đệm với mặc định.
- [94:1](../lib/slide-utils.ts#L94) `normalizeAspectRatio(value)` — Chuẩn hóa tỷ lệ trang chiếu.
- [98:1](../lib/slide-utils.ts#L98) `findSlidePaddingPreset(padding)` — Tìm thiết lập lề có sẵn tương ứng.
- [110:1](../lib/slide-utils.ts#L110) `resolveEffectiveSectionTheme(section, fallbackThemeId, fallbackCustomTheme)` — Xác định giao diện hiệu lực cho một section (section Hình ảnh luôn tách biệt trên nền trắng `pure-white`).
- [128:1](../lib/slide-utils.ts#L128) `resolveSectionSlidePadding(section, massPadding)` — Xác định lề thực tế của mục và giá trị kế thừa từ bài.
- [147:1](../lib/slide-utils.ts#L147) `getSlideDimensions(aspectRatio)` — Kích thước chuẩn của PowerPoint: LAYOUT_WIDE (13.333" x 7.5" = 1280x720px) và LAYOUT_4x3 (10" x 7.5" = 960x720px).
- [155:1](../lib/slide-utils.ts#L155) `getSlideLayoutBoxes(aspectRatio, hasHeading, hasBody, padding)` — Tọa độ hộp Tiêu đề và Nội dung tính theo inch — dùng chung 1:1 giữa xem trước web và file .pptx.
- [268:1](../lib/slide-utils.ts#L268) `normalizeHexColor(value, fallback)` — Chuẩn hóa mã màu HEX.
- [275:1](../lib/slide-utils.ts#L275) `getCustomThemeBackgroundStyle(custom)` — Sinh kiểu nền phẳng hoặc chuyển sắc cho web.
- [284:1](../lib/slide-utils.ts#L284) `resolveSlideTheme(themeId, customTheme)` — Chọn thông số giao diện dùng để hiển thị trang.
- [336:1](../lib/slide-utils.ts#L336) `getSlideFontOption(font)` — Tra thông tin phông chữ hỗ trợ.
- [345:1](../lib/slide-utils.ts#L345) `clampSlideFontPt(pt)` — Giới hạn cỡ chữ thân trang theo point.
- [350:1](../lib/slide-utils.ts#L350) `clampTitleFontPt(pt)` — Giới hạn cỡ chữ tiêu đề theo point.
- [355:1](../lib/slide-utils.ts#L355) `clampLineSpacingPt(pt, fontSizePt)` — Giới hạn khoảng cách dòng theo point.
- [363:1](../lib/slide-utils.ts#L363) `getSlideTypography(fontSize, customFontSizePt, customLineSpacingPt)` — Cỡ chữ & khoảng cách dòng tính bằng Point (pt) chuẩn dùng đồng bộ cho cả web (1280x720 / 960x720) và PowerPoint.
- [388:1](../lib/slide-utils.ts#L388) `getTitleTypography(fontSize, customFontSizePt, customLineSpacingPt)` — Cỡ chữ tiêu đề tính bằng Point (pt) chuẩn dùng đồng bộ cho cả web và PowerPoint.
- [436:1](../lib/slide-utils.ts#L436) `cloneEditableSlides(slides, prefixId)` — Sao chép các trang có thể biên tập.
- [446:1](../lib/slide-utils.ts#L446) `cloneSectionWithNewId(section, newId, options)` — Nhân bản sâu một section với ID mới (dùng cho Nhân đôi hoặc chèn từ Section đã lưu).
- [501:1](../lib/slide-utils.ts#L501) `getUsableBodyWidthPt(aspectRatio, fontFamily, padding)` — Bề rộng khả dụng thực tế (tính bằng pt) của khung nội dung, dùng thống nhất 1 nguồn giữa chia slide ban đầu và reflow 2 chiều.
- [513:1](../lib/slide-utils.ts#L513) `getNaturalSlideLineCapacity(fontSize, aspectRatio, hasHeading, customFontSizePt, customLineSpacingPt, padding)` — Tính sức chứa số dòng hiển thị tối đa của bodyBox dựa trên chiều cao thực tế (pt) và lineSpacingPt.
- [529:1](../lib/slide-utils.ts#L529) `estimateArialBoldCharFactor(char)` — Tỉ lệ bề rộng thực tế của từng ký tự theo bảng metrics TrueType Arial Bold chuẩn (arialbd.ttf, unitsPerEm = 2048).
- [574:1](../lib/slide-utils.ts#L574) `estimateArialBoldWidthPt(text, fontSizePt)` — Ước lượng chiều ngang chữ Arial đậm theo point.
- [587:1](../lib/slide-utils.ts#L587) `countWrappedLinesForParagraph(paragraph, maxWidthPt, fontSizePt)` — Đếm chính xác số dòng hiển thị của một đoạn văn. Khi gặp 1 từ không dấu cách dài vượt 1 dòng, ngắt từng ký tự rời rạc (discrete glyph wrapping) khớp 1:1 với cơ chế `overflow-wrap: break-word` của trình duyệt và PowerPoint.
- [595:25](../lib/slide-utils.ts#L595) ↳ countWrappedLinesForParagraph → `placeLongWord(word)` — Tính cách ngắt từ dài vượt bề rộng dòng.
- [634:1](../lib/slide-utils.ts#L634) `measureVisualLineCount(text, maxWidthPt, fontSizePt)` — Đếm tổng số dòng hiển thị của chuỗi văn bản (có thể gồm nhiều đoạn cách nhau bởi \n).
- [648:1](../lib/slide-utils.ts#L648) `splitTextIntoSlideChunks(text, fontSize, aspectRatio, firstSlideHasHeading, nextSlidesHaveHeading, customFontSizePt, options)` — Chia văn bản thành các slide vừa khít hộp chữ (bodyBox) thông qua cùng động cơ `reflowTextToChunks`: - Dòng trống (\n\n) luôn chủ động ngắt sang slide mới. - Dùng chung 100% logic đo chữ với trình chỉnh sửa trực tiếp nên không bao giờ lệch khi tạo section mới.
- [705:1](../lib/slide-utils.ts#L705) `formatSongPartPrefix(part, allParts)` — Tạo ký hiệu/số câu hiển thị ở đầu mỗi phần bài hát (ĐK:, 1., 2., Coda:, ...).
- [734:1](../lib/slide-utils.ts#L734) `buildDefaultSongPartOrder(parts)` — Mặc định khi thêm bài hát: chỉ chọn sẵn 1 phần Điệp khúc đầu tiên (hoặc phần đầu nếu không có Điệp khúc).
- [741:1](../lib/slide-utils.ts#L741) `buildRepeatChorusOrder(parts)` — Tiện ích nhanh: rải Điệp khúc xen kẽ sau mỗi Phiên khúc để người dùng bấm nếu muốn.
- [762:1](../lib/slide-utils.ts#L762) `resolveSlideVisibility(section, slideItem, slideIndex)` — Xác định trạng thái ẩn/hiện Tiêu đề & Nội dung cho từng slide (thống nhất dùng chung giữa Editor, Reflow & Export PPTX).
- [788:1](../lib/slide-utils.ts#L788) `createEditableSlidesFromSongPart(song, part, style, aspectRatio, idPrefix, firstSlideHasHeading)` — Đổ lời của 1 phần bài hát (Điệp khúc / Phiên khúc) thành danh sách EditableSlideItem. Khi `firstSlideHasHeading = true`, slide đầu tiên hiển thị tiêu đề bài hát, các slide tràn sau ẩn tiêu đề (trừ khi bật `showTitleOnEverySlide`).
- [844:1](../lib/slide-utils.ts#L844) `createEditableSlidesFromSongOrder(song, partOrder, style, aspectRatio, idPrefix, firstSlideHasHeading)` — Đổ danh sách phần hát (partOrder) thành EditableSlideItem[] ban đầu — mặc định hiển thị Tiêu đề ở slide đầu tiên.
- [872:1](../lib/slide-utils.ts#L872) `createEditableSlidesFromPrayer(title, content, style, aspectRatio, idPrefix)` — Đổ nội dung một bài kinh thành EditableSlideItem[] ban đầu (mỗi đoạn tách bởi dòng trống là 1 nhóm luồng riêng).
- [935:1](../lib/slide-utils.ts#L935) `getEffectiveEditableSlides(section, song, aspectRatio)` — Lấy danh sách EditableSlideItem của một section không phải Hình ảnh. - Nếu section đã có `section.slides` → trả trực tiếp 1:1 (KHÔNG tự nhảy chữ!). - Nếu là dữ liệu cũ chưa có `slides` → khởi tạo 1 lần từ `content`/`extraSlides`/`partOrder`.
- [1000:1](../lib/slide-utils.ts#L1000) `tokenizePreserveAll(text)` — Chia văn bản thành đơn vị chảy chữ, giữ cả khoảng trắng.
- [1020:1](../lib/slide-utils.ts#L1020) `getCodePointBoundaries(text, start, end)` — Bước nhảy code-point an toàn (không bao giờ cắt đôi surrogate pair UTF-16).
- [1035:3](../lib/slide-utils.ts#L1035) `reflowTextToChunks(rawFullText, options)` — Chia lại (reflow) một luồng văn bản liên tục thành các slide vừa khít viewport, bảo toàn 100% vị trí ký tự (startOffset..endOffset) để đồng bộ con trỏ và chảy chữ 2 chiều (tràn qua & kéo về).
- [1077:22](../lib/slide-utils.ts#L1077) ↳ reflowTextToChunks → `countLines(text, prefix)` — Đếm số dòng khi thử bố trí đoạn chữ.
- [1092:23](../lib/slide-utils.ts#L1092) ↳ reflowTextToChunks → `activeLimit()` — Chọn sức chứa dòng của trang đang xếp.
- [1093:24](../lib/slide-utils.ts#L1093) ↳ reflowTextToChunks → `activePrefix()` — Lấy tiền tố dùng khi đo trang đang xếp.
- [1094:22](../lib/slide-utils.ts#L1094) ↳ reflowTextToChunks → `fitsActive(candidate)` — Thử nội dung có vừa trang hiện tại không.
- [1205:1](../lib/slide-utils.ts#L1205) `mapGlobalCursorToChunk(chunks, globalCursor, preferStayOnPrev)` — Đổi vị trí con trỏ trong chuỗi chung sang trang và vị trí cục bộ.
- [1240:1](../lib/slide-utils.ts#L1240) `isSlideFlowingFromPrev(slide, prevSlide)` — Nhận diện slide tràn cũ (lưu trước khi có cờ `flowWithPrev`) để tự tương thích chảy chữ 2 chiều.
- [1256:1](../lib/slide-utils.ts#L1256) `reflowEditableSlides(inputSlides, section, aspectRatio, editOp, activeSlideIndex, preserveTrailingSpaceSlideIndex, slidePadding)` — Động cơ chảy chữ 2 chiều (bidirectional reflow) chuẩn PowerPoint/Word cho danh sách slide của section: - Các slide cùng luồng (`flowWithPrev: true`) tự động chảy tràn sang slide mới khi gõ quá dòng/tăng cỡ chữ, VÀ tự động kéo chữ từ slide sau quay về slide trước (xóa slide thừa) khi xóa chữ/giảm cỡ chữ. - Bấm `Delete` ở cuối slide trước hoặc `Backspace` ở đầu slide sau sẽ trực tiếp gỡ ranh giới và nối 2 slide lại.
- [1352:29](../lib/slide-utils.ts#L1352) ↳ reflowEditableSlides → `nextUniqueSlideId(baseId, suffix)` — Cấp mã trang chưa trùng trong quá trình chảy chữ.
- [1587:1](../lib/slide-utils.ts#L1587) `resetFlowBoundariesAfterReorder(original, moved)` — Ngắt cờ `flowWithPrev` tại các vị trí có slide đứng trước thay đổi sau khi sắp xếp lại thứ tự.
- [1608:1](../lib/slide-utils.ts#L1608) `reorderEditableSlides(slides, fromIndex, toIndex)` — Đổi thứ tự trang có thể biên tập.
- [1635:1](../lib/slide-utils.ts#L1635) `reorderEditableSlideCluster(slides, selectedIds, activeId, overId)` — Di chuyển đồng thời cả cụm nhiều slide đang chọn (giữ nguyên thứ tự tương đối bên trong cụm) tới vị trí mục tiêu ứng với `overId` khi kéo thả một lần cả cụm. Tự động ngắt cờ `flowWithPrev` tại các ranh giới có slide đứng trước thay đổi.
- [1678:1](../lib/slide-utils.ts#L1678) `buildSectionSlides(section, song, aspectRatio, slidePadding)` — Chuyển một section thành danh sách các slide xem trước & xuất PowerPoint (luôn bảo đảm không tràn viewport).

## lib/slides.ts

- [56:1](../lib/slides.ts#L56) `mapSlideRowToSummary(row, displayNames)` — Chuyển hàng danh sách sang SavedSlideSummary, chuẩn hóa tỷ lệ và lề.
- [77:1](../lib/slides.ts#L77) `mapSlideRowToMass(row, displayNames)` — Khôi phục bài đầy đủ từ bản ghi, có dự phòng lề cho bài cũ.
- [100:1](../lib/slides.ts#L100) `extractOwnedBunnyPathsFromSections(sections, requiredPrefixes)` — Trích xuất tất cả objectPath trên Bunny Storage thuộc một hoặc nhiều tiền tố cho phép (VD: `mass-images/{userId}/{slideId}/`) đang được tham chiếu trong `sections`.
- [120:1](../lib/slides.ts#L120) `listMySlides(limit)` — Lấy danh sách tóm tắt các bài trình chiếu của người đang đăng nhập (chỉ đọc cột nhẹ, không kéo JSONB `sections`).
- [168:1](../lib/slides.ts#L168) `getMySlideById(id)` — Tải chi tiết một bài trình chiếu thuộc sở hữu của người đang đăng nhập để mở lại trong `/editor?id=...`.

## lib/song-constants.ts

Không có triển khai hàm có tên.

## lib/songs.ts

- [28:1](../lib/songs.ts#L28) `mapSongRow(row, displayNames)` — Ánh xạ hàng dữ liệu thành Song.
- [58:1](../lib/songs.ts#L58) `listSongs(limit)` — Lấy danh sách bài hát từ Supabase (gọi bên trong <Suspense>). Chỉ trả về các bài hát công khai (is_public = true) hoặc do người dùng đang đăng nhập tạo (created_by = user.id).
- [94:1](../lib/songs.ts#L94) `getSongByIdForEdit(songId)` — Lấy chi tiết 1 bài hát thuộc quyền sở hữu của người dùng hiện tại để chỉnh sửa.

## lib/supabase/admin.ts

- [7:1](../lib/supabase/admin.ts#L7) `createAdminClient()` — Tạo Supabase Admin Client bằng Service Role / Secret Key (chỉ chạy trên server). Trả về `null` nếu dự án chưa cấu hình `SUPABASE_SERVICE_ROLE_KEY` hoặc `SUPABASE_SECRET_KEY`.
- [22:1](../lib/supabase/admin.ts#L22) `isSupabaseAdminKeyConfigured()` — Kiểm tra cấu hình URL và khóa quản trị phía server.

## lib/supabase/errors.ts

- [6:1](../lib/supabase/errors.ts#L6) `isMissingTableError(error)` — Kiểm tra lỗi Supabase / PostgREST do bảng chưa được tạo (`PGRST205` / `42P01`).
- [11:1](../lib/supabase/errors.ts#L11) `isMissingColumnError(error)` — Kiểm tra lỗi Supabase / PostgREST do cột chưa tồn tại trong schema (`PGRST204` / `42703`).
- [16:1](../lib/supabase/errors.ts#L16) `isSchemaMismatchError(error)` — Kiểm tra lỗi thiếu bảng, thiếu cột hoặc sai ràng buộc `NOT NULL` do schema chưa cập nhật.
- [21:1](../lib/supabase/errors.ts#L21) `isMissingRpcError(error)` — Kiểm tra lỗi thiếu hàm RPC (`PGRST202`).
- [26:1](../lib/supabase/errors.ts#L26) `isForbiddenRlsError(error)` — Kiểm tra lỗi bị chặn bởi chính sách RLS (`42501`).
- [31:1](../lib/supabase/errors.ts#L31) `extractZodFieldErrors(error)` — Rút gọn danh sách lỗi đầu tiên của từng trường từ `ZodError`.
- [43:1](../lib/supabase/errors.ts#L43) `buildAttachmentHeaders({ contentType, fileName, asciiFallback, })` — Tạo bộ HTTP headers chuẩn cho phản hồi tải tệp đính kèm (hỗ trợ tên UTF-8 tiếng Việt).

## lib/supabase/proxy.ts

- [8:1](../lib/supabase/proxy.ts#L8) `updateSession(request)` — Làm mới session Supabase trên mỗi request và chuyển hướng lạc quan (optimistic) theo trạng thái đăng nhập.
- [13:7](../lib/supabase/proxy.ts#L13) ↳ updateSession → `getAll()` — Đọc cookie cho Supabase SSR.
- [16:7](../lib/supabase/proxy.ts#L16) ↳ updateSession → `setAll(cookiesToSet, headers)` — Đồng bộ các cookie do Supabase trả lại theo ngữ cảnh server hoặc proxy.
- [55:1](../lib/supabase/proxy.ts#L55) `redirectKeepingCookies(request, source, targetPathWithQuery)` — Tạo phản hồi chuyển trang giữ query đích và các cookie vừa cập nhật.

## lib/supabase/server.ts

- [5:1](../lib/supabase/server.ts#L5) `createClient()` — Tạo Supabase client cho Server Components, Server Actions và Route Handlers. Luôn tạo mới mỗi request.
- [10:7](../lib/supabase/server.ts#L10) ↳ createClient → `getAll()` — Đọc cookie cho Supabase SSR.
- [13:7](../lib/supabase/server.ts#L13) ↳ createClient → `setAll(cookiesToSet)` — Đồng bộ các cookie do Supabase trả lại theo ngữ cảnh server hoặc proxy.

## lib/theme-colors.ts

- [223:1](../lib/theme-colors.ts#L223) `isValidFavoriteColor(value)` — Kiểm tra màu nhấn hợp lệ.
- [229:1](../lib/theme-colors.ts#L229) `normalizeFavoriteColor(value)` — Chuẩn hóa tùy chọn màu cá nhân.
- [238:1](../lib/theme-colors.ts#L238) `hexToHsl(hex)` — Đổi mã HEX sang HSL.
- [274:1](../lib/theme-colors.ts#L274) `hslToHex(h, s, l)` — Đổi HSL sang mã HEX.
- [305:17](../lib/theme-colors.ts#L305) ↳ hslToHex → `toHex(val)` — Mã hóa một kênh màu thành hệ thập lục phân.
- [314:1](../lib/theme-colors.ts#L314) `buildCustomHexPalette(hex)` — Sinh dải màu 50–950 hài hòa từ một mã màu #HEX bất kỳ do người dùng tự chọn.
- [332:1](../lib/theme-colors.ts#L332) `resolveAccentPalette(color)` — Chọn bảng màu nhấn từ tùy chọn tài khoản.
- [344:1](../lib/theme-colors.ts#L344) `getFavoriteColorSwatchHex(color)` — Lấy màu HEX để vẽ ô mẫu.
- [352:1](../lib/theme-colors.ts#L352) `getFavoriteColorLabel(color)` — Lấy nhãn màu hiển thị.
- [360:1](../lib/theme-colors.ts#L360) `parseFavoriteColorCookie(cookieValue, userId)` — Đọc tùy chọn màu trong cookie theo tài khoản.
- [386:1](../lib/theme-colors.ts#L386) `buildAccentCssEntries(palette)` — Ánh xạ bảng màu sang cặp tên và giá trị biến CSS.
- [408:1](../lib/theme-colors.ts#L408) `buildAccentStyleText(color)` — Tạo chuỗi CSS màu nhấn cho thẻ style.
- [415:1](../lib/theme-colors.ts#L415) `getActiveClientFavoriteColor(userId)` — Lấy màu đang dùng ở trình duyệt theo người dùng.
- [424:1](../lib/theme-colors.ts#L424) `applyFavoriteColorToDocument(color, persistLocal, userId)` — Áp dụng ngay lập tức bộ biến CSS màu yêu thích lên `document.documentElement` và thẻ `<style id="pptmass-user-accent">`.

## lib/utils.ts

- [7:1](../lib/utils.ts#L7) `generateUuid()` — Tạo UUID v4 chuẩn RFC-4122 an toàn trên mọi môi trường, kể cả khi truy cập qua địa chỉ IP mạng LAN bằng HTTP (`http://192.168.x.x:3000`) — nơi trình duyệt tắt `crypto.randomUUID()`.
- [31:1](../lib/utils.ts#L31) `toTitleCaseVi(input)` — Chuẩn hóa chuỗi tiếng Việt: xóa khoảng trắng thừa và viết hoa chữ cái đầu mỗi từ.

## next.config.ts

- [5:1](../next.config.ts#L5) `collectAllowedDevOrigins()` — Tự động thu thập các địa chỉ IP mạng LAN (IPv4) của máy hiện tại để máy khác truy cập dev server qua IP không bị chặn HMR/JS.

## proxy.ts

- [5:1](../proxy.ts#L5) `proxy(request)` — Chuyển yêu cầu khớp matcher cho updateSession.

## supabase/schema.sql

- [31](../supabase/schema.sql#L31) `public.handle_updated_at` — Cập nhật thời điểm sửa bản ghi qua trigger.
- [161](../supabase/schema.sql#L161) `public.is_admin` — Kiểm tra vai trò quản trị viên cấp cao.
- [178](../supabase/schema.sql#L178) `public.is_moderator_or_admin` — Kiểm tra vai trò quản lý nội dung hoặc quản trị.
- [203](../supabase/schema.sql#L203) `public.get_profile_display_names` — Tra tên hiển thị theo danh sách mã người dùng.
- [219](../supabase/schema.sql#L219) `public.handle_new_user_profile` — Tạo hồ sơ ứng dụng khi tạo tài khoản Auth.
- [258](../supabase/schema.sql#L258) `public.handle_auth_user_email_sync` — Đồng bộ email khi hồ sơ Auth thay đổi.
- [634](../supabase/schema.sql#L634) `public.admin_list_users` — Trả danh sách tài khoản cho quản trị.
- [709](../supabase/schema.sql#L709) `public.admin_set_user_active` — Đặt trạng thái hoạt động tài khoản.
- [752](../supabase/schema.sql#L752) `public.admin_update_user_note` — Cập nhật ghi chú quản trị của người dùng.
- [778](../supabase/schema.sql#L778) `public.admin_set_user_role` — Đặt vai trò thành viên.
- [819](../supabase/schema.sql#L819) `public.admin_delete_user` — Xóa tài khoản đích theo quy tắc của database.
- [850](../supabase/schema.sql#L850) `public.admin_moderate_song` — Thực thi thao tác quản lý bài hát trong database.
