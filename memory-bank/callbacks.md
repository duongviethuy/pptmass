# Callback và hàm ẩn danh
> Sinh bằng `node memory-bank/index.mjs`. Không sửa trực tiếp. Vị trí tính từ 1.

Tra theo file và dòng:cột. Ngữ cảnh là hàm bao, sự kiện JSX hoặc lời gọi trực tiếp; không phải kết luận về tác dụng phụ.

## app/account/actions.ts

- [45:13](../app/account/actions.ts#L45) `module → refine · kiểm tra điều kiện dữ liệu (val)`
- [51:13](../app/account/actions.ts#L51) `module → refine · kiểm tra điều kiện dữ liệu (val)`
- [60:13](../app/account/actions.ts#L60) `module → refine · kiểm tra điều kiện dữ liệu (val)`
- [67:13](../app/account/actions.ts#L67) `module → refine · kiểm tra điều kiện dữ liệu (val)`
- [85:11](../app/account/actions.ts#L85) `module → refine · kiểm tra điều kiện dữ liệu (data)`
- [89:11](../app/account/actions.ts#L89) `module → passwordSchema = refine · kiểm tra điều kiện dữ liệu (data)`
- [195:57](../app/account/actions.ts#L195) `updateAccountProfile → catch · xử lý lỗi ()`
- [386:37](../app/account/actions.ts#L386) `stripObjectPathFromSections → nextSections = map · biến đổi từng phần tử (section)`
- [399:43](../app/account/actions.ts#L399) `stripObjectPathFromSections → nextSlides = map · biến đổi từng phần tử (slide)`
- [433:67](../app/account/actions.ts#L433) `deleteUploadedFile → catch · xử lý lỗi ()`
- [520:54](../app/account/actions.ts#L520) `cleanupOrphanedFiles → map · biến đổi từng phần tử (p) → p.trim`
- [520:80](../app/account/actions.ts#L520) `cleanupOrphanedFiles → candidatePaths = filter · lọc phần tử (p) → isObjectPathOwnedByUser`
- [565:57](../app/account/actions.ts#L565) `cleanupOrphanedFiles → catch · xử lý lỗi ()`

## app/admin/actions.ts

- [44:11](../app/admin/actions.ts#L44) `writeAuditLog → then · xử lý kết quả bất đồng bộ ()`
- [44:28](../app/admin/actions.ts#L44) `writeAuditLog → then · xử lý kết quả bất đồng bộ ()`
- [89:14](../app/admin/actions.ts#L89) `adminToggleUserActive → catch · xử lý lỗi ()`
- [247:72](../app/admin/actions.ts#L247) `adminDeleteUserAccount → catch · xử lý lỗi ()`
- [248:82](../app/admin/actions.ts#L248) `adminDeleteUserAccount → catch · xử lý lỗi ()`
- [249:81](../app/admin/actions.ts#L249) `adminDeleteUserAccount → catch · xử lý lỗi ()`

## app/admin/page.tsx

- [99:27](../app/admin/page.tsx#L99) `AdminSkeleton → map · biến đổi từng phần tử (i)`

## app/api/account/images/route.ts

- [35:15](../app/api/account/images/route.ts#L35) `GET → filter · lọc phần tử (item)`
- [36:13](../app/api/account/images/route.ts#L36) `GET → sort · so sánh để sắp xếp (a, b) → b.lastChanged.localeCompare`
- [37:12](../app/api/account/images/route.ts#L37) `GET → images = map · biến đổi từng phần tử (item)`

## app/api/export-pptx/route.ts

- [33:34](../app/api/export-pptx/route.ts#L33) `POST → some · kiểm tra có phần tử thỏa mãn (sec)`

## app/api/upload-image/route.ts

- [157:46](../app/api/upload-image/route.ts#L157) `DELETE → catch · xử lý lỗi ()`
- [165:62](../app/api/upload-image/route.ts#L165) `DELETE → catch · xử lý lỗi ()`

## app/api/upload-song-pdf/route.ts

- [117:46](../app/api/upload-song-pdf/route.ts#L117) `DELETE → catch · xử lý lỗi ()`

## app/auth/actions.ts

- [31:11](../app/auth/actions.ts#L31) `module → signUpSchema = refine · kiểm tra điều kiện dữ liệu (data)`
- [152:11](../app/auth/actions.ts#L152) `module → recoveryPasswordSchema = refine · kiểm tra điều kiện dữ liệu (val)`

## app/editor/actions.ts

- [67:54](../app/editor/actions.ts#L67) `hasUnresolvedBlobUrl → some · kiểm tra có phần tử thỏa mãn (url) → url.startsWith`
- [151:54](../app/editor/actions.ts#L151) `saveMassSlide → normalizedSections = map · biến đổi từng phần tử (section) → normalizeSectionForStorage`
- [281:52](../app/editor/actions.ts#L281) `saveMassSlide → candidateRemovals = filter · lọc phần tử (p)`
- [286:69](../app/editor/actions.ts#L286) `saveMassSlide → catch · xử lý lỗi ()`
- [347:56](../app/editor/actions.ts#L347) `deleteMassSlide → hasSharedInMainDir = some · kiểm tra có phần tử thỏa mãn (p) → p.startsWith`
- [348:58](../app/editor/actions.ts#L348) `deleteMassSlide → hasSharedInLegacyDir = some · kiểm tra có phần tử thỏa mãn (p) → p.startsWith`
- [353:65](../app/editor/actions.ts#L353) `deleteMassSlide → catch · xử lý lỗi ()`
- [364:67](../app/editor/actions.ts#L364) `deleteMassSlide → catch · xử lý lỗi ()`
- [365:49](../app/editor/actions.ts#L365) `deleteMassSlide → hasLegacyPaths = some · kiểm tra có phần tử thỏa mãn (p) → p.startsWith`
- [367:67](../app/editor/actions.ts#L367) `deleteMassSlide → catch · xử lý lỗi ()`
- [493:43](../app/editor/actions.ts#L493) `duplicateMassSlide → some · kiểm tra có phần tử thỏa mãn (prefix) → objectPath.startsWith`
- [503:48](../app/editor/actions.ts#L503) `cleanupClonedImages → catch · xử lý lỗi ()`
- [506:64](../app/editor/actions.ts#L506) `cleanupClonedImages → catch · xử lý lỗi ()`
- [538:106](../app/editor/actions.ts#L538) `duplicateMassSlide → clonedSections = map · biến đổi từng phần tử (section) → normalizeSectionForStorage`

## app/page.tsx

- [107:37](../app/page.tsx#L107) `Home → map · biến đổi từng phần tử (item)`
- [141:23](../app/page.tsx#L141) `SideNavigation → map · biến đổi từng phần tử ({ href, label, icon: Icon, active })`
- [192:51](../app/page.tsx#L192) `RecentSlides → map · biến đổi từng phần tử (slide)`
- [198:50](../app/page.tsx#L198) `RecentSongs → map · biến đổi từng phần tử (song)`
- [206:73](../app/page.tsx#L206) `ListSkeleton → map · biến đổi từng phần tử (_, index)`

## app/sections/actions.ts

- [146:53](../app/sections/actions.ts#L146) `updateSavedSection → catch · xử lý lỗi ()`
- [196:54](../app/sections/actions.ts#L196) `deleteSavedSection → catch · xử lý lỗi ()`
- [198:58](../app/sections/actions.ts#L198) `deleteSavedSection → catch · xử lý lỗi ()`
- [199:25](../app/sections/actions.ts#L199) `deleteSavedSection → some · kiểm tra có phần tử thỏa mãn (p) → p.startsWith`
- [200:62](../app/sections/actions.ts#L200) `deleteSavedSection → catch · xử lý lỗi ()`

## app/sections/page.tsx

- [38:55](../app/sections/page.tsx#L38) `SectionsLoader → items = map · biến đổi từng phần tử (item)`

## app/slides/page.tsx

- [28:63](../app/slides/page.tsx#L28) `SlidesLoader → slidesWithLabels = map · biến đổi từng phần tử (slide)`
- [49:24](../app/slides/page.tsx#L49) `SlidesSkeleton → map · biến đổi từng phần tử (idx)`

## app/songs/actions.ts

- [59:16](../app/songs/actions.ts#L59) `module → transform · chuyển đổi dữ liệu (val)`

## app/songs/page.tsx

- [45:55](../app/songs/page.tsx#L45) `SongLibrarySection → songsWithLabels = map · biến đổi từng phần tử (song)`
- [69:26](../app/songs/page.tsx#L69) `SongLibrarySkeleton → map · biến đổi từng phần tử (idx)`

## components/account-dashboard.tsx

- [131:5](../components/account-dashboard.tsx#L131) `AccountDashboard → pendingAvatarPreviewUrl = useMemo · tính giá trị ghi nhớ ()`
- [135:13](../components/account-dashboard.tsx#L135) `AccountDashboard → useEffect · đồng bộ với bên ngoài ()`
- [136:12](../components/account-dashboard.tsx#L136) `AccountDashboard → hàm trả về (thường để dọn hiệu ứng React) ()`
- [145:62](../components/account-dashboard.tsx#L145) `AccountDashboard → some · kiểm tra có phần tử thỏa mãn (preset)`
- [169:80](../components/account-dashboard.tsx#L169) `AccountDashboard → [presentationPadding, setPresentationPadding] = useState · khởi tạo trạng thái () → normalizeSlidePadding`
- [183:43](../components/account-dashboard.tsx#L183) `AccountDashboard → totalUploadedBytes = reduce · tích lũy kết quả (sum, item)`
- [237:61](../components/account-dashboard.tsx#L237) `handleProfileSubmit → catch · xử lý lỗi ()`
- [279:20](../components/account-dashboard.tsx#L279) `handleProfileSubmit → setProfile · cập nhật theo trạng thái trước (prev)`
- [381:20](../components/account-dashboard.tsx#L381) `handleConfirmSavePresentation → setProfile · cập nhật theo trạng thái trước (prev)`
- [490:26](../components/account-dashboard.tsx#L490) `AccountDashboard → map · biến đổi từng phần tử (tab)`
- [497:28](../components/account-dashboard.tsx#L497) `AccountDashboard → button.onClick · xử lý thuộc tính JSX () → selectTab`
- [588:28](../components/account-dashboard.tsx#L588) `AccountDashboard → button.onClick · xử lý thuộc tính JSX () → selectTab`
- [601:27](../components/account-dashboard.tsx#L601) `AccountDashboard → form.onSubmit · xử lý thuộc tính JSX (event)`
- [618:31](../components/account-dashboard.tsx#L618) `AccountDashboard → input.onChange · xử lý thuộc tính JSX (event)`
- [628:30](../components/account-dashboard.tsx#L628) `AccountDashboard → button.onClick · xử lý thuộc tính JSX () → avatarInputRef.current?.click`
- [672:34](../components/account-dashboard.tsx#L672) `AccountDashboard → button.onClick · xử lý thuộc tính JSX () → avatarInputRef.current?.click`
- [683:36](../components/account-dashboard.tsx#L683) `AccountDashboard → button.onClick · xử lý thuộc tính JSX ()`
- [697:36](../components/account-dashboard.tsx#L697) `AccountDashboard → button.onClick · xử lý thuộc tính JSX ()`
- [711:36](../components/account-dashboard.tsx#L711) `AccountDashboard → button.onClick · xử lý thuộc tính JSX () → setRemoveExistingAvatar`
- [737:35](../components/account-dashboard.tsx#L737) `AccountDashboard → input.onChange · xử lý thuộc tính JSX (event) → setSaintName`
- [754:35](../components/account-dashboard.tsx#L754) `AccountDashboard → input.onChange · xử lý thuộc tính JSX (event) → setDisplayName`
- [773:35](../components/account-dashboard.tsx#L773) `AccountDashboard → input.onChange · xử lý thuộc tính JSX (event) → setDateOfBirth`
- [789:35](../components/account-dashboard.tsx#L789) `AccountDashboard → input.onChange · xử lý thuộc tính JSX (event) → setPhone`
- [806:35](../components/account-dashboard.tsx#L806) `AccountDashboard → input.onChange · xử lý thuộc tính JSX (event) → setParishName`
- [823:35](../components/account-dashboard.tsx#L823) `AccountDashboard → input.onChange · xử lý thuộc tính JSX (event) → setDioceseName`
- [838:33](../components/account-dashboard.tsx#L838) `AccountDashboard → input.onChange · xử lý thuộc tính JSX (event) → setMinistryRole`
- [857:38](../components/account-dashboard.tsx#L857) `AccountDashboard → button.onClick · xử lý thuộc tính JSX () → handleSelectFavoriteColor`
- [868:51](../components/account-dashboard.tsx#L868) `AccountDashboard → map · biến đổi từng phần tử (preset)`
- [874:38](../components/account-dashboard.tsx#L874) `AccountDashboard → button.onClick · xử lý thuộc tính JSX () → handleSelectFavoriteColor`
- [905:37](../components/account-dashboard.tsx#L905) `AccountDashboard → input.onChange · xử lý thuộc tính JSX (event) → handleSelectFavoriteColor`
- [922:33](../components/account-dashboard.tsx#L922) `AccountDashboard → textarea.onChange · xử lý thuộc tính JSX (event) → setBio`
- [967:27](../components/account-dashboard.tsx#L967) `AccountDashboard → form.onSubmit · xử lý thuộc tính JSX (event)`
- [989:35](../components/account-dashboard.tsx#L989) `AccountDashboard → input.onChange · xử lý thuộc tính JSX (event) → setNextEmail`
- [1077:29](../components/account-dashboard.tsx#L1077) `AccountDashboard → map · biến đổi từng phần tử (item)`
- [1083:38](../components/account-dashboard.tsx#L1083) `AccountDashboard → button.onClick · xử lý thuộc tính JSX ()`
- [1110:50](../components/account-dashboard.tsx#L1110) `AccountDashboard → map · biến đổi từng phần tử (preset)`
- [1116:38](../components/account-dashboard.tsx#L1116) `AccountDashboard → button.onClick · xử lý thuộc tính JSX ()`
- [1143:21](../components/account-dashboard.tsx#L1143) `AccountDashboard → (() => { const dims = getSlideDimensions(presentationAspectRatio); const topPct = (presentationPadding.top / d · callback ()`
- [1217:27](../components/account-dashboard.tsx#L1217) `AccountDashboard → form.onSubmit · xử lý thuộc tính JSX (event)`
- [1229:30](../components/account-dashboard.tsx#L1229) `AccountDashboard → button.onClick · xử lý thuộc tính JSX () → setShowPasswords`
- [1229:53](../components/account-dashboard.tsx#L1229) `AccountDashboard → setShowPasswords · cập nhật theo trạng thái trước (prev)`
- [1248:33](../components/account-dashboard.tsx#L1248) `AccountDashboard → input.onChange · xử lý thuộc tính JSX (event) → setCurrentPassword`
- [1266:35](../components/account-dashboard.tsx#L1266) `AccountDashboard → input.onChange · xử lý thuộc tính JSX (event) → setNewPassword`
- [1272:47](../components/account-dashboard.tsx#L1272) `AccountDashboard → map · biến đổi từng phần tử (step)`
- [1301:35](../components/account-dashboard.tsx#L1301) `AccountDashboard → input.onChange · xử lý thuộc tính JSX (event) → setConfirmPassword`
- [1378:32](../components/account-dashboard.tsx#L1378) `AccountDashboard → button.onClick · xử lý thuộc tính JSX ()`
- [1411:30](../components/account-dashboard.tsx#L1411) `AccountDashboard → AccountFileManager.onFilesChange · xử lý thuộc tính JSX (nextFiles)`
- [1413:51](../components/account-dashboard.tsx#L1413) `AccountDashboard → some · kiểm tra có phần tử thỏa mãn (item)`
- [1416:55](../components/account-dashboard.tsx#L1416) `AccountDashboard → some · kiểm tra có phần tử thỏa mãn (item)`
- [1421:30](../components/account-dashboard.tsx#L1421) `AccountDashboard → setProfile · cập nhật theo trạng thái trước (prev)`
- [1436:20](../components/account-dashboard.tsx#L1436) `AccountDashboard → div.onClick · xử lý thuộc tính JSX ()`
- [1442:22](../components/account-dashboard.tsx#L1442) `AccountDashboard → div.onClick · xử lý thuộc tính JSX (event) → event.stopPropagation`
- [1460:26](../components/account-dashboard.tsx#L1460) `AccountDashboard → button.onClick · xử lý thuộc tính JSX () → setShowPresentationConfirmModal`
- [1479:28](../components/account-dashboard.tsx#L1479) `AccountDashboard → button.onClick · xử lý thuộc tính JSX () → setShowPresentationConfirmModal`
- [1487:28](../components/account-dashboard.tsx#L1487) `AccountDashboard → button.onClick · xử lý thuộc tính JSX ()`

## components/account-file-manager.tsx

- [60:27](../components/account-file-manager.tsx#L60) `AccountFileManager → summary = useMemo · tính giá trị ghi nhớ ()`
- [96:33](../components/account-file-manager.tsx#L96) `AccountFileManager → filteredFiles = useMemo · tính giá trị ghi nhớ ()`
- [98:34](../components/account-file-manager.tsx#L98) `AccountFileManager → matched = filter · lọc phần tử (file)`
- [104:77](../components/account-file-manager.tsx#L104) `AccountFileManager → map · biến đổi từng phần tử (l)`
- [110:30](../components/account-file-manager.tsx#L110) `AccountFileManager → sort · so sánh để sắp xếp (a, b)`
- [126:36](../components/account-file-manager.tsx#L126) `handleConfirmDelete → filter · lọc phần tử (item)`
- [145:38](../components/account-file-manager.tsx#L145) `handleCleanupOrphans → filter · lọc phần tử (f)`
- [145:63](../components/account-file-manager.tsx#L145) `handleCleanupOrphans → orphanPaths = map · biến đổi từng phần tử (f)`
- [157:36](../components/account-file-manager.tsx#L157) `handleCleanupOrphans → filter · lọc phần tử (item)`
- [200:22](../components/account-file-manager.tsx#L200) `AccountFileManager → button.onClick · xử lý thuộc tính JSX () → setFeedback`
- [239:24](../components/account-file-manager.tsx#L239) `AccountFileManager → button.onClick · xử lý thuộc tính JSX () → setShowCleanupModal`
- [300:17](../components/account-file-manager.tsx#L300) `AccountFileManager → map · biến đổi từng phần tử (tab)`
- [306:26](../components/account-file-manager.tsx#L306) `AccountFileManager → button.onClick · xử lý thuộc tính JSX () → setFilter`
- [323:25](../components/account-file-manager.tsx#L323) `AccountFileManager → input.onChange · xử lý thuộc tính JSX (event) → setQuery`
- [331:23](../components/account-file-manager.tsx#L331) `AccountFileManager → select.onChange · xử lý thuộc tính JSX (event) → setSortBy`
- [359:30](../components/account-file-manager.tsx#L359) `AccountFileManager → map · biến đổi từng phần tử (file)`
- [370:30](../components/account-file-manager.tsx#L370) `AccountFileManager → button.onClick · xử lý thuộc tính JSX () → setPreviewFile`
- [396:30](../components/account-file-manager.tsx#L396) `AccountFileManager → button.onClick · xử lý thuộc tính JSX () → setPreviewFile`
- [438:41](../components/account-file-manager.tsx#L438) `AccountFileManager → map · biến đổi từng phần tử (link)`
- [477:34](../components/account-file-manager.tsx#L477) `AccountFileManager → button.onClick · xử lý thuộc tính JSX () → setPreviewFile`
- [485:34](../components/account-file-manager.tsx#L485) `AccountFileManager → button.onClick · xử lý thuộc tính JSX () → setPreviewFile`
- [502:32](../components/account-file-manager.tsx#L502) `AccountFileManager → button.onClick · xử lý thuộc tính JSX ()`
- [527:20](../components/account-file-manager.tsx#L527) `AccountFileManager → div.onClick · xử lý thuộc tính JSX (event)`
- [557:28](../components/account-file-manager.tsx#L557) `AccountFileManager → button.onClick · xử lý thuộc tính JSX () → setPreviewFile`
- [595:20](../components/account-file-manager.tsx#L595) `AccountFileManager → div.onClick · xử lý thuộc tính JSX (event)`
- [616:26](../components/account-file-manager.tsx#L616) `AccountFileManager → button.onClick · xử lý thuộc tính JSX ()`
- [635:48](../components/account-file-manager.tsx#L635) `AccountFileManager → map · biến đổi từng phần tử (link)`
- [661:28](../components/account-file-manager.tsx#L661) `AccountFileManager → button.onClick · xử lý thuộc tính JSX ()`
- [672:28](../components/account-file-manager.tsx#L672) `AccountFileManager → button.onClick · xử lý thuộc tính JSX ()`
- [691:20](../components/account-file-manager.tsx#L691) `AccountFileManager → div.onClick · xử lý thuộc tính JSX (event)`
- [711:26](../components/account-file-manager.tsx#L711) `AccountFileManager → button.onClick · xử lý thuộc tính JSX () → setShowCleanupModal`
- [728:28](../components/account-file-manager.tsx#L728) `AccountFileManager → button.onClick · xử lý thuộc tính JSX () → setShowCleanupModal`
- [736:28](../components/account-file-manager.tsx#L736) `AccountFileManager → button.onClick · xử lý thuộc tính JSX ()`

## components/admin-dashboard.tsx

- [163:29](../components/admin-dashboard.tsx#L163) `AdminDashboard → liveStats = useMemo · tính giá trị ghi nhớ ()`
- [185:39](../components/admin-dashboard.tsx#L185) `AdminDashboard → filter · lọc phần tử (s)`
- [186:40](../components/admin-dashboard.tsx#L186) `AdminDashboard → filter · lọc phần tử (s)`
- [191:35](../components/admin-dashboard.tsx#L191) `AdminDashboard → filteredPrayers = useMemo · tính giá trị ghi nhớ ()`
- [195:7](../components/admin-dashboard.tsx#L195) `AdminDashboard → filter · lọc phần tử (item)`
- [201:33](../components/admin-dashboard.tsx#L201) `AdminDashboard → filteredUsers = useMemo · tính giá trị ghi nhớ ()`
- [203:25](../components/admin-dashboard.tsx#L203) `AdminDashboard → filter · lọc phần tử (u)`
- [225:33](../components/admin-dashboard.tsx#L225) `AdminDashboard → filteredSongs = useMemo · tính giá trị ghi nhớ ()`
- [227:31](../components/admin-dashboard.tsx#L227) `AdminDashboard → filter · lọc phần tử (song)`
- [255:18](../components/admin-dashboard.tsx#L255) `handleSaveNote → setUsers · cập nhật theo trạng thái trước (prev) → prev.map`
- [255:37](../components/admin-dashboard.tsx#L255) `handleSaveNote → map · biến đổi từng phần tử (u)`
- [256:23](../components/admin-dashboard.tsx#L256) `handleSaveNote → setDetailUser · cập nhật theo trạng thái trước (prev)`
- [280:18](../components/admin-dashboard.tsx#L280) `handleToggleActiveConfirm → setUsers · cập nhật theo trạng thái trước (prev) → prev.map`
- [281:20](../components/admin-dashboard.tsx#L281) `handleToggleActiveConfirm → map · biến đổi từng phần tử (u)`
- [284:25](../components/admin-dashboard.tsx#L284) `handleToggleActiveConfirm → setDetailUser · cập nhật theo trạng thái trước (prev)`
- [351:18](../components/admin-dashboard.tsx#L351) `handleDeleteUserConfirm → setUsers · cập nhật theo trạng thái trước (prev) → prev.filter`
- [351:40](../components/admin-dashboard.tsx#L351) `handleDeleteUserConfirm → filter · lọc phần tử (u)`
- [391:18](../components/admin-dashboard.tsx#L391) `handleConfirmRoleChange → setUsers · cập nhật theo trạng thái trước (prev) → prev.map`
- [391:37](../components/admin-dashboard.tsx#L391) `handleConfirmRoleChange → map · biến đổi từng phần tử (u)`
- [393:25](../components/admin-dashboard.tsx#L393) `handleConfirmRoleChange → setDetailUser · cập nhật theo trạng thái trước (prev)`
- [429:22](../components/admin-dashboard.tsx#L429) `handleSavePrayer → setPrayers · cập nhật theo trạng thái trước (prev) → prev.map`
- [429:41](../components/admin-dashboard.tsx#L429) `handleSavePrayer → map · biến đổi từng phần tử (item)`
- [432:22](../components/admin-dashboard.tsx#L432) `handleSavePrayer → setPrayers · cập nhật theo trạng thái trước (prev)`
- [453:20](../components/admin-dashboard.tsx#L453) `handleDeletePrayer → setPrayers · cập nhật theo trạng thái trước (prev) → prev.filter`
- [453:42](../components/admin-dashboard.tsx#L453) `handleDeletePrayer → filter · lọc phần tử (item)`
- [479:24](../components/admin-dashboard.tsx#L479) `handleDeleteSongConfirm → setPublicSongs · cập nhật theo trạng thái trước (prev) → prev.filter`
- [479:46](../components/admin-dashboard.tsx#L479) `handleDeleteSongConfirm → filter · lọc phần tử (s)`
- [571:22](../components/admin-dashboard.tsx#L571) `AdminDashboard → button.onClick · xử lý thuộc tính JSX () → setFeedback`
- [664:22](../components/admin-dashboard.tsx#L664) `AdminDashboard → button.onClick · xử lý thuộc tính JSX () → setActiveTab`
- [679:22](../components/admin-dashboard.tsx#L679) `AdminDashboard → button.onClick · xử lý thuộc tính JSX () → setActiveTab`
- [710:17](../components/admin-dashboard.tsx#L710) `AdminDashboard → map · biến đổi từng phần tử (tab)`
- [719:26](../components/admin-dashboard.tsx#L719) `AdminDashboard → button.onClick · xử lý thuộc tính JSX () → setActiveTab`
- [752:27](../components/admin-dashboard.tsx#L752) `AdminDashboard → input.onChange · xử lý thuộc tính JSX (event) → setUserQuery`
- [768:21](../components/admin-dashboard.tsx#L768) `AdminDashboard → map · biến đổi từng phần tử (item)`
- [772:28](../components/admin-dashboard.tsx#L772) `AdminDashboard → button.onClick · xử lý thuộc tính JSX () → setUserFilter`
- [803:40](../components/admin-dashboard.tsx#L803) `AdminDashboard → map · biến đổi từng phần tử (user)`
- [907:42](../components/admin-dashboard.tsx#L907) `AdminDashboard → button.onClick · xử lý thuộc tính JSX () → openDetailModal`
- [917:42](../components/admin-dashboard.tsx#L917) `AdminDashboard → button.onClick · xử lý thuộc tính JSX ()`
- [932:44](../components/admin-dashboard.tsx#L932) `AdminDashboard → button.onClick · xử lý thuộc tính JSX ()`
- [953:44](../components/admin-dashboard.tsx#L953) `AdminDashboard → button.onClick · xử lý thuộc tính JSX ()`
- [989:28](../components/admin-dashboard.tsx#L989) `AdminDashboard → button.onClick · xử lý thuộc tính JSX ()`
- [1009:29](../components/admin-dashboard.tsx#L1009) `AdminDashboard → input.onChange · xử lý thuộc tính JSX (event) → setPrayerTitle`
- [1021:29](../components/admin-dashboard.tsx#L1021) `AdminDashboard → textarea.onChange · xử lý thuộc tính JSX (event) → setPrayerContent`
- [1031:26](../components/admin-dashboard.tsx#L1031) `AdminDashboard → button.onClick · xử lý thuộc tính JSX ()`
- [1057:29](../components/admin-dashboard.tsx#L1057) `AdminDashboard → input.onChange · xử lý thuộc tính JSX (event) → setPrayerQuery`
- [1070:38](../components/admin-dashboard.tsx#L1070) `AdminDashboard → map · biến đổi từng phần tử (prayer)`
- [1085:36](../components/admin-dashboard.tsx#L1085) `AdminDashboard → button.onClick · xử lý thuộc tính JSX ()`
- [1099:36](../components/admin-dashboard.tsx#L1099) `AdminDashboard → button.onClick · xử lý thuộc tính JSX ()`
- [1138:29](../components/admin-dashboard.tsx#L1138) `AdminDashboard → input.onChange · xử lý thuộc tính JSX (event) → setSongQuery`
- [1152:21](../components/admin-dashboard.tsx#L1152) `AdminDashboard → map · biến đổi từng phần tử (item)`
- [1156:28](../components/admin-dashboard.tsx#L1156) `AdminDashboard → button.onClick · xử lý thuộc tính JSX () → setSongVisibilityFilter`
- [1177:36](../components/admin-dashboard.tsx#L1177) `AdminDashboard → map · biến đổi từng phần tử (song)`
- [1206:60](../components/admin-dashboard.tsx#L1206) `AdminDashboard → map · biến đổi từng phần tử (cat)`
- [1232:36](../components/admin-dashboard.tsx#L1232) `AdminDashboard → button.onClick · xử lý thuộc tính JSX () → setDeleteSongTarget`
- [1263:30](../components/admin-dashboard.tsx#L1263) `AdminDashboard → map · biến đổi từng phần tử (log)`
- [1301:20](../components/admin-dashboard.tsx#L1301) `AdminDashboard → div.onClick · xử lý thuộc tính JSX (event)`
- [1351:26](../components/admin-dashboard.tsx#L1351) `AdminDashboard → button.onClick · xử lý thuộc tính JSX () → setDetailUser`
- [1415:29](../components/admin-dashboard.tsx#L1415) `AdminDashboard → textarea.onChange · xử lý thuộc tính JSX (event) → setNoteDraft`
- [1441:31](../components/admin-dashboard.tsx#L1441) `AdminDashboard → map · biến đổi từng phần tử (roleOpt)`
- [1448:40](../components/admin-dashboard.tsx#L1448) `AdminDashboard → button.onClick · xử lý thuộc tính JSX () → openRoleChangeModal`
- [1490:32](../components/admin-dashboard.tsx#L1490) `AdminDashboard → button.onClick · xử lý thuộc tính JSX ()`
- [1511:20](../components/admin-dashboard.tsx#L1511) `AdminDashboard → div.onClick · xử lý thuộc tính JSX (event)`
- [1531:26](../components/admin-dashboard.tsx#L1531) `AdminDashboard → button.onClick · xử lý thuộc tính JSX () → setResetTarget`
- [1550:28](../components/admin-dashboard.tsx#L1550) `AdminDashboard → button.onClick · xử lý thuộc tính JSX ()`
- [1575:35](../components/admin-dashboard.tsx#L1575) `AdminDashboard → input.onChange · xử lý thuộc tính JSX (event) → setDirectPassword`
- [1583:34](../components/admin-dashboard.tsx#L1583) `AdminDashboard → button.onClick · xử lý thuộc tính JSX () → setShowDirectPassword`
- [1583:62](../components/admin-dashboard.tsx#L1583) `AdminDashboard → setShowDirectPassword · cập nhật theo trạng thái trước (v)`
- [1593:32](../components/admin-dashboard.tsx#L1593) `AdminDashboard → button.onClick · xử lý thuộc tính JSX ()`
- [1619:20](../components/admin-dashboard.tsx#L1619) `AdminDashboard → div.onClick · xử lý thuộc tính JSX (event)`
- [1646:26](../components/admin-dashboard.tsx#L1646) `AdminDashboard → button.onClick · xử lý thuộc tính JSX () → setToggleTarget`
- [1665:29](../components/admin-dashboard.tsx#L1665) `AdminDashboard → input.onChange · xử lý thuộc tính JSX (event) → setToggleReason`
- [1676:28](../components/admin-dashboard.tsx#L1676) `AdminDashboard → button.onClick · xử lý thuộc tính JSX () → setToggleTarget`
- [1684:28](../components/admin-dashboard.tsx#L1684) `AdminDashboard → button.onClick · xử lý thuộc tính JSX ()`
- [1706:20](../components/admin-dashboard.tsx#L1706) `AdminDashboard → div.onClick · xử lý thuộc tính JSX (event)`
- [1724:26](../components/admin-dashboard.tsx#L1724) `AdminDashboard → button.onClick · xử lý thuộc tính JSX () → setDeleteTarget`
- [1744:29](../components/admin-dashboard.tsx#L1744) `AdminDashboard → input.onChange · xử lý thuộc tính JSX (event) → setDeleteConfirmEmail`
- [1755:28](../components/admin-dashboard.tsx#L1755) `AdminDashboard → button.onClick · xử lý thuộc tính JSX () → setDeleteTarget`
- [1766:28](../components/admin-dashboard.tsx#L1766) `AdminDashboard → button.onClick · xử lý thuộc tính JSX ()`
- [1785:20](../components/admin-dashboard.tsx#L1785) `AdminDashboard → div.onClick · xử lý thuộc tính JSX (event)`
- [1826:26](../components/admin-dashboard.tsx#L1826) `AdminDashboard → button.onClick · xử lý thuộc tính JSX () → setRoleConfirmTarget`
- [1835:25](../components/admin-dashboard.tsx#L1835) `AdminDashboard → form.onSubmit · xử lý thuộc tính JSX (event)`
- [1867:31](../components/admin-dashboard.tsx#L1867) `AdminDashboard → input.onChange · xử lý thuộc tính JSX (event)`
- [1876:30](../components/admin-dashboard.tsx#L1876) `AdminDashboard → button.onClick · xử lý thuộc tính JSX () → setShowRoleAdminPassword`
- [1876:61](../components/admin-dashboard.tsx#L1876) `AdminDashboard → setShowRoleAdminPassword · cập nhật theo trạng thái trước (v)`
- [1894:28](../components/admin-dashboard.tsx#L1894) `AdminDashboard → button.onClick · xử lý thuộc tính JSX () → setRoleConfirmTarget`
- [1925:20](../components/admin-dashboard.tsx#L1925) `AdminDashboard → div.onClick · xử lý thuộc tính JSX (event)`
- [1943:28](../components/admin-dashboard.tsx#L1943) `AdminDashboard → button.onClick · xử lý thuộc tính JSX () → setDeleteSongTarget`
- [1951:28](../components/admin-dashboard.tsx#L1951) `AdminDashboard → button.onClick · xử lý thuộc tính JSX ()`

## components/app-header-nav.tsx

- [21:22](../components/app-header-nav.tsx#L21) `AppHeaderNav → map · biến đổi từng phần tử ({ href, label, icon: Icon, exact })`

## components/auth-card.tsx

- [93:655](../components/auth-card.tsx#L93) `PasswordField → button.onClick · xử lý thuộc tính JSX () → setVisible`
- [93:672](../components/auth-card.tsx#L93) `PasswordField → setVisible · cập nhật theo trạng thái trước (value)`

## components/editor/image-library-modal.tsx

- [25:13](../components/editor/image-library-modal.tsx#L25) `ImageLibraryModal → useEffect · đồng bộ với bên ngoài ()`
- [30:54](../components/editor/image-library-modal.tsx#L30) `loadImages → catch · xử lý lỗi ()`
- [51:12](../components/editor/image-library-modal.tsx#L51) `ImageLibraryModal → hàm trả về (thường để dọn hiệu ứng React) ()`
- [59:19](../components/editor/image-library-modal.tsx#L59) `handleReload → setReloadTick · cập nhật theo trạng thái trước (t)`
- [62:28](../components/editor/image-library-modal.tsx#L62) `ImageLibraryModal → filtered = useMemo · tính giá trị ghi nhớ ()`
- [65:26](../components/editor/image-library-modal.tsx#L65) `ImageLibraryModal → filter · lọc phần tử (item) → [item.fileName, item.lastChangedLabel].join(" ").toLocaleLowerCase("vi-VN").includes`
- [76:16](../components/editor/image-library-modal.tsx#L76) `ImageLibraryModal → div.onClick · xử lý thuộc tính JSX (event)`
- [122:25](../components/editor/image-library-modal.tsx#L122) `ImageLibraryModal → input.onChange · xử lý thuộc tính JSX (event) → setQuery`
- [155:29](../components/editor/image-library-modal.tsx#L155) `ImageLibraryModal → map · biến đổi từng phần tử (item)`
- [161:30](../components/editor/image-library-modal.tsx#L161) `ImageLibraryModal → button.onClick · xử lý thuộc tính JSX ()`

## components/editor/image-section-uploader.tsx

- [81:19](../components/editor/image-section-uploader.tsx#L81) `ImageSectionUploader → input.onChange · xử lý thuộc tính JSX (event)`
- [91:39](../components/editor/image-section-uploader.tsx#L91) `ImageSectionUploader → map · biến đổi từng phần tử (opt)`
- [96:24](../components/editor/image-section-uploader.tsx#L96) `ImageSectionUploader → button.onClick · xử lý thuộc tính JSX ()`
- [113:23](../components/editor/image-section-uploader.tsx#L113) `ImageSectionUploader → div.onDragOver · xử lý thuộc tính JSX (event)`
- [117:24](../components/editor/image-section-uploader.tsx#L117) `ImageSectionUploader → div.onDragLeave · xử lý thuộc tính JSX () → setIsDragging`
- [142:26](../components/editor/image-section-uploader.tsx#L142) `ImageSectionUploader → button.onClick · xử lý thuộc tính JSX () → inputRef.current?.click`
- [150:26](../components/editor/image-section-uploader.tsx#L150) `ImageSectionUploader → button.onClick · xử lý thuộc tính JSX () → setShowImageLibrary`
- [159:28](../components/editor/image-section-uploader.tsx#L159) `ImageSectionUploader → button.onClick · xử lý thuộc tính JSX ()`
- [195:30](../components/editor/image-section-uploader.tsx#L195) `ImageSectionUploader → button.onClick · xử lý thuộc tính JSX () → inputRef.current?.click`
- [202:30](../components/editor/image-section-uploader.tsx#L202) `ImageSectionUploader → button.onClick · xử lý thuộc tính JSX () → setShowImageLibrary`
- [209:30](../components/editor/image-section-uploader.tsx#L209) `ImageSectionUploader → button.onClick · xử lý thuộc tính JSX ()`
- [231:21](../components/editor/image-section-uploader.tsx#L231) `ImageSectionUploader → map · biến đổi từng phần tử (opt)`
- [236:28](../components/editor/image-section-uploader.tsx#L236) `ImageSectionUploader → button.onClick · xử lý thuộc tính JSX ()`
- [256:26](../components/editor/image-section-uploader.tsx#L256) `ImageSectionUploader → button.onClick · xử lý thuộc tính JSX ()`
- [288:21](../components/editor/image-section-uploader.tsx#L288) `ImageSectionUploader → ImageLibraryModal.onSelect · xử lý thuộc tính JSX (url)`
- [293:20](../components/editor/image-section-uploader.tsx#L293) `ImageSectionUploader → ImageLibraryModal.onClose · xử lý thuộc tính JSX () → setShowImageLibrary`

## components/editor/prayer-library-modal.tsx

- [21:35](../components/editor/prayer-library-modal.tsx#L21) `PrayerLibraryModal → filteredPrayers = useMemo · tính giá trị ghi nhớ ()`
- [24:27](../components/editor/prayer-library-modal.tsx#L24) `PrayerLibraryModal → filter · lọc phần tử (prayer) → '${prayer.title} ${prayer.content}'.toLocaleLowerCase("vi-VN").includes`
- [35:16](../components/editor/prayer-library-modal.tsx#L35) `PrayerLibraryModal → div.onClick · xử lý thuộc tính JSX (event)`
- [69:25](../components/editor/prayer-library-modal.tsx#L69) `PrayerLibraryModal → input.onChange · xử lý thuộc tính JSX (event) → setQuery`
- [83:36](../components/editor/prayer-library-modal.tsx#L83) `PrayerLibraryModal → map · biến đổi từng phần tử (prayer)`
- [100:30](../components/editor/prayer-library-modal.tsx#L100) `PrayerLibraryModal → button.onClick · xử lý thuộc tính JSX () → onSelectPrayer`

## components/editor/save-section-modal.tsx

- [32:13](../components/editor/save-section-modal.tsx#L32) `SaveSectionModal → useEffect · đồng bộ với bên ngoài ()`
- [33:30](../components/editor/save-section-modal.tsx#L33) `SaveSectionModal → timer = setTimeout · thực hiện sau độ trễ ()`
- [37:12](../components/editor/save-section-modal.tsx#L37) `SaveSectionModal → hàm trả về (thường để dọn hiệu ứng React) () → clearTimeout`
- [40:13](../components/editor/save-section-modal.tsx#L40) `SaveSectionModal → useEffect · đồng bộ với bên ngoài ()`
- [47:12](../components/editor/save-section-modal.tsx#L47) `SaveSectionModal → hàm trả về (thường để dọn hiệu ứng React) () → window.removeEventListener`
- [59:16](../components/editor/save-section-modal.tsx#L59) `SaveSectionModal → div.onClick · xử lý thuộc tính JSX ()`
- [65:18](../components/editor/save-section-modal.tsx#L65) `SaveSectionModal → div.onClick · xử lý thuộc tính JSX (event) → event.stopPropagation`
- [92:21](../components/editor/save-section-modal.tsx#L92) `SaveSectionModal → form.onSubmit · xử lý thuộc tính JSX (event)`
- [109:25](../components/editor/save-section-modal.tsx#L109) `SaveSectionModal → input.onChange · xử lý thuộc tính JSX (event) → setName`
- [149:26](../components/editor/save-section-modal.tsx#L149) `SaveSectionModal → button.onClick · xử lý thuộc tính JSX () → onConfirm`

## components/editor/slide-canvas.tsx

- [31:48](../components/editor/slide-canvas.tsx#L31) `SlideScaledFrame → [frameScale, setFrameScale] = useState · khởi tạo trạng thái ()`
- [33:13](../components/editor/slide-canvas.tsx#L33) `SlideScaledFrame → useEffect · đồng bộ với bên ngoài ()`
- [42:41](../components/editor/slide-canvas.tsx#L42) `SlideScaledFrame → observer = ResizeObserver · callback (entries)`
- [47:12](../components/editor/slide-canvas.tsx#L47) `SlideScaledFrame → hàm trả về (thường để dọn hiệu ứng React) () → observer.disconnect`
- [135:12](../components/editor/slide-canvas.tsx#L135) `SortableSlideThumbnail → div.ref · xử lý thuộc tính JSX (node)`
- [193:24](../components/editor/slide-canvas.tsx#L193) `SortableSlideThumbnail → button.onClick · xử lý thuộc tính JSX (event)`
- [205:26](../components/editor/slide-canvas.tsx#L205) `SortableSlideThumbnail → button.onClick · xử lý thuộc tính JSX (event)`

## components/editor/slide-inspector-panel.tsx

- [153:57](../components/editor/slide-inspector-panel.tsx#L153) `SlideInspectorPanel → some · kiểm tra có phần tử thỏa mãn (s)`
- [188:27](../components/editor/slide-inspector-panel.tsx#L188) `SlideInspectorPanel → input.onChange · xử lý thuộc tính JSX (event) → onSavedSectionTitleChange`
- [204:25](../components/editor/slide-inspector-panel.tsx#L204) `SlideInspectorPanel → input.onChange · xử lý thuộc tính JSX (event) → onChangeSection`
- [221:27](../components/editor/slide-inspector-panel.tsx#L221) `SlideInspectorPanel → input.onChange · xử lý thuộc tính JSX (event)`
- [231:47](../components/editor/slide-inspector-panel.tsx#L231) `SlideInspectorPanel → map · biến đổi từng phần tử (cat)`
- [236:32](../components/editor/slide-inspector-panel.tsx#L236) `SlideInspectorPanel → button.onClick · xử lý thuộc tính JSX () → onChangeSection`
- [258:25](../components/editor/slide-inspector-panel.tsx#L258) `SlideInspectorPanel → map · biến đổi từng phần tử (fitOpt)`
- [263:32](../components/editor/slide-inspector-panel.tsx#L263) `SlideInspectorPanel → button.onClick · xử lý thuộc tính JSX () → onChangeSection`
- [281:30](../components/editor/slide-inspector-panel.tsx#L281) `SlideInspectorPanel → button.onClick · xử lý thuộc tính JSX () → imageFileInputRef.current?.click`
- [289:30](../components/editor/slide-inspector-panel.tsx#L289) `SlideInspectorPanel → button.onClick · xử lý thuộc tính JSX () → setShowImageLibrary`
- [297:32](../components/editor/slide-inspector-panel.tsx#L297) `SlideInspectorPanel → button.onClick · xử lý thuộc tính JSX () → onChangeSection`
- [309:29](../components/editor/slide-inspector-panel.tsx#L309) `SlideInspectorPanel → ImageLibraryModal.onSelect · xử lý thuộc tính JSX (url) → onChangeSection`
- [310:28](../components/editor/slide-inspector-panel.tsx#L310) `SlideInspectorPanel → ImageLibraryModal.onClose · xử lý thuộc tính JSX () → setShowImageLibrary`
- [322:25](../components/editor/slide-inspector-panel.tsx#L322) `SlideInspectorPanel → input.onChange · xử lý thuộc tính JSX (event)`
- [343:51](../components/editor/slide-inspector-panel.tsx#L343) `SlideInspectorPanel → map · biến đổi từng phần tử (item)`
- [348:30](../components/editor/slide-inspector-panel.tsx#L348) `SlideInspectorPanel → button.onClick · xử lý thuộc tính JSX ()`
- [367:28](../components/editor/slide-inspector-panel.tsx#L367) `SlideInspectorPanel → button.onClick · xử lý thuộc tính JSX ()`
- [370:45](../components/editor/slide-inspector-panel.tsx#L370) `SlideInspectorPanel → setShowCustomThemePanel · cập nhật theo trạng thái trước (prev)`
- [390:28](../components/editor/slide-inspector-panel.tsx#L390) `SlideInspectorPanel → button.onClick · xử lý thuộc tính JSX ()`
- [416:29](../components/editor/slide-inspector-panel.tsx#L416) `SlideInspectorPanel → map · biến đổi từng phần tử (modeOpt)`
- [420:36](../components/editor/slide-inspector-panel.tsx#L420) `SlideInspectorPanel → button.onClick · xử lý thuộc tính JSX () → onUpdateCustomTheme`
- [439:29](../components/editor/slide-inspector-panel.tsx#L439) `SlideInspectorPanel → map · biến đổi từng phần tử (textOpt)`
- [443:36](../components/editor/slide-inspector-panel.tsx#L443) `SlideInspectorPanel → button.onClick · xử lý thuộc tính JSX () → onUpdateCustomTheme`
- [470:39](../components/editor/slide-inspector-panel.tsx#L470) `SlideInspectorPanel → input.onChange · xử lý thuộc tính JSX (event) → onUpdateCustomTheme`
- [476:37](../components/editor/slide-inspector-panel.tsx#L476) `SlideInspectorPanel → input.onChange · xử lý thuộc tính JSX (event) → onUpdateCustomTheme`
- [477:35](../components/editor/slide-inspector-panel.tsx#L477) `SlideInspectorPanel → input.onBlur · xử lý thuộc tính JSX () → onUpdateCustomTheme`
- [499:41](../components/editor/slide-inspector-panel.tsx#L499) `SlideInspectorPanel → input.onChange · xử lý thuộc tính JSX (event) → onUpdateCustomTheme`
- [505:39](../components/editor/slide-inspector-panel.tsx#L505) `SlideInspectorPanel → input.onChange · xử lý thuộc tính JSX (event) → onUpdateCustomTheme`
- [506:37](../components/editor/slide-inspector-panel.tsx#L506) `SlideInspectorPanel → input.onBlur · xử lý thuộc tính JSX () → onUpdateCustomTheme`
- [527:35](../components/editor/slide-inspector-panel.tsx#L527) `SlideInspectorPanel → input.onChange · xử lý thuộc tính JSX (event) → onUpdateCustomTheme`
- [541:32](../components/editor/slide-inspector-panel.tsx#L541) `SlideInspectorPanel → button.onClick · xử lý thuộc tính JSX () → bgFileInputRef.current?.click`
- [559:36](../components/editor/slide-inspector-panel.tsx#L559) `SlideInspectorPanel → button.onClick · xử lý thuộc tính JSX () → bgFileInputRef.current?.click`
- [581:33](../components/editor/slide-inspector-panel.tsx#L581) `SlideInspectorPanel → map · biến đổi từng phần tử (fitOpt)`
- [586:40](../components/editor/slide-inspector-panel.tsx#L586) `SlideInspectorPanel → button.onClick · xử lý thuộc tính JSX () → onUpdateActiveBg`
- [601:36](../components/editor/slide-inspector-panel.tsx#L601) `SlideInspectorPanel → button.onClick · xử lý thuộc tính JSX () → bgFileInputRef.current?.click`
- [627:37](../components/editor/slide-inspector-panel.tsx#L627) `SlideInspectorPanel → input.onChange · xử lý thuộc tính JSX (event) → onUpdateActiveBg`
- [680:27](../components/editor/slide-inspector-panel.tsx#L680) `SlideInspectorPanel → select.onChange · xử lý thuộc tính JSX (event) → onUpdateFont`
- [684:41](../components/editor/slide-inspector-panel.tsx#L684) `SlideInspectorPanel → map · biến đổi từng phần tử (opt)`
- [698:32](../components/editor/slide-inspector-panel.tsx#L698) `SlideInspectorPanel → button.onClick · xử lý thuộc tính JSX () → onUpdatePt`
- [712:35](../components/editor/slide-inspector-panel.tsx#L712) `SlideInspectorPanel → input.onChange · xử lý thuộc tính JSX (event)`
- [726:32](../components/editor/slide-inspector-panel.tsx#L726) `SlideInspectorPanel → button.onClick · xử lý thuộc tính JSX () → onUpdatePt`
- [741:32](../components/editor/slide-inspector-panel.tsx#L741) `SlideInspectorPanel → button.onClick · xử lý thuộc tính JSX () → onUpdateLinePt`
- [756:35](../components/editor/slide-inspector-panel.tsx#L756) `SlideInspectorPanel → input.onChange · xử lý thuộc tính JSX (event)`
- [770:32](../components/editor/slide-inspector-panel.tsx#L770) `SlideInspectorPanel → button.onClick · xử lý thuộc tính JSX () → onUpdateLinePt`
- [784:38](../components/editor/slide-inspector-panel.tsx#L784) `SlideInspectorPanel → map · biến đổi từng phần tử (btn)`
- [791:34](../components/editor/slide-inspector-panel.tsx#L791) `SlideInspectorPanel → button.onClick · xử lý thuộc tính JSX () → onUpdateAlign`
- [815:32](../components/editor/slide-inspector-panel.tsx#L815) `SlideInspectorPanel → button.onClick · xử lý thuộc tính JSX ()`
- [828:48](../components/editor/slide-inspector-panel.tsx#L828) `SlideInspectorPanel → map · biến đổi từng phần tử (swatch)`
- [835:36](../components/editor/slide-inspector-panel.tsx#L835) `SlideInspectorPanel → button.onClick · xử lý thuộc tính JSX ()`
- [852:32](../components/editor/slide-inspector-panel.tsx#L852) `SlideInspectorPanel → button.onClick · xử lý thuộc tính JSX () → setShowCustomColorPicker`
- [852:63](../components/editor/slide-inspector-panel.tsx#L852) `SlideInspectorPanel → setShowCustomColorPicker · cập nhật theo trạng thái trước (prev)`
- [880:37](../components/editor/slide-inspector-panel.tsx#L880) `SlideInspectorPanel → input.onChange · xử lý thuộc tính JSX (event) → onUpdateColor`
- [888:35](../components/editor/slide-inspector-panel.tsx#L888) `SlideInspectorPanel → input.onChange · xử lý thuộc tính JSX (event) → onUpdateColor`
- [889:33](../components/editor/slide-inspector-panel.tsx#L889) `SlideInspectorPanel → input.onBlur · xử lý thuộc tính JSX ()`

## components/editor/song-library-modal.tsx

- [30:33](../components/editor/song-library-modal.tsx#L30) `SongLibraryModal → filteredSongs = useMemo · tính giá trị ghi nhớ ()`
- [32:25](../components/editor/song-library-modal.tsx#L32) `SongLibraryModal → filter · lọc phần tử (song)`
- [53:16](../components/editor/song-library-modal.tsx#L53) `SongLibraryModal → div.onClick · xử lý thuộc tính JSX (event)`
- [88:27](../components/editor/song-library-modal.tsx#L88) `SongLibraryModal → input.onChange · xử lý thuộc tính JSX (event) → setQuery`
- [101:21](../components/editor/song-library-modal.tsx#L101) `SongLibraryModal → map · biến đổi từng phần tử (tab)`
- [105:28](../components/editor/song-library-modal.tsx#L105) `SongLibraryModal → button.onClick · xử lý thuộc tính JSX () → setScope`
- [118:40](../components/editor/song-library-modal.tsx#L118) `SongLibraryModal → map · biến đổi từng phần tử (cat)`
- [122:26](../components/editor/song-library-modal.tsx#L122) `SongLibraryModal → button.onClick · xử lý thuộc tính JSX () → setCategory`
- [143:34](../components/editor/song-library-modal.tsx#L143) `SongLibraryModal → map · biến đổi từng phần tử (song)`
- [172:32](../components/editor/song-library-modal.tsx#L172) `SongLibraryModal → button.onClick · xử lý thuộc tính JSX () → onSelectSong`

## components/editor/sortable-section-row.tsx

- [152:26](../components/editor/sortable-section-row.tsx#L152) `SortableSectionRow → button.onClick · xử lý thuộc tính JSX (event)`

## components/mass-editor.tsx

- [133:34](../components/mass-editor.tsx#L133) `MassEditor → availableSongs = useMemo · tính giá trị ghi nhớ ()`
- [134:36](../components/mass-editor.tsx#L134) `MassEditor → availablePrayers = useMemo · tính giá trị ghi nhớ ()`
- [136:42](../components/mass-editor.tsx#L136) `MassEditor → [mass, setMass] = useState · khởi tạo trạng thái ()`
- [145:75](../components/mass-editor.tsx#L145) `MassEditor → [persistedSlideId, setPersistedSlideId] = useState · khởi tạo trạng thái ()`
- [148:56](../components/mass-editor.tsx#L148) `MassEditor → [selectedId, setSelectedId] = useState · khởi tạo trạng thái ()`
- [168:5](../components/mass-editor.tsx#L168) `MassEditor → activePaddingLabel = useMemo · tính giá trị ghi nhớ ()`
- [192:13](../components/mass-editor.tsx#L192) `MassEditor → useEffect · đồng bộ với bên ngoài ()`
- [194:37](../components/mass-editor.tsx#L194) `MassEditor → timer = setTimeout · thực hiện sau độ trễ () → setNotice`
- [195:12](../components/mass-editor.tsx#L195) `MassEditor → hàm trả về (thường để dọn hiệu ứng React) () → window.clearTimeout`
- [205:30](../components/mass-editor.tsx#L205) `MassEditor → songLookup = useMemo · tính giá trị ghi nhớ ()`
- [213:5](../components/mass-editor.tsx#L213) `MassEditor → selectedSection = useMemo · tính giá trị ghi nhớ ()`
- [213:30](../components/mass-editor.tsx#L213) `MassEditor → find · tìm phần tử (section)`
- [217:36](../components/mass-editor.tsx#L217) `MassEditor → sectionSlidesMap = useMemo · tính giá trị ghi nhớ ()`
- [227:5](../components/mass-editor.tsx#L227) `MassEditor → totalSlides = useMemo · tính giá trị ghi nhớ () → mass.sections.reduce`
- [227:32](../components/mass-editor.tsx#L227) `MassEditor → reduce · tích lũy kết quả (sum, section)`
- [233:37](../components/mass-editor.tsx#L233) `MassEditor → pendingImageCount = useMemo · tính giá trị ghi nhớ () → countPendingImagesInSections`
- [235:41](../components/mass-editor.tsx#L235) `MassEditor → filteredSavedSections = useMemo · tính giá trị ghi nhớ ()`
- [239:7](../components/mass-editor.tsx#L239) `MassEditor → filter · lọc phần tử (item)`
- [248:13](../components/mass-editor.tsx#L248) `updateMassField → setMass · cập nhật theo trạng thái trước (current)`
- [259:15](../components/mass-editor.tsx#L259) `applyThemeToAllNonImageSections → setMass · cập nhật theo trạng thái trước (current)`
- [263:40](../components/mass-editor.tsx#L263) `applyThemeToAllNonImageSections → map · biến đổi từng phần tử (sec)`
- [267:47](../components/mass-editor.tsx#L267) `applyThemeToAllNonImageSections → syncedSlides = map · biến đổi từng phần tử (s)`
- [304:15](../components/mass-editor.tsx#L304) `applyStyleToAllNonImageSections → setMass · cập nhật theo trạng thái trước (current)`
- [318:42](../components/mass-editor.tsx#L318) `applyStyleToAllNonImageSections → map · biến đổi từng phần tử (sec)`
- [321:97](../components/mass-editor.tsx#L321) `applyStyleToAllNonImageSections → baseSlides = map · biến đổi từng phần tử (s)`
- [376:15](../components/mass-editor.tsx#L376) `updateSection → setMass · cập nhật theo trạng thái trước (current)`
- [378:40](../components/mass-editor.tsx#L378) `updateSection → map · biến đổi từng phần tử (section)`
- [388:40](../components/mass-editor.tsx#L388) `handleSelectedSectionChange → updateSection · callback ()`
- [394:13](../components/mass-editor.tsx#L394) `insertSectionAt → setMass · cập nhật theo trạng thái trước (current)`
- [469:13](../components/mass-editor.tsx#L469) `removeSection → setMass · cập nhật theo trạng thái trước (current)`
- [470:52](../components/mass-editor.tsx#L470) `removeSection → nextSections = filter · lọc phần tử (section)`
- [480:49](../components/mass-editor.tsx#L480) `duplicateSection → sourceIndex = findIndex · tìm vị trí (section)`
- [486:13](../components/mass-editor.tsx#L486) `duplicateSection → setMass · cập nhật theo trạng thái trước (current)`
- [520:32](../components/mass-editor.tsx#L520) `handleConfirmSaveSectionRow → find · tìm phần tử (item)`
- [540:34](../components/mass-editor.tsx#L540) `handleConfirmSaveSectionRow → forEach · xử lý từng phần tử (blobUrl) → revokePendingImageUrl`
- [542:26](../components/mass-editor.tsx#L542) `handleConfirmSaveSectionRow → setSavedSections · cập nhật theo trạng thái trước (prev)`
- [543:36](../components/mass-editor.tsx#L543) `handleConfirmSaveSectionRow → exists = some · kiểm tra có phần tử thỏa mãn (item)`
- [544:36](../components/mass-editor.tsx#L544) `handleConfirmSaveSectionRow → map · biến đổi từng phần tử (item)`
- [546:17](../components/mass-editor.tsx#L546) `handleConfirmSaveSectionRow → setMass · cập nhật theo trạng thái trước (current)`
- [548:42](../components/mass-editor.tsx#L548) `handleConfirmSaveSectionRow → map · biến đổi từng phần tử (item)`
- [576:13](../components/mass-editor.tsx#L576) `insertSavedSection → setMass · cập nhật theo trạng thái trước (current)`
- [583:24](../components/mass-editor.tsx#L583) `handleDeleteSavedSection → setSavedSections · cập nhật theo trạng thái trước (prev) → prev.filter`
- [583:46](../components/mass-editor.tsx#L583) `handleDeleteSavedSection → filter · lọc phần tử (item)`
- [584:15](../components/mass-editor.tsx#L584) `handleDeleteSavedSection → setMass · cập nhật theo trạng thái trước (current)`
- [586:40](../components/mass-editor.tsx#L586) `handleDeleteSavedSection → map · biến đổi từng phần tử (sec)`
- [637:34](../components/mass-editor.tsx#L637) `handleSaveModalToLibrary → forEach · xử lý từng phần tử (blobUrl) → revokePendingImageUrl`
- [639:26](../components/mass-editor.tsx#L639) `handleSaveModalToLibrary → setSavedSections · cập nhật theo trạng thái trước (prev)`
- [640:36](../components/mass-editor.tsx#L640) `handleSaveModalToLibrary → exists = some · kiểm tra có phần tử thỏa mãn (item)`
- [641:36](../components/mass-editor.tsx#L641) `handleSaveModalToLibrary → map · biến đổi từng phần tử (item)`
- [644:17](../components/mass-editor.tsx#L644) `handleSaveModalToLibrary → setMass · cập nhật theo trạng thái trước (current)`
- [646:42](../components/mass-editor.tsx#L646) `handleSaveModalToLibrary → map · biến đổi từng phần tử (sec)`
- [677:13](../components/mass-editor.tsx#L677) `handleDragEnd → setMass · cập nhật theo trạng thái trước (current)`
- [678:51](../components/mass-editor.tsx#L678) `handleDragEnd → oldIndex = findIndex · tìm vị trí (section)`
- [679:51](../components/mass-editor.tsx#L679) `handleDragEnd → newIndex = findIndex · tìm vị trí (section)`
- [706:65](../components/mass-editor.tsx#L706) `handleStartPresentation → catch · xử lý lỗi ()`
- [768:34](../components/mass-editor.tsx#L768) `handleSaveSlide → forEach · xử lý từng phần tử (blobUrl) → revokePendingImageUrl`
- [807:54](../components/mass-editor.tsx#L807) `handleExportPptx → catch · xử lý lỗi ()`
- [829:36](../components/mass-editor.tsx#L829) `MassEditor → studioHeaderSlot = useMemo · tính giá trị ghi nhớ ()`
- [846:44](../components/mass-editor.tsx#L846) `MassEditor → studioImageInspectorSlot = useMemo · tính giá trị ghi nhớ ()`
- [849:7](../components/mass-editor.tsx#L849) `MassEditor → coverSections = filter · lọc phần tử (sec)`
- [852:7](../components/mass-editor.tsx#L852) `MassEditor → otherCoverWithImage = find · tìm phần tử (sec)`
- [868:27](../components/mass-editor.tsx#L868) `MassEditor → ImageSectionUploader.onChangeCategory · xử lý thuộc tính JSX (imageCategory) → updateSection`
- [869:45](../components/mass-editor.tsx#L869) `MassEditor → updateSection · callback (sec)`
- [879:24](../components/mass-editor.tsx#L879) `MassEditor → ImageSectionUploader.onChangeImage · xử lý thuộc tính JSX (imageUrl) → updateSection`
- [880:45](../components/mass-editor.tsx#L880) `MassEditor → updateSection · callback (sec)`
- [882:22](../components/mass-editor.tsx#L882) `MassEditor → ImageSectionUploader.onChangeFit · xử lý thuộc tính JSX (imageFit) → updateSection`
- [883:45](../components/mass-editor.tsx#L883) `MassEditor → updateSection · callback (sec)`
- [885:29](../components/mass-editor.tsx#L885) `MassEditor → ImageSectionUploader.onApplyToAllCovers · xử lý thuộc tính JSX ()`
- [889:19](../components/mass-editor.tsx#L889) `MassEditor → setMass · cập nhật theo trạng thái trước (current)`
- [891:44](../components/mass-editor.tsx#L891) `MassEditor → map · biến đổi từng phần tử (sec)`
- [962:22](../components/mass-editor.tsx#L962) `MassEditor → button.onClick · xử lý thuộc tính JSX ()`
- [1021:22](../components/mass-editor.tsx#L1021) `MassEditor → button.onClick · xử lý thuộc tính JSX () → setNotice`
- [1043:25](../components/mass-editor.tsx#L1043) `MassEditor → input.onChange · xử lý thuộc tính JSX (event) → updateMassField`
- [1050:22](../components/mass-editor.tsx#L1050) `MassEditor → div.onClick · xử lý thuộc tính JSX ()`
- [1078:25](../components/mass-editor.tsx#L1078) `MassEditor → input.onChange · xử lý thuộc tính JSX (event) → updateMassField`
- [1130:31](../components/mass-editor.tsx#L1130) `MassEditor → DndContext.onDragCancel · xử lý thuộc tính JSX () → setActiveDragId`
- [1132:59](../components/mass-editor.tsx#L1132) `MassEditor → map · biến đổi từng phần tử (section)`
- [1134:40](../components/mass-editor.tsx#L1134) `MassEditor → map · biến đổi từng phần tử (section, index)`
- [1136:70](../components/mass-editor.tsx#L1136) `MassEditor → some · kiểm tra có phần tử thỏa mãn (item)`
- [1150:37](../components/mass-editor.tsx#L1150) `MassEditor → SortableSectionRow.onSelect · xử lý thuộc tính JSX ()`
- [1157:33](../components/mass-editor.tsx#L1157) `MassEditor → SortableSectionRow.onInsertAfter · xử lý thuộc tính JSX () → openAddSectionModal`
- [1163:40](../components/mass-editor.tsx#L1163) `MassEditor → SortableSectionRow.onDuplicate · xử lý thuộc tính JSX () → duplicateSection`
- [1164:35](../components/mass-editor.tsx#L1164) `MassEditor → SortableSectionRow.onSave · xử lý thuộc tính JSX () → openSaveSectionPrompt`
- [1165:37](../components/mass-editor.tsx#L1165) `MassEditor → SortableSectionRow.onDelete · xử lý thuộc tính JSX () → removeSection`
- [1174:24](../components/mass-editor.tsx#L1174) `MassEditor → (() => { const dragged = mass.sections.find((sec) => sec.id === activeDragId); if (!dragged) return null; retu · callback ()`
- [1175:60](../components/mass-editor.tsx#L1175) `MassEditor → dragged = find · tìm phần tử (sec)`
- [1193:28](../components/mass-editor.tsx#L1193) `MassEditor → button.onClick · xử lý thuộc tính JSX () → openAddSectionModal`
- [1226:29](../components/mass-editor.tsx#L1226) `MassEditor → input.onChange · xử lý thuộc tính JSX (event) → setSavedSectionQuery`
- [1234:30](../components/mass-editor.tsx#L1234) `MassEditor → button.onClick · xử lý thuộc tính JSX () → setSavedSectionQuery`
- [1254:44](../components/mass-editor.tsx#L1254) `MassEditor → map · biến đổi từng phần tử (saved)`
- [1275:36](../components/mass-editor.tsx#L1275) `MassEditor → button.onClick · xử lý thuộc tính JSX () → insertSavedSection`
- [1285:34](../components/mass-editor.tsx#L1285) `MassEditor → button.onClick · xử lý thuộc tính JSX () → openSavedSectionInModal`
- [1294:34](../components/mass-editor.tsx#L1294) `MassEditor → button.onClick · xử lý thuộc tính JSX ()`
- [1344:20](../components/mass-editor.tsx#L1344) `MassEditor → div.onClick · xử lý thuộc tính JSX ()`
- [1351:22](../components/mass-editor.tsx#L1351) `MassEditor → div.onClick · xử lý thuộc tính JSX (event) → event.stopPropagation`
- [1362:26](../components/mass-editor.tsx#L1362) `MassEditor → button.onClick · xử lý thuộc tính JSX ()`
- [1375:51](../components/mass-editor.tsx#L1375) `MassEditor → map · biến đổi từng phần tử (kind)`
- [1382:32](../components/mass-editor.tsx#L1382) `MassEditor → button.onClick · xử lý thuộc tính JSX () → addSection`
- [1424:28](../components/mass-editor.tsx#L1424) `MassEditor → button.onClick · xử lý thuộc tính JSX ()`
- [1466:20](../components/mass-editor.tsx#L1466) `MassEditor → SongLibraryModal.onClose · xử lý thuộc tính JSX ()`
- [1497:26](../components/mass-editor.tsx#L1497) `MassEditor → button.onClick · xử lý thuộc tính JSX () → setStudioModal`
- [1510:44](../components/mass-editor.tsx#L1510) `MassEditor → SectionStudioEditor.onSavedSectionTitleChange · xử lý thuộc tính JSX (nextSavedTitle) → setStudioModal`
- [1511:34](../components/mass-editor.tsx#L1511) `MassEditor → setStudioModal · cập nhật theo trạng thái trước (prev)`
- [1521:27](../components/mass-editor.tsx#L1521) `MassEditor → SectionStudioEditor.onChange · xử lý thuộc tính JSX (nextDraft) → setStudioModal`
- [1521:57](../components/mass-editor.tsx#L1521) `MassEditor → setStudioModal · cập nhật theo trạng thái trước (prev)`
- [1528:26](../components/mass-editor.tsx#L1528) `MassEditor → button.onClick · xử lý thuộc tính JSX () → setStudioModal`
- [1537:26](../components/mass-editor.tsx#L1537) `MassEditor → button.onClick · xử lý thuộc tính JSX ()`
- [1553:36](../components/mass-editor.tsx#L1553) `MassEditor → find · tìm phần tử (item)`
- [1559:34](../components/mass-editor.tsx#L1559) `MassEditor → some · kiểm tra có phần tử thỏa mãn (item)`
- [1562:22](../components/mass-editor.tsx#L1562) `MassEditor → SaveSectionModal.onConfirm · xử lý thuộc tính JSX (savedName, mode)`
- [1563:20](../components/mass-editor.tsx#L1563) `MassEditor → SaveSectionModal.onClose · xử lý thuộc tính JSX ()`
- [1575:20](../components/mass-editor.tsx#L1575) `MassEditor → PresentationLaunchModal.onClose · xử lý thuộc tính JSX () → setLaunchDeck`
- [1584:19](../components/mass-editor.tsx#L1584) `MassEditor → FullscreenPlayer.onExit · xử lý thuộc tính JSX () → setActivePresentation`
- [1595:19](../components/mass-editor.tsx#L1595) `MassEditor → PresenterConsole.onExit · xử lý thuộc tính JSX () → setActivePresentation`

## components/presentation/audience-window.tsx

- [25:37](../components/presentation/audience-window.tsx#L25) `subscribeScreenChange → biểu thức ()`
- [67:13](../components/presentation/audience-window.tsx#L67) `AudienceWindow → useEffect · đồng bộ với bên ngoài ()`
- [70:12](../components/presentation/audience-window.tsx#L70) `AudienceWindow → hàm trả về (thường để dọn hiệu ứng React) () → document.removeEventListener`
- [73:13](../components/presentation/audience-window.tsx#L73) `AudienceWindow → useEffect · đồng bộ với bên ngoài ()`
- [93:48](../components/presentation/audience-window.tsx#L93) `handleIncoming → catch · xử lý lỗi ()`
- [111:36](../components/presentation/audience-window.tsx#L111) `AudienceWindow → retryTimer = setInterval · thực hiện định kỳ ()`
- [124:12](../components/presentation/audience-window.tsx#L124) `AudienceWindow → hàm trả về (thường để dọn hiệu ứng React) ()`
- [151:32](../components/presentation/audience-window.tsx#L151) `openFullscreenOnProjector → find · tìm phần tử (s)`
- [152:32](../components/presentation/audience-window.tsx#L152) `openFullscreenOnProjector → find · tìm phần tử (s)`
- [169:13](../components/presentation/audience-window.tsx#L169) `AudienceWindow → useEffect · đồng bộ với bên ngoài ()`
- [191:12](../components/presentation/audience-window.tsx#L191) `AudienceWindow → hàm trả về (thường để dọn hiệu ứng React) () → window.removeEventListener`
- [218:22](../components/presentation/audience-window.tsx#L218) `AudienceWindow → div.onDoubleClick · xử lý thuộc tính JSX ()`
- [255:24](../components/presentation/audience-window.tsx#L255) `AudienceWindow → button.onClick · xử lý thuộc tính JSX ()`
- [264:22](../components/presentation/audience-window.tsx#L264) `AudienceWindow → button.onClick · xử lý thuộc tính JSX ()`

## components/presentation/fullscreen-player.tsx

- [20:52](../components/presentation/fullscreen-player.tsx#L20) `FullscreenPlayer → [currentIndex, setCurrentIndex] = useState · khởi tạo trạng thái () → Math.min`
- [32:21](../components/presentation/fullscreen-player.tsx#L32) `goNext → setCurrentIndex · cập nhật theo trạng thái trước (prev) → Math.min`
- [36:21](../components/presentation/fullscreen-player.tsx#L36) `goPrev → setCurrentIndex · cập nhật theo trạng thái trước (prev) → Math.max`
- [41:44](../components/presentation/fullscreen-player.tsx#L41) `exitPresentation → catch · xử lý lỗi ()`
- [46:13](../components/presentation/fullscreen-player.tsx#L46) `FullscreenPlayer → useEffect · đồng bộ với bên ngoài ()`
- [59:12](../components/presentation/fullscreen-player.tsx#L59) `FullscreenPlayer → hàm trả về (thường để dọn hiệu ứng React) () → document.removeEventListener`
- [62:13](../components/presentation/fullscreen-player.tsx#L62) `FullscreenPlayer → useEffect · đồng bộ với bên ngoài ()`
- [76:21](../components/presentation/fullscreen-player.tsx#L76) `onKeyDown → setShowGrid · cập nhật theo trạng thái trước (prev)`
- [105:12](../components/presentation/fullscreen-player.tsx#L105) `FullscreenPlayer → hàm trả về (thường để dọn hiệu ứng React) () → window.removeEventListener`
- [119:18](../components/presentation/fullscreen-player.tsx#L119) `FullscreenPlayer → div.onClick · xử lý thuộc tính JSX (event)`
- [146:20](../components/presentation/fullscreen-player.tsx#L146) `FullscreenPlayer → div.onClick · xử lý thuộc tính JSX (event) → event.stopPropagation`
- [182:22](../components/presentation/fullscreen-player.tsx#L182) `FullscreenPlayer → button.onClick · xử lý thuộc tính JSX () → setShowGrid`
- [182:40](../components/presentation/fullscreen-player.tsx#L182) `FullscreenPlayer → setShowGrid · cập nhật theo trạng thái trước (prev)`
- [208:20](../components/presentation/fullscreen-player.tsx#L208) `FullscreenPlayer → div.onClick · xử lý thuộc tính JSX (event) → event.stopPropagation`
- [218:24](../components/presentation/fullscreen-player.tsx#L218) `FullscreenPlayer → button.onClick · xử lý thuộc tính JSX () → setShowGrid`
- [226:32](../components/presentation/fullscreen-player.tsx#L226) `FullscreenPlayer → map · biến đổi từng phần tử (sec)`
- [234:36](../components/presentation/fullscreen-player.tsx#L234) `FullscreenPlayer → map · biến đổi từng phần tử (slide)`
- [240:36](../components/presentation/fullscreen-player.tsx#L240) `FullscreenPlayer → button.onClick · xử lý thuộc tính JSX ()`

## components/presentation/presentation-launch-modal.tsx

- [39:16](../components/presentation/presentation-launch-modal.tsx#L39) `PresentationLaunchModal → div.onClick · xử lý thuộc tính JSX (event)`
- [77:26](../components/presentation/presentation-launch-modal.tsx#L77) `PresentationLaunchModal → button.onClick · xử lý thuộc tính JSX () → setStartFrom`
- [104:26](../components/presentation/presentation-launch-modal.tsx#L104) `PresentationLaunchModal → button.onClick · xử lý thuộc tính JSX () → setStartFrom`
- [139:26](../components/presentation/presentation-launch-modal.tsx#L139) `PresentationLaunchModal → button.onClick · xử lý thuộc tính JSX () → setDisplayMode`
- [165:26](../components/presentation/presentation-launch-modal.tsx#L165) `PresentationLaunchModal → button.onClick · xử lý thuộc tính JSX () → setDisplayMode`
- [211:22](../components/presentation/presentation-launch-modal.tsx#L211) `PresentationLaunchModal → button.onClick · xử lý thuộc tính JSX () → onStart`

## components/presentation/presentation-slide-stage.tsx

- [40:13](../components/presentation/presentation-slide-stage.tsx#L40) `PresentationSlideStage → useEffect · đồng bộ với bên ngoài ()`
- [54:41](../components/presentation/presentation-slide-stage.tsx#L54) `PresentationSlideStage → observer = ResizeObserver · callback (entries)`
- [59:12](../components/presentation/presentation-slide-stage.tsx#L59) `PresentationSlideStage → hàm trả về (thường để dọn hiệu ứng React) () → observer.disconnect`

## components/presentation/presentation-utils.ts

- [23:42](../components/presentation/presentation-utils.ts#L23) `revealChrome → setTimeout · thực hiện sau độ trễ () → setShowChrome`
- [26:13](../components/presentation/presentation-utils.ts#L26) `useIdleAutoHide → useEffect · đồng bộ với bên ngoài ()`
- [27:42](../components/presentation/presentation-utils.ts#L27) `useIdleAutoHide → setTimeout · thực hiện sau độ trễ () → setShowChrome`
- [28:12](../components/presentation/presentation-utils.ts#L28) `useIdleAutoHide → hàm trả về (thường để dọn hiệu ứng React) ()`

## components/presentation/presenter-console.tsx

- [47:52](../components/presentation/presenter-console.tsx#L47) `PresenterConsole → [currentIndex, setCurrentIndex] = useState · khởi tạo trạng thái () → Math.min`
- [53:46](../components/presentation/presenter-console.tsx#L53) `PresenterConsole → [clockText, setClockText] = useState · khởi tạo trạng thái () → new Date().toLocaleTimeString`
- [62:13](../components/presentation/presenter-console.tsx#L62) `PresenterConsole → useEffect · đồng bộ với bên ngoài ()`
- [96:13](../components/presentation/presenter-console.tsx#L96) `PresenterConsole → useEffect · đồng bộ với bên ngoài ()`
- [111:25](../components/presentation/presenter-console.tsx#L111) `handleIncoming → setCurrentIndex · cập nhật theo trạng thái trước (prev) → Math.min`
- [122:12](../components/presentation/presenter-console.tsx#L122) `PresenterConsole → hàm trả về (thường để dọn hiệu ứng React) ()`
- [130:13](../components/presentation/presenter-console.tsx#L130) `PresenterConsole → useEffect · đồng bộ với bên ngoài ()`
- [139:13](../components/presentation/presenter-console.tsx#L139) `PresenterConsole → useEffect · đồng bộ với bên ngoài ()`
- [140:31](../components/presentation/presenter-console.tsx#L140) `PresenterConsole → timer = setInterval · thực hiện định kỳ ()`
- [147:12](../components/presentation/presenter-console.tsx#L147) `PresenterConsole → hàm trả về (thường để dọn hiệu ứng React) () → clearInterval`
- [151:13](../components/presentation/presenter-console.tsx#L151) `PresenterConsole → useEffect · đồng bộ với bên ngoài ()`
- [152:31](../components/presentation/presenter-console.tsx#L152) `PresenterConsole → timer = setInterval · thực hiện định kỳ ()`
- [153:25](../components/presentation/presenter-console.tsx#L153) `PresenterConsole → setElapsedSeconds · cập nhật theo trạng thái trước (prev)`
- [156:12](../components/presentation/presenter-console.tsx#L156) `PresenterConsole → hàm trả về (thường để dọn hiệu ứng React) () → clearInterval`
- [160:13](../components/presentation/presenter-console.tsx#L160) `PresenterConsole → useEffect · đồng bộ với bên ngoài ()`
- [189:21](../components/presentation/presenter-console.tsx#L189) `goNext → setCurrentIndex · cập nhật theo trạng thái trước (prev) → Math.min`
- [193:21](../components/presentation/presenter-console.tsx#L193) `goPrev → setCurrentIndex · cập nhật theo trạng thái trước (prev) → Math.max`
- [204:13](../components/presentation/presenter-console.tsx#L204) `PresenterConsole → useEffect · đồng bộ với bên ngoài ()`
- [233:12](../components/presentation/presenter-console.tsx#L233) `PresenterConsole → hàm trả về (thường để dọn hiệu ứng React) () → window.removeEventListener`
- [284:24](../components/presentation/presenter-console.tsx#L284) `PresenterConsole → button.onClick · xử lý thuộc tính JSX () → setElapsedSeconds`
- [426:34](../components/presentation/presenter-console.tsx#L426) `PresenterConsole → map · biến đổi từng phần tử (sec)`
- [432:30](../components/presentation/presenter-console.tsx#L432) `PresenterConsole → button.onClick · xử lý thuộc tính JSX () → jumpToSlide`
- [449:32](../components/presentation/presenter-console.tsx#L449) `PresenterConsole → map · biến đổi từng phần tử (sec)`
- [465:36](../components/presentation/presenter-console.tsx#L465) `PresenterConsole → map · biến đổi từng phần tử (slide)`
- [470:32](../components/presentation/presenter-console.tsx#L470) `PresenterConsole → button.ref · xử lý thuộc tính JSX (node)`
- [478:36](../components/presentation/presenter-console.tsx#L478) `PresenterConsole → button.onClick · xử lý thuộc tính JSX () → jumpToSlide`

## components/reset-password-form.tsx

- [82:27](../components/reset-password-form.tsx#L82) `ResetPasswordForm → form.onSubmit · xử lý thuộc tính JSX (event)`
- [86:26](../components/reset-password-form.tsx#L86) `ResetPasswordForm → button.onClick · xử lý thuộc tính JSX () → setShowPasswords`
- [86:49](../components/reset-password-form.tsx#L86) `ResetPasswordForm → setShowPasswords · cập nhật theo trạng thái trước (prev)`
- [103:27](../components/reset-password-form.tsx#L103) `ResetPasswordForm → input.onChange · xử lý thuộc tính JSX (event) → setPassword`
- [118:27](../components/reset-password-form.tsx#L118) `ResetPasswordForm → input.onChange · xử lý thuộc tính JSX (event) → setConfirmPassword`

## components/saved-section-studio.tsx

- [128:69](../components/saved-section-studio.tsx#L128) `SavedSectionStudio → [activeSavedId, setActiveSavedId] = useState · khởi tạo trạng thái ()`
- [129:56](../components/saved-section-studio.tsx#L129) `SavedSectionStudio → [savedTitle, setSavedTitle] = useState · khởi tạo trạng thái ()`
- [130:65](../components/saved-section-studio.tsx#L130) `SavedSectionStudio → [draftSection, setDraftSection] = useState · khởi tạo trạng thái ()`
- [146:13](../components/saved-section-studio.tsx#L146) `SavedSectionStudio → useEffect · đồng bộ với bên ngoài ()`
- [152:12](../components/saved-section-studio.tsx#L152) `SavedSectionStudio → hàm trả về (thường để dọn hiệu ứng React) () → window.removeEventListener`
- [155:36](../components/saved-section-studio.tsx#L155) `SavedSectionStudio → filteredSections = useMemo · tính giá trị ghi nhớ ()`
- [159:7](../components/saved-section-studio.tsx#L159) `SavedSectionStudio → filter · lọc phần tử (item)`
- [221:21](../components/saved-section-studio.tsx#L221) `performSave → startTransition · callback ()`
- [252:31](../components/saved-section-studio.tsx#L252) `performSave → forEach · xử lý từng phần tử (blobUrl) → revokePendingImageUrl`
- [257:22](../components/saved-section-studio.tsx#L257) `performSave → setSavedList · cập nhật theo trạng thái trước (prev)`
- [258:36](../components/saved-section-studio.tsx#L258) `performSave → exists = some · kiểm tra có phần tử thỏa mãn (item)`
- [259:36](../components/saved-section-studio.tsx#L259) `performSave → map · biến đổi từng phần tử (item)`
- [284:21](../components/saved-section-studio.tsx#L284) `handleDelete → startTransition · callback ()`
- [287:44](../components/saved-section-studio.tsx#L287) `handleDelete → remaining = filter · lọc phần tử (item)`
- [310:38](../components/saved-section-studio.tsx#L310) `SavedSectionStudio → imageInspectorSlot = useMemo · tính giá trị ghi nhớ ()`
- [322:27](../components/saved-section-studio.tsx#L322) `SavedSectionStudio → ImageSectionUploader.onChangeCategory · xử lý thuộc tính JSX (imageCategory) → setDraftSection`
- [323:27](../components/saved-section-studio.tsx#L323) `SavedSectionStudio → setDraftSection · cập nhật theo trạng thái trước (sec)`
- [333:24](../components/saved-section-studio.tsx#L333) `SavedSectionStudio → ImageSectionUploader.onChangeImage · xử lý thuộc tính JSX (imageUrl) → setDraftSection`
- [334:27](../components/saved-section-studio.tsx#L334) `SavedSectionStudio → setDraftSection · cập nhật theo trạng thái trước (sec)`
- [336:22](../components/saved-section-studio.tsx#L336) `SavedSectionStudio → ImageSectionUploader.onChangeFit · xử lý thuộc tính JSX (imageFit) → setDraftSection`
- [337:27](../components/saved-section-studio.tsx#L337) `SavedSectionStudio → setDraftSection · cập nhật theo trạng thái trước (sec)`
- [339:29](../components/saved-section-studio.tsx#L339) `SavedSectionStudio → ImageSectionUploader.onApplyToAllCovers · xử lý thuộc tính JSX ()`
- [395:22](../components/saved-section-studio.tsx#L395) `SavedSectionStudio → button.onClick · xử lý thuộc tính JSX () → setShowNewKindModal`
- [405:25](../components/saved-section-studio.tsx#L405) `SavedSectionStudio → input.onChange · xử lý thuộc tính JSX (event) → setSearchQuery`
- [419:36](../components/saved-section-studio.tsx#L419) `SavedSectionStudio → map · biến đổi từng phần tử (item)`
- [433:52](../components/saved-section-studio.tsx#L433) `SavedSectionStudio → button.onClick · xử lý thuộc tính JSX () → selectSaved`
- [457:32](../components/saved-section-studio.tsx#L457) `SavedSectionStudio → button.onClick · xử lý thuộc tính JSX () → handleDelete`
- [488:50](../components/saved-section-studio.tsx#L488) `SavedSectionStudio → map · biến đổi từng phần tử (kind)`
- [496:36](../components/saved-section-studio.tsx#L496) `SavedSectionStudio → button.onClick · xử lý thuộc tính JSX () → handleQuickKindSelect`
- [546:26](../components/saved-section-studio.tsx#L546) `SavedSectionStudio → button.onClick · xử lý thuộc tính JSX ()`
- [603:20](../components/saved-section-studio.tsx#L603) `SavedSectionStudio → div.onClick · xử lý thuộc tính JSX () → setShowNewKindModal`
- [607:22](../components/saved-section-studio.tsx#L607) `SavedSectionStudio → div.onClick · xử lý thuộc tính JSX (event) → event.stopPropagation`
- [618:26](../components/saved-section-studio.tsx#L618) `SavedSectionStudio → button.onClick · xử lý thuộc tính JSX () → setShowNewKindModal`
- [627:49](../components/saved-section-studio.tsx#L627) `SavedSectionStudio → map · biến đổi từng phần tử (kind)`
- [634:30](../components/saved-section-studio.tsx#L634) `SavedSectionStudio → button.onClick · xử lý thuộc tính JSX () → startDraftOfKind`
- [671:26](../components/saved-section-studio.tsx#L671) `SavedSectionStudio → button.onClick · xử lý thuộc tính JSX ()`
- [699:20](../components/saved-section-studio.tsx#L699) `SavedSectionStudio → SongLibraryModal.onClose · xử lý thuộc tính JSX () → setShowSongLibraryModal`
- [710:22](../components/saved-section-studio.tsx#L710) `SavedSectionStudio → SaveSectionModal.onConfirm · xử lý thuộc tính JSX (savedName) → performSave`
- [711:20](../components/saved-section-studio.tsx#L711) `SavedSectionStudio → SaveSectionModal.onClose · xử lý thuộc tính JSX ()`

## components/section-studio-editor.tsx

- [193:43](../components/section-studio-editor.tsx#L193) `SectionStudioEditorInner → availableSongsForInsert = useMemo · tính giá trị ghi nhớ ()`
- [194:36](../components/section-studio-editor.tsx#L194) `SectionStudioEditorInner → availablePrayers = useMemo · tính giá trị ghi nhớ ()`
- [238:5](../components/section-studio-editor.tsx#L238) `SectionStudioEditorInner → linkedSong = useMemo · tính giá trị ghi nhớ ()`
- [238:49](../components/section-studio-editor.tsx#L238) `SectionStudioEditorInner → find · tìm phần tử (item)`
- [243:5](../components/section-studio-editor.tsx#L243) `SectionStudioEditorInner → effectiveSlidePadding = useMemo · tính giá trị ghi nhớ () → resolveSectionSlidePadding`
- [248:34](../components/section-studio-editor.tsx#L248) `SectionStudioEditorInner → editableSlides = useMemo · tính giá trị ghi nhớ ()`
- [266:38](../components/section-studio-editor.tsx#L266) `SectionStudioEditorInner → selectedOrderedIds = useMemo · tính giá trị ghi nhớ ()`
- [270:50](../components/section-studio-editor.tsx#L270) `SectionStudioEditorInner → filter · lọc phần tử (s) → pickedSet.has`
- [270:82](../components/section-studio-editor.tsx#L270) `SectionStudioEditorInner → validOrdered = map · biến đổi từng phần tử (s)`
- [276:33](../components/section-studio-editor.tsx#L276) `SectionStudioEditorInner → selectedIdSet = useMemo · tính giá trị ghi nhớ ()`
- [278:38](../components/section-studio-editor.tsx#L278) `SectionStudioEditorInner → draggingClusterSet = useMemo · tính giá trị ghi nhớ ()`
- [279:38](../components/section-studio-editor.tsx#L279) `SectionStudioEditorInner → selectionAnchorIdx = useMemo · tính giá trị ghi nhớ ()`
- [281:46](../components/section-studio-editor.tsx#L281) `SectionStudioEditorInner → found = findIndex · tìm vị trí (s)`
- [287:13](../components/section-studio-editor.tsx#L287) `SectionStudioEditorInner → useEffect · đồng bộ với bên ngoài ()`
- [296:12](../components/section-studio-editor.tsx#L296) `SectionStudioEditorInner → hàm trả về (thường để dọn hiệu ứng React) () → window.removeEventListener`
- [299:13](../components/section-studio-editor.tsx#L299) `SectionStudioEditorInner → useEffect · đồng bộ với bên ngoài ()`
- [387:13](../components/section-studio-editor.tsx#L387) `SectionStudioEditorInner → useEffect · đồng bộ với bên ngoài ()`
- [401:12](../components/section-studio-editor.tsx#L401) `SectionStudioEditorInner → hàm trả về (thường để dọn hiệu ứng React) () → observer.disconnect`
- [430:19](../components/section-studio-editor.tsx#L430) `SectionStudioEditorInner → useLayoutEffect · đồng bộ bố cục ()`
- [462:13](../components/section-studio-editor.tsx#L462) `SectionStudioEditorInner → useEffect · đồng bộ với bên ngoài ()`
- [475:12](../components/section-studio-editor.tsx#L475) `SectionStudioEditorInner → hàm trả về (thường để dọn hiệu ứng React) ()`
- [482:13](../components/section-studio-editor.tsx#L482) `SectionStudioEditorInner → useEffect · đồng bộ với bên ngoài ()`
- [534:25](../components/section-studio-editor.tsx#L534) `selectSlide → setCursorSyncTick · cập nhật theo trạng thái trước (tick)`
- [556:65](../components/section-studio-editor.tsx#L556) `handleThumbnailClick → rangeIds = map · biến đổi từng phần tử (s)`
- [572:62](../components/section-studio-editor.tsx#L572) `handleThumbnailClick → remainingFirstIdx = findIndex · tìm vị trí (s) → nextSet.has`
- [578:49](../components/section-studio-editor.tsx#L578) `handleThumbnailClick → filter · lọc phần tử (s) → nextSet.has`
- [578:79](../components/section-studio-editor.tsx#L578) `handleThumbnailClick → nextOrdered = map · biến đổi từng phần tử (s)`
- [655:51](../components/section-studio-editor.tsx#L655) `updateSelectionFromPointer → firstIdx = findIndex · tìm vị trí (s)`
- [706:27](../components/section-studio-editor.tsx#L706) `handlePointerUp → setTimeout · thực hiện sau độ trễ ()`
- [761:43](../components/section-studio-editor.tsx#L761) `updateActiveSlide → nextSlides = map · biến đổi từng phần tử (item, idx)`
- [785:25](../components/section-studio-editor.tsx#L785) `runBodyEditOp → setCursorSyncTick · cập nhật theo trạng thái trước (tick)`
- [879:25](../components/section-studio-editor.tsx#L879) `handleEditableBodyKeyDown → setCursorSyncTick · cập nhật theo trạng thái trước (tick)`
- [890:27](../components/section-studio-editor.tsx#L890) `handleEditableBodyKeyDown → setCursorSyncTick · cập nhật theo trạng thái trước (tick)`
- [1006:45](../components/section-studio-editor.tsx#L1006) `handleApplyThemeToCurrentSection → syncedSlides = map · biến đổi từng phần tử (s)`
- [1035:45](../components/section-studio-editor.tsx#L1035) `handleApplyThemeToAll → syncedSlides = map · biến đổi từng phần tử (s)`
- [1050:45](../components/section-studio-editor.tsx#L1050) `handleApplyAllSettingsToAllSlides → syncedSlides = map · biến đổi từng phần tử (s)`
- [1168:45](../components/section-studio-editor.tsx#L1168) `toggleActiveSlideHeading → nextSlides = map · biến đổi từng phần tử (item, idx)`
- [1179:45](../components/section-studio-editor.tsx#L1179) `toggleActiveSlideHeading → nextSlides = map · biến đổi từng phần tử (item, idx)`
- [1193:43](../components/section-studio-editor.tsx#L1193) `toggleActiveSlideHeading → nextSlides = map · biến đổi từng phần tử (item, idx)`
- [1286:47](../components/section-studio-editor.tsx#L1286) `handleThumbDragEnd → nextActiveIdx = findIndex · tìm vị trí (item)`
- [1289:47](../components/section-studio-editor.tsx#L1289) `handleThumbDragEnd → filter · lọc phần tử (item) → clusterSet.has`
- [1289:86](../components/section-studio-editor.tsx#L1289) `handleThumbDragEnd → nextOrderedIds = map · biến đổi từng phần tử (item)`
- [1313:23](../components/section-studio-editor.tsx#L1313) `addBlankSlideAfterCurrent → setCursorSyncTick · cập nhật theo trạng thái trước (tick)`
- [1341:28](../components/section-studio-editor.tsx#L1341) `duplicateSelectedSlides → forEach · xử lý từng phần tử (slide, idx)`
- [1357:34](../components/section-studio-editor.tsx#L1357) `duplicateSelectedSlides → clonedIds = map · biến đổi từng phần tử (s)`
- [1365:46](../components/section-studio-editor.tsx#L1365) `removeSlideAt → nextSlides = filter · lọc phần tử (_, idx)`
- [1381:45](../components/section-studio-editor.tsx#L1381) `removeSelectedSlides → remaining = filter · lọc phần tử (s)`
- [1387:54](../components/section-studio-editor.tsx#L1387) `removeSelectedSlides → firstDeletedIdx = findIndex · tìm vị trí (s) → selectedIdSet.has`
- [1413:40](../components/section-studio-editor.tsx#L1413) `appendSongPartSlides → part = find · tìm phần tử (item)`
- [1426:25](../components/section-studio-editor.tsx#L1426) `appendSongPartSlides → map · biến đổi từng phần tử (s)`
- [1450:29](../components/section-studio-editor.tsx#L1450) `applyRepeatChorusSlides → map · biến đổi từng phần tử (s)`
- [1470:40](../components/section-studio-editor.tsx#L1470) `insertPresetPrayer → syncedSlides = map · biến đổi từng phần tử (s, idx)`
- [1502:24](../components/section-studio-editor.tsx#L1502) `insertPresetSongAsText → forEach · xử lý từng phần tử (part, partIdx)`
- [1524:22](../components/section-studio-editor.tsx#L1524) `insertPresetSongAsText → forEach · xử lý từng phần tử (body, chunkIdx)`
- [1677:71](../components/section-studio-editor.tsx#L1677) `SectionStudioEditorInner → findIndex · tìm vị trí (s)`
- [1809:30](../components/section-studio-editor.tsx#L1809) `SectionStudioEditorInner → button.onClick · xử lý thuộc tính JSX () → selectSlide`
- [1855:38](../components/section-studio-editor.tsx#L1855) `SectionStudioEditorInner → div.onClick · xử lý thuộc tính JSX (event)`
- [1877:42](../components/section-studio-editor.tsx#L1877) `SectionStudioEditorInner → input.onFocus · xử lý thuộc tính JSX ()`
- [1882:41](../components/section-studio-editor.tsx#L1882) `SectionStudioEditorInner → input.onBlur · xử lý thuộc tính JSX () → setIsEditingTitle`
- [1883:43](../components/section-studio-editor.tsx#L1883) `SectionStudioEditorInner → input.onChange · xử lý thuộc tính JSX (event)`
- [1886:73](../components/section-studio-editor.tsx#L1886) `SectionStudioEditorInner → nextSlides = map · biến đổi từng phần tử (item, idx)`
- [1921:50](../components/section-studio-editor.tsx#L1921) `SectionStudioEditorInner → button.onMouseDown · xử lý thuộc tính JSX (event) → event.preventDefault`
- [1922:46](../components/section-studio-editor.tsx#L1922) `SectionStudioEditorInner → button.onClick · xử lý thuộc tính JSX (event)`
- [1925:50](../components/section-studio-editor.tsx#L1925) `SectionStudioEditorInner → setTimeout · thực hiện sau độ trễ () → subheadingInputRef.current?.focus`
- [1939:42](../components/section-studio-editor.tsx#L1939) `SectionStudioEditorInner → div.onClick · xử lý thuộc tính JSX (event)`
- [1953:50](../components/section-studio-editor.tsx#L1953) `SectionStudioEditorInner → button.onMouseDown · xử lý thuộc tính JSX (event) → event.preventDefault`
- [1954:46](../components/section-studio-editor.tsx#L1954) `SectionStudioEditorInner → button.onClick · xử lý thuộc tính JSX (event)`
- [1970:44](../components/section-studio-editor.tsx#L1970) `SectionStudioEditorInner → input.onFocus · xử lý thuộc tính JSX ()`
- [1975:43](../components/section-studio-editor.tsx#L1975) `SectionStudioEditorInner → input.onBlur · xử lý thuộc tính JSX () → setIsEditingSubheading`
- [1976:45](../components/section-studio-editor.tsx#L1976) `SectionStudioEditorInner → input.onChange · xử lý thuộc tính JSX (event) → updateActiveSlide`
- [1997:38](../components/section-studio-editor.tsx#L1997) `SectionStudioEditorInner → div.onClick · xử lý thuộc tính JSX (event)`
- [2056:40](../components/section-studio-editor.tsx#L2056) `SectionStudioEditorInner → div.onFocus · xử lý thuộc tính JSX ()`
- [2060:39](../components/section-studio-editor.tsx#L2060) `SectionStudioEditorInner → div.onBlur · xử lý thuộc tính JSX () → setIsEditingBody`
- [2062:51](../components/section-studio-editor.tsx#L2062) `SectionStudioEditorInner → div.onCompositionStart · xử lý thuộc tính JSX ()`
- [2065:49](../components/section-studio-editor.tsx#L2065) `SectionStudioEditorInner → div.onCompositionEnd · xử lý thuộc tính JSX ()`
- [2097:30](../components/section-studio-editor.tsx#L2097) `SectionStudioEditorInner → button.onClick · xử lý thuộc tính JSX () → selectSlide`
- [2168:34](../components/section-studio-editor.tsx#L2168) `SectionStudioEditorInner → button.onClick · xử lý thuộc tính JSX () → setShowClearAllSlidesConfirm`
- [2197:30](../components/section-studio-editor.tsx#L2197) `SectionStudioEditorInner → button.onClick · xử lý thuộc tính JSX () → scrollThumbTrack`
- [2211:37](../components/section-studio-editor.tsx#L2211) `SectionStudioEditorInner → DndContext.onDragCancel · xử lý thuộc tính JSX ()`
- [2217:51](../components/section-studio-editor.tsx#L2217) `SectionStudioEditorInner → map · biến đổi từng phần tử (s)`
- [2225:47](../components/section-studio-editor.tsx#L2225) `SectionStudioEditorInner → map · biến đổi từng phần tử (slideItem, idx)`
- [2239:41](../components/section-studio-editor.tsx#L2239) `SectionStudioEditorInner → SortableSlideThumbnail.onSelect · xử lý thuộc tính JSX (event) → handleThumbnailClick`
- [2240:44](../components/section-studio-editor.tsx#L2240) `SectionStudioEditorInner → SortableSlideThumbnail.onDuplicate · xử lý thuộc tính JSX () → duplicateSlideAt`
- [2241:41](../components/section-studio-editor.tsx#L2241) `SectionStudioEditorInner → SortableSlideThumbnail.onRemove · xử lý thuộc tính JSX () → removeSlideAt`
- [2331:30](../components/section-studio-editor.tsx#L2331) `SectionStudioEditorInner → button.onClick · xử lý thuộc tính JSX () → scrollThumbTrack`
- [2348:28](../components/section-studio-editor.tsx#L2348) `SectionStudioEditorInner → div.onClick · xử lý thuộc tính JSX () → setShowClearAllSlidesConfirm`
- [2352:30](../components/section-studio-editor.tsx#L2352) `SectionStudioEditorInner → div.onClick · xử lý thuộc tính JSX (event) → event.stopPropagation`
- [2368:34](../components/section-studio-editor.tsx#L2368) `SectionStudioEditorInner → button.onClick · xử lý thuộc tính JSX () → setShowClearAllSlidesConfirm`
- [2383:36](../components/section-studio-editor.tsx#L2383) `SectionStudioEditorInner → button.onClick · xử lý thuộc tính JSX () → setShowClearAllSlidesConfirm`
- [2406:43](../components/section-studio-editor.tsx#L2406) `SectionStudioEditorInner → map · biến đổi từng phần tử (part)`
- [2410:34](../components/section-studio-editor.tsx#L2410) `SectionStudioEditorInner → button.onClick · xử lý thuộc tính JSX () → appendSongPartSlides`
- [2442:30](../components/section-studio-editor.tsx#L2442) `SectionStudioEditorInner → button.onClick · xử lý thuộc tính JSX () → setShowInsertPrayerModal`
- [2450:30](../components/section-studio-editor.tsx#L2450) `SectionStudioEditorInner → button.onClick · xử lý thuộc tính JSX () → setShowInsertSongModal`
- [2464:28](../components/section-studio-editor.tsx#L2464) `SectionStudioEditorInner → PrayerLibraryModal.onClose · xử lý thuộc tính JSX () → setShowInsertPrayerModal`
- [2475:28](../components/section-studio-editor.tsx#L2475) `SectionStudioEditorInner → SongLibraryModal.onClose · xử lý thuộc tính JSX () → setShowInsertSongModal`
- [2495:29](../components/section-studio-editor.tsx#L2495) `SectionStudioEditorInner → SlideInspectorPanel.onToggleBgUploader · xử lý thuộc tính JSX () → setShowBgUploader`
- [2495:53](../components/section-studio-editor.tsx#L2495) `SectionStudioEditorInner → setShowBgUploader · cập nhật theo trạng thái trước (prev)`
- [2513:26](../components/section-studio-editor.tsx#L2513) `SectionStudioEditorInner → SlideInspectorPanel.onChangeSection · xử lý thuộc tính JSX (nextSection)`
- [2519:53](../components/section-studio-editor.tsx#L2519) `SectionStudioEditorInner → syncedSlides = map · biến đổi từng phần tử (s)`
- [2532:26](../components/section-studio-editor.tsx#L2532) `SectionStudioEditorInner → SlideInspectorPanel.onClearActiveBg · xử lý thuộc tính JSX ()`

## components/slide-manager.tsx

- [66:34](../components/slide-manager.tsx#L66) `SlideManager → filteredSlides = useMemo · tính giá trị ghi nhớ ()`
- [68:35](../components/slide-manager.tsx#L68) `SlideManager → matched = filter · lọc phần tử (slide)`
- [77:30](../components/slide-manager.tsx#L77) `SlideManager → sort · so sánh để sắp xếp (a, b)`
- [120:19](../components/slide-manager.tsx#L120) `submitRename → setSlides · cập nhật theo trạng thái trước (prev) → prev.map`
- [121:20](../components/slide-manager.tsx#L121) `submitRename → map · biến đổi từng phần tử (item)`
- [154:19](../components/slide-manager.tsx#L154) `handleDuplicate → setSlides · cập nhật theo trạng thái trước (prev)`
- [174:19](../components/slide-manager.tsx#L174) `confirmDelete → setSlides · cập nhật theo trạng thái trước (prev) → prev.filter`
- [174:41](../components/slide-manager.tsx#L174) `confirmDelete → filter · lọc phần tử (item)`
- [237:22](../components/slide-manager.tsx#L237) `SlideManager → button.onClick · xử lý thuộc tính JSX () → setNotice`
- [283:27](../components/slide-manager.tsx#L283) `SlideManager → input.onChange · xử lý thuộc tính JSX (event) → setQuery`
- [301:23](../components/slide-manager.tsx#L301) `SlideManager → map · biến đổi từng phần tử (tab)`
- [309:32](../components/slide-manager.tsx#L309) `SlideManager → button.onClick · xử lý thuộc tính JSX () → setSortBy`
- [322:56](../components/slide-manager.tsx#L322) `SlideManager → map · biến đổi từng phần tử (ratio)`
- [326:30](../components/slide-manager.tsx#L326) `SlideManager → button.onClick · xử lý thuộc tính JSX () → setRatioFilter`
- [361:35](../components/slide-manager.tsx#L361) `SlideManager → map · biến đổi từng phần tử (slide)`
- [401:37](../components/slide-manager.tsx#L401) `SlideManager → form.onSubmit · xử lý thuộc tính JSX (event)`
- [413:40](../components/slide-manager.tsx#L413) `SlideManager → input.onFocus · xử lý thuộc tính JSX (event) → event.currentTarget.select`
- [414:41](../components/slide-manager.tsx#L414) `SlideManager → input.onChange · xử lý thuộc tính JSX (event)`
- [418:42](../components/slide-manager.tsx#L418) `SlideManager → input.onKeyDown · xử lý thuộc tính JSX (event)`
- [460:38](../components/slide-manager.tsx#L460) `SlideManager → button.onClick · xử lý thuộc tính JSX () → startRename`
- [497:36](../components/slide-manager.tsx#L497) `SlideManager → button.onClick · xử lý thuộc tính JSX ()`
- [511:36](../components/slide-manager.tsx#L511) `SlideManager → button.onClick · xử lý thuộc tính JSX ()`
- [538:20](../components/slide-manager.tsx#L538) `SlideManager → div.onClick · xử lý thuộc tính JSX (event)`
- [559:26](../components/slide-manager.tsx#L559) `SlideManager → button.onClick · xử lý thuộc tính JSX ()`
- [586:28](../components/slide-manager.tsx#L586) `SlideManager → button.onClick · xử lý thuộc tính JSX ()`
- [597:28](../components/slide-manager.tsx#L597) `SlideManager → button.onClick · xử lý thuộc tính JSX ()`

## components/song-form.tsx

- [67:30](../components/song-form.tsx#L67) `suggestPartLabel → filter · lọc phần tử (part)`
- [88:38](../components/song-form.tsx#L88) `SongForm → [title, setTitle] = useState · khởi tạo trạng thái ()`
- [89:40](../components/song-form.tsx#L89) `SongForm → [author, setAuthor] = useState · khởi tạo trạng thái ()`
- [90:38](../components/song-form.tsx#L90) `SongForm → [notes, setNotes] = useState · khởi tạo trạng thái ()`
- [91:71](../components/song-form.tsx#L91) `SongForm → [existingPdfUrl, setExistingPdfUrl] = useState · khởi tạo trạng thái ()`
- [96:44](../components/song-form.tsx#L96) `SongForm → [isPublic, setIsPublic] = useState · khởi tạo trạng thái ()`
- [97:58](../components/song-form.tsx#L97) `SongForm → [categories, setCategories] = useState · khởi tạo trạng thái ()`
- [100:50](../components/song-form.tsx#L100) `SongForm → [topics, setTopics] = useState · khởi tạo trạng thái ()`
- [102:50](../components/song-form.tsx#L102) `SongForm → [parts, setParts] = useState · khởi tạo trạng thái ()`
- [104:31](../components/song-form.tsx#L104) `SongForm → map · biến đổi từng phần tử (part)`
- [105:27](../components/song-form.tsx#L105) `SongForm → map · biến đổi từng phần tử (part)`
- [107:73](../components/song-form.tsx#L107) `SongForm → [rightPanelTab, setRightPanelTab] = useState · khởi tạo trạng thái ()`
- [117:5](../components/song-form.tsx#L117) `SongForm → localPdfPreviewUrl = useMemo · tính giá trị ghi nhớ ()`
- [121:13](../components/song-form.tsx#L121) `SongForm → useEffect · đồng bộ với bên ngoài ()`
- [122:12](../components/song-form.tsx#L122) `SongForm → hàm trả về (thường để dọn hiệu ứng React) ()`
- [136:13](../components/song-form.tsx#L136) `SongForm → useEffect · đồng bộ với bên ngoài ()`
- [142:12](../components/song-form.tsx#L142) `SongForm → hàm trả về (thường để dọn hiệu ứng React) () → window.removeEventListener`
- [146:5](../components/song-form.tsx#L146) `SongForm → previewParts = useMemo · tính giá trị ghi nhớ () → parts .map((part) => { const cleanLyrics = normalizeSongLyrics(part.lyrics); return { ...part, displayLabel: p`
- [148:14](../components/song-form.tsx#L148) `SongForm → map · biến đổi từng phần tử (part)`
- [157:17](../components/song-form.tsx#L157) `SongForm → filter · lọc phần tử (part)`
- [162:5](../components/song-form.tsx#L162) `SongForm → totalWordCount = useMemo · tính giá trị ghi nhớ () → previewParts.reduce`
- [162:31](../components/song-form.tsx#L162) `SongForm → reduce · tích lũy kết quả (sum, part)`
- [183:32](../components/song-form.tsx#L183) `clearFormFields → map · biến đổi từng phần tử (part)`
- [189:13](../components/song-form.tsx#L189) `SongForm → useEffect · đồng bộ với bên ngoài ()`
- [198:12](../components/song-form.tsx#L198) `SongForm → hàm trả về (thường để dọn hiệu ứng React) () → window.removeEventListener`
- [201:13](../components/song-form.tsx#L201) `SongForm → useEffect · đồng bộ với bên ngoài ()`
- [203:37](../components/song-form.tsx#L203) `SongForm → timer = setTimeout · thực hiện sau độ trễ () → setFeedback`
- [204:12](../components/song-form.tsx#L204) `SongForm → hàm trả về (thường để dọn hiệu ứng React) () → window.clearTimeout`
- [209:12](../components/song-form.tsx#L209) `toggleSelection → setter · callback (current)`
- [209:67](../components/song-form.tsx#L209) `toggleSelection → filter · lọc phần tử (item)`
- [214:14](../components/song-form.tsx#L214) `addPart → setParts · cập nhật theo trạng thái trước (current)`
- [219:15](../components/song-form.tsx#L219) `updatePart → setErrors · cập nhật theo trạng thái trước (current)`
- [220:14](../components/song-form.tsx#L220) `updatePart → setParts · cập nhật theo trạng thái trước (current) → current.map`
- [220:39](../components/song-form.tsx#L220) `updatePart → map · biến đổi từng phần tử (part)`
- [236:14](../components/song-form.tsx#L236) `removePart → setParts · cập nhật theo trạng thái trước (current) → current.filter`
- [236:42](../components/song-form.tsx#L236) `removePart → filter · lọc phần tử (part)`
- [279:12](../components/song-form.tsx#L279) `handleSave → map · biến đổi từng phần tử (part)`
- [284:15](../components/song-form.tsx#L284) `handleSave → nonEmptyParts = filter · lọc phần tử (part)`
- [304:21](../components/song-form.tsx#L304) `handleSave → startTransition · callback ()`
- [321:60](../components/song-form.tsx#L321) `handleSave → catch · xử lý lỗi ()`
- [380:42](../components/song-form.tsx#L380) `handleSave → map · biến đổi từng phần tử (p)`
- [397:18](../components/song-form.tsx#L397) `handleSave → catch · xử lý lỗi ()`
- [542:29](../components/song-form.tsx#L542) `SongForm → input.onChange · xử lý thuộc tính JSX (event)`
- [544:31](../components/song-form.tsx#L544) `SongForm → setErrors · cập nhật theo trạng thái trước (current)`
- [559:29](../components/song-form.tsx#L559) `SongForm → input.onChange · xử lý thuộc tính JSX (event)`
- [573:29](../components/song-form.tsx#L573) `SongForm → input.onChange · xử lý thuộc tính JSX (event)`
- [592:30](../components/song-form.tsx#L592) `SongForm → button.onClick · xử lý thuộc tính JSX ()`
- [621:30](../components/song-form.tsx#L621) `SongForm → button.onClick · xử lý thuộc tính JSX ()`
- [658:27](../components/song-form.tsx#L658) `SongForm → SongPdfUploader.onChange · xử lý thuộc tính JSX (nextFile)`
- [665:41](../components/song-form.tsx#L665) `SongForm → SongPdfUploader.onToggleRemoveExisting · xử lý thuộc tính JSX (remove)`
- [682:27](../components/song-form.tsx#L682) `SongForm → ChipGroup.onToggle · xử lý thuộc tính JSX (value) → toggleSelection`
- [689:27](../components/song-form.tsx#L689) `SongForm → ChipGroup.onToggle · xử lý thuộc tính JSX (value) → toggleSelection`
- [714:26](../components/song-form.tsx#L714) `SongForm → map · biến đổi từng phần tử (part)`
- [725:51](../components/song-form.tsx#L725) `SongForm → map · biến đổi từng phần tử (option)`
- [733:38](../components/song-form.tsx#L733) `SongForm → button.onClick · xử lý thuộc tính JSX () → changePartKind`
- [756:32](../components/song-form.tsx#L756) `SongForm → button.onClick · xử lý thuộc tính JSX () → removePart`
- [770:33](../components/song-form.tsx#L770) `SongForm → input.onChange · xử lý thuộc tính JSX (event) → updatePart`
- [781:31](../components/song-form.tsx#L781) `SongForm → textarea.onChange · xử lý thuộc tính JSX (event) → updatePart`
- [796:43](../components/song-form.tsx#L796) `SongForm → map · biến đổi từng phần tử (option)`
- [800:28](../components/song-form.tsx#L800) `SongForm → button.onClick · xử lý thuộc tính JSX () → addPart`
- [838:30](../components/song-form.tsx#L838) `SongForm → button.onClick · xử lý thuộc tính JSX () → setRightPanelTab`
- [851:30](../components/song-form.tsx#L851) `SongForm → button.onClick · xử lý thuộc tính JSX () → setRightPanelTab`
- [914:32](../components/song-form.tsx#L914) `SongForm → button.onClick · xử lý thuộc tính JSX () → setIsPdfExpanded`
- [974:39](../components/song-form.tsx#L974) `SongForm → map · biến đổi từng phần tử (cat)`
- [982:35](../components/song-form.tsx#L982) `SongForm → map · biến đổi từng phần tử (topic)`
- [1023:41](../components/song-form.tsx#L1023) `SongForm → map · biến đổi từng phần tử (part)`
- [1091:20](../components/song-form.tsx#L1091) `SongForm → div.onClick · xử lý thuộc tính JSX () → setIsPdfExpanded`
- [1095:22](../components/song-form.tsx#L1095) `SongForm → div.onClick · xử lý thuộc tính JSX (event) → event.stopPropagation`
- [1122:28](../components/song-form.tsx#L1122) `SongForm → button.onClick · xử lý thuộc tính JSX () → setIsPdfExpanded`
- [1164:22](../components/song-form.tsx#L1164) `ChipGroup → map · biến đổi từng phần tử (option)`
- [1170:24](../components/song-form.tsx#L1170) `ChipGroup → button.onClick · xử lý thuộc tính JSX () → onToggle`

## components/song-library.tsx

- [58:71](../components/song-library.tsx#L58) `SongLibrary → [selectedSongId, setSelectedSongId] = useState · khởi tạo trạng thái ()`
- [59:45](../components/song-library.tsx#L59) `SongLibrary → some · kiểm tra có phần tử thỏa mãn (item)`
- [66:13](../components/song-library.tsx#L66) `SongLibrary → useEffect · đồng bộ với bên ngoài ()`
- [82:5](../components/song-library.tsx#L82) `SongLibrary → accessibleSongs = useMemo · tính giá trị ghi nhớ () → songList.filter`
- [83:23](../components/song-library.tsx#L83) `SongLibrary → filter · lọc phần tử (song)`
- [91:26](../components/song-library.tsx#L91) `SongLibrary → counts = useMemo · tính giá trị ghi nhớ ()`
- [105:33](../components/song-library.tsx#L105) `SongLibrary → filteredSongs = useMemo · tính giá trị ghi nhớ ()`
- [108:35](../components/song-library.tsx#L108) `SongLibrary → filter · lọc phần tử (song)`
- [129:27](../components/song-library.tsx#L129) `SongLibrary → map · biến đổi từng phần tử (part)`
- [139:5](../components/song-library.tsx#L139) `SongLibrary → selectedSong = useMemo · tính giá trị ghi nhớ ()`
- [139:30](../components/song-library.tsx#L139) `SongLibrary → find · tìm phần tử (song)`
- [158:56](../components/song-library.tsx#L158) `executeDelete → catch · xử lý lỗi ()`
- [181:23](../components/song-library.tsx#L181) `executeDelete → setSongList · cập nhật theo trạng thái trước (prev) → prev.filter`
- [181:45](../components/song-library.tsx#L181) `executeDelete → filter · lọc phần tử (item)`
- [203:23](../components/song-library.tsx#L203) `executeDelete → setSongList · cập nhật theo trạng thái trước (prev) → prev.filter`
- [203:45](../components/song-library.tsx#L203) `executeDelete → filter · lọc phần tử (item)`
- [250:42](../components/song-library.tsx#L250) `SongLibrary → button.onClick · xử lý thuộc tính JSX () → setNotice`
- [285:19](../components/song-library.tsx#L285) `SongLibrary → map · biến đổi từng phần tử (tab)`
- [293:28](../components/song-library.tsx#L293) `SongLibrary → button.onClick · xử lý thuộc tính JSX () → setScope`
- [309:25](../components/song-library.tsx#L309) `SongLibrary → input.onChange · xử lý thuộc tính JSX (event) → setQuery`
- [317:38](../components/song-library.tsx#L317) `SongLibrary → map · biến đổi từng phần tử (category)`
- [323:26](../components/song-library.tsx#L323) `SongLibrary → button.onClick · xử lý thuộc tính JSX () → setCategoryFilter`
- [359:32](../components/song-library.tsx#L359) `SongLibrary → map · biến đổi từng phần tử (song)`
- [369:24](../components/song-library.tsx#L369) `SongLibrary → button.ref · xử lý thuộc tính JSX (node)`
- [374:28](../components/song-library.tsx#L374) `SongLibrary → button.onClick · xử lý thuộc tính JSX () → setSelectedSongId`
- [415:39](../components/song-library.tsx#L415) `SongLibrary → map · biến đổi từng phần tử (cat)`
- [420:35](../components/song-library.tsx#L420) `SongLibrary → map · biến đổi từng phần tử (top)`
- [470:36](../components/song-library.tsx#L470) `SongLibrary → button.onClick · xử lý thuộc tính JSX ()`
- [483:34](../components/song-library.tsx#L483) `SongLibrary → button.onClick · xử lý thuộc tính JSX ()`
- [546:39](../components/song-library.tsx#L546) `SongLibrary → map · biến đổi từng phần tử (part)`
- [576:20](../components/song-library.tsx#L576) `SongLibrary → div.onClick · xử lý thuộc tính JSX (event)`
- [597:26](../components/song-library.tsx#L597) `SongLibrary → button.onClick · xử lý thuộc tính JSX ()`
- [619:32](../components/song-library.tsx#L619) `SongLibrary → button.onClick · xử lý thuộc tính JSX ()`
- [642:32](../components/song-library.tsx#L642) `SongLibrary → button.onClick · xử lý thuộc tính JSX ()`
- [681:26](../components/song-library.tsx#L681) `SongLibrary → button.onClick · xử lý thuộc tính JSX ()`
- [693:28](../components/song-library.tsx#L693) `SongLibrary → button.onClick · xử lý thuộc tính JSX ()`

## components/song-pdf-uploader.tsx

- [44:35](../components/song-pdf-uploader.tsx#L44) `SongPdfUploader → localPreviewUrl = useMemo · tính giá trị ghi nhớ ()`
- [46:13](../components/song-pdf-uploader.tsx#L46) `SongPdfUploader → useEffect · đồng bộ với bên ngoài ()`
- [47:12](../components/song-pdf-uploader.tsx#L47) `SongPdfUploader → hàm trả về (thường để dọn hiệu ứng React) ()`
- [102:19](../components/song-pdf-uploader.tsx#L102) `SongPdfUploader → input.onChange · xử lý thuộc tính JSX (event)`
- [146:26](../components/song-pdf-uploader.tsx#L146) `SongPdfUploader → button.onClick · xử lý thuộc tính JSX () → inputRef.current?.click`
- [154:26](../components/song-pdf-uploader.tsx#L154) `SongPdfUploader → button.onClick · xử lý thuộc tính JSX ()`
- [196:26](../components/song-pdf-uploader.tsx#L196) `SongPdfUploader → button.onClick · xử lý thuộc tính JSX () → inputRef.current?.click`
- [204:26](../components/song-pdf-uploader.tsx#L204) `SongPdfUploader → button.onClick · xử lý thuộc tính JSX ()`
- [227:26](../components/song-pdf-uploader.tsx#L227) `SongPdfUploader → button.onClick · xử lý thuộc tính JSX () → onToggleRemoveExisting`
- [236:25](../components/song-pdf-uploader.tsx#L236) `SongPdfUploader → div.onDragOver · xử lý thuộc tính JSX (event)`
- [240:26](../components/song-pdf-uploader.tsx#L240) `SongPdfUploader → div.onDragLeave · xử lý thuộc tính JSX () → setIsDragging`
- [242:22](../components/song-pdf-uploader.tsx#L242) `SongPdfUploader → div.onClick · xử lý thuộc tính JSX ()`

## components/user-theme-client-sync.tsx

- [22:13](../components/user-theme-client-sync.tsx#L22) `UserThemeClientSync → useEffect · đồng bộ với bên ngoài ()`

## lib/account.ts

- [225:5](../lib/account.ts#L225) `getAccountOverview → userAvatarFiles = filter · lọc phần tử (item)`
- [251:24](../lib/account.ts#L251) `registerUsage → some · kiểm tra có phần tử thỏa mãn (item)`
- [338:14](../lib/account.ts#L338) `getAccountOverview → sort · so sánh để sắp xếp (a, b) → b.lastChanged.localeCompare`

## lib/admin.ts

- [180:63](../lib/admin.ts#L180) `getAdminOverview → prayers = map · biến đổi từng phần tử (prayer)`
- [197:43](../lib/admin.ts#L197) `getAdminOverview → map · biến đổi từng phần tử (s)`
- [201:64](../lib/admin.ts#L201) `getAdminOverview → publicSongs = map · biến đổi từng phần tử (row)`
- [232:41](../lib/admin.ts#L232) `getAdminOverview → filter · lọc phần tử (s)`
- [268:61](../lib/admin.ts#L268) `getAdminOverview → prayers = map · biến đổi từng phần tử (prayer)`
- [306:52](../lib/admin.ts#L306) `getAdminOverview → users = map · biến đổi từng phần tử (row)`
- [357:10](../lib/admin.ts#L357) `getAdminOverview → map · biến đổi từng phần tử (s)`
- [358:13](../lib/admin.ts#L358) `getAdminOverview → missingSongCreators = filter · lọc phần tử (id)`
- [366:62](../lib/admin.ts#L366) `getAdminOverview → publicSongs = map · biến đổi từng phần tử (row)`
- [391:59](../lib/admin.ts#L391) `getAdminOverview → auditLogs = map · biến đổi từng phần tử (row)`
- [443:39](../lib/admin.ts#L443) `getAdminOverview → filter · lọc phần tử (s)`

## lib/auth.ts

- [51:7](../lib/auth.ts#L51) `getCurrentUser → find · tìm phần tử (value)`
- [177:17](../lib/auth.ts#L177) `resolveProfileDisplayNames → filter · lọc phần tử (id) → isValidUuid`
- [178:14](../lib/auth.ts#L178) `resolveProfileDisplayNames → map · biến đổi từng phần tử (id) → id.trim`

## lib/bunny-storage.ts

- [78:10](../lib/bunny-storage.ts#L78) `sanitizeObjectPath → map · biến đổi từng phần tử (segment) → segment.trim`
- [79:13](../lib/bunny-storage.ts#L79) `sanitizeObjectPath → filter · lọc phần tử (segment)`
- [80:10](../lib/bunny-storage.ts#L80) `sanitizeObjectPath → map · biến đổi từng phần tử (segment) → encodeURIComponent`
- [120:49](../lib/bunny-storage.ts#L120) `uploadToBunnyStorage → catch · xử lý lỗi ()`
- [126:10](../lib/bunny-storage.ts#L126) `uploadToBunnyStorage → map · biến đổi từng phần tử (s) → s.trim`
- [216:10](../lib/bunny-storage.ts#L216) `listBunnyFilesRecursive → map · biến đổi từng phần tử (s) → s.trim`
- [217:13](../lib/bunny-storage.ts#L217) `listBunnyFilesRecursive → filter · lọc phần tử (s)`
- [240:50](../lib/bunny-storage.ts#L240) `walk → catch · xử lý lỗi ()`
- [266:37](../lib/bunny-storage.ts#L266) `walk → map · biến đổi từng phần tử (sub) → walk`
- [286:10](../lib/bunny-storage.ts#L286) `extractBunnyObjectPathFromUrl → map · biến đổi từng phần tử (segment)`
- [293:13](../lib/bunny-storage.ts#L293) `extractBunnyObjectPathFromUrl → segments = filter · lọc phần tử (segment)`
- [314:25](../lib/bunny-storage.ts#L314) `buildDatedImageFileName → find · tìm phần tử (p)`
- [315:25](../lib/bunny-storage.ts#L315) `buildDatedImageFileName → find · tìm phần tử (p)`
- [316:27](../lib/bunny-storage.ts#L316) `buildDatedImageFileName → find · tìm phần tử (p)`
- [348:12](../lib/bunny-storage.ts#L348) `bunnyFileExists → catch · xử lý lỗi ()`

## lib/export-pptx.ts

- [63:13](../lib/export-pptx.ts#L63) `resolvePptxTheme → hàm trả về (thường để dọn hiệu ứng React) (w, h)`
- [275:52](../lib/export-pptx.ts#L275) `sanitizePptxDuplicateParagraphProps → slidePaths = filter · lọc phần tử (name) → /^ppt\/slides\/slide\d+\.xml$/.test`
- [304:54](../lib/export-pptx.ts#L304) `generateMassPptxBuffer → map · biến đổi từng phần tử (song)`
- [490:31](../lib/export-pptx.ts#L490) `generateMassPptxBuffer → map · biến đổi từng phần tử (para, pIdx)`

## lib/format.ts

- [24:44](../lib/format.ts#L24) `get → find · tìm phần tử (part)`
- [105:21](../lib/format.ts#L105) `triggerBlobDownload → setTimeout · thực hiện sau độ trễ () → URL.revokeObjectURL`

## lib/image-processor.ts

- [286:9](../lib/image-processor.ts#L286) `validateAndCompressImage → binarySearchMaxQuality · callback (q) → encodeWebp`
- [307:7](../lib/image-processor.ts#L307) `validateAndCompressImage → binarySearchMaxQuality · callback (q) → encodeMozJpeg`
- [319:9](../lib/image-processor.ts#L319) `validateAndCompressImage → binarySearchMaxQuality · callback (q) → encodeWebp`
- [345:38](../lib/image-processor.ts#L345) `validateAndCompressImage → binarySearchMaxQuality · callback (q) → encodeWebp`
- [346:38](../lib/image-processor.ts#L346) `validateAndCompressImage → binarySearchMaxQuality · callback (q) → encodeMozJpeg`

## lib/payload-normalizer.ts

- [35:69](../lib/payload-normalizer.ts#L35) `module → map · biến đổi từng phần tử (opt)`
- [68:10](../lib/payload-normalizer.ts#L68) `normalizeMultilineText → map · biến đổi từng phần tử (line) → line.replace`
- [288:28](../lib/payload-normalizer.ts#L288) `normalizeSectionForStorage → map · biến đổi từng phần tử (slide) → normalizeEditableSlide`
- [380:48](../lib/payload-normalizer.ts#L380) `buildExportPptxPayload → normalizedSections = map · biến đổi từng phần tử (section) → normalizeSectionForStorage`
- [398:31](../lib/payload-normalizer.ts#L398) `buildExportPptxPayload → map · biến đổi từng phần tử (part)`
- [466:41](../lib/payload-normalizer.ts#L466) `hydrateExportPptxPayload → map · biến đổi từng phần tử (section) → normalizeSectionForStorage`
- [493:10](../lib/payload-normalizer.ts#L493) `normalizeSongPayload → map · biến đổi từng phần tử (part, idx)`
- [499:13](../lib/payload-normalizer.ts#L499) `normalizeSongPayload → parts = filter · lọc phần tử (part)`

## lib/pdf-processor.ts

- [371:25](../lib/pdf-processor.ts#L371) `compressPdfForStorage → map · biến đổi từng phần tử (page)`

## lib/pending-images.ts

- [92:43](../lib/pending-images.ts#L92) `uploadPendingImagesForSections → pendingUrls = filter · lọc phần tử (url) → url.startsWith`
- [118:52](../lib/pending-images.ts#L118) `uploadPendingImagesForSections → catch · xử lý lỗi ()`
- [150:22](../lib/pending-images.ts#L150) `readFileAsDataUrl → Promise · thực thi tác vụ bất đồng bộ (resolve, reject)`
- [162:22](../lib/pending-images.ts#L162) `loadImageElement → Promise · thực thi tác vụ bất đồng bộ (resolve, reject)`
- [230:43](../lib/pending-images.ts#L230) `inlinePendingImagesForExport → pendingUrls = filter · lọc phần tử (url) → isPendingImageUrl`

## lib/prayers.ts

- [51:14](../lib/prayers.ts#L51) `listPrayers → map · biến đổi từng phần tử (row)`
- [56:23](../lib/prayers.ts#L56) `listPrayers → map · biến đổi từng phần tử (row) → mapPrayerRow`

## lib/presentation.ts

- [93:22](../lib/presentation.ts#L93) `buildPresentationDeck → forEach · xử lý từng phần tử (preview, slideIndexInSection)`
- [138:38](../lib/presentation.ts#L138) `findGlobalSlideIndex → summary = find · tìm phần tử (item)`

## lib/saved-sections.ts

- [65:14](../lib/saved-sections.ts#L65) `listSavedSections → map · biến đổi từng phần tử (row)`
- [70:24](../lib/saved-sections.ts#L70) `listSavedSections → map · biến đổi từng phần tử (row) → mapSavedSectionRow`

## lib/section-media.ts

- [35:23](../lib/section-media.ts#L35) `replaceImageUrlsInSections → map · biến đổi từng phần tử (section)`
- [43:43](../lib/section-media.ts#L43) `replaceImageUrlsInSections → nextSlides = map · biến đổi từng phần tử (slide)`

## lib/server-actions.ts

- [29:51](../lib/server-actions.ts#L29) `deleteSongPdfFromBunny → catch · xử lý lỗi ()`

## lib/slide-utils.ts

- [101:5](../lib/slide-utils.ts#L101) `findSlidePaddingPreset → find · tìm phần tử (preset)`
- [337:34](../lib/slide-utils.ts#L337) `getSlideFontOption → find · tìm phần tử (item)`
- [438:21](../lib/slide-utils.ts#L438) `cloneEditableSlides → map · biến đổi từng phần tử (slide, idx)`
- [473:45](../lib/slide-utils.ts#L473) `cloneSectionWithNewId → map · biến đổi từng phần tử (slide, idx)`
- [669:10](../lib/slide-utils.ts#L669) `splitTextIntoSlideChunks → map · biến đổi từng phần tử (block) → block .split(/\r?\n/) .map((line) => line.trim()) .filter`
- [672:14](../lib/slide-utils.ts#L672) `splitTextIntoSlideChunks → map · biến đổi từng phần tử (line) → line.trim`
- [675:13](../lib/slide-utils.ts#L675) `splitTextIntoSlideChunks → blocks = filter · lọc phần tử (lines)`
- [710:41](../lib/slide-utils.ts#L710) `formatSongPartPrefix → filter · lọc phần tử (item)`
- [719:40](../lib/slide-utils.ts#L719) `formatSongPartPrefix → filter · lọc phần tử (item)`
- [719:83](../lib/slide-utils.ts#L719) `formatSongPartPrefix → verseIndex = findIndex · tìm vị trí (item)`
- [736:36](../lib/slide-utils.ts#L736) `buildDefaultSongPartOrder → primaryChorus = find · tìm phần tử (part)`
- [743:36](../lib/slide-utils.ts#L743) `buildRepeatChorusOrder → primaryChorus = find · tìm phần tử (part)`
- [744:40](../lib/slide-utils.ts#L744) `buildRepeatChorusOrder → map · biến đổi từng phần tử (part)`
- [831:21](../lib/slide-utils.ts#L831) `createEditableSlidesFromSongPart → map · biến đổi từng phần tử (body, idx)`
- [852:43](../lib/slide-utils.ts#L852) `createEditableSlidesFromSongOrder → map · biến đổi từng phần tử (part)`
- [856:22](../lib/slide-utils.ts#L856) `createEditableSlidesFromSongOrder → forEach · xử lý từng phần tử (partId, orderIdx)`
- [882:10](../lib/slide-utils.ts#L882) `createEditableSlidesFromPrayer → map · biến đổi từng phần tử (block) → block.trim`
- [898:21](../lib/slide-utils.ts#L898) `createEditableSlidesFromPrayer → forEach · xử lý từng phần tử (block, blockIdx)`
- [913:20](../lib/slide-utils.ts#L913) `createEditableSlidesFromPrayer → forEach · xử lý từng phần tử (body, chunkIdx)`
- [956:42](../lib/slide-utils.ts#L956) `getEffectiveEditableSlides → map · biến đổi từng phần tử (extra, idx)`
- [1271:41](../lib/slide-utils.ts#L1271) `reflowEditableSlides → workingSlides = map · biến đổi từng phần tử (s)`
- [1351:53](../lib/slide-utils.ts#L1351) `reflowEditableSlides → map · biến đổi từng phần tử (s)`
- [1535:28](../lib/slide-utils.ts#L1535) `reflowEditableSlides → forEach · xử lý từng phần tử (chunk, chunkIdx)`
- [1592:20](../lib/slide-utils.ts#L1592) `resetFlowBoundariesAfterReorder → forEach · xử lý từng phần tử (item, idx)`
- [1596:20](../lib/slide-utils.ts#L1596) `resetFlowBoundariesAfterReorder → map · biến đổi từng phần tử (slide, idx)`
- [1643:40](../lib/slide-utils.ts#L1643) `reorderEditableSlideCluster → activeIndex = findIndex · tìm vị trí (item)`
- [1644:38](../lib/slide-utils.ts#L1644) `reorderEditableSlideCluster → overIndex = findIndex · tìm vị trí (item)`
- [1667:50](../lib/slide-utils.ts#L1667) `reorderEditableSlideCluster → overRemainingIndex = findIndex · tìm vị trí (item)`
- [1734:29](../lib/slide-utils.ts#L1734) `buildSectionSlides → map · biến đổi từng phần tử (slideItem, idx)`

## lib/slides.ts

- [105:100](../lib/slides.ts#L105) `extractOwnedBunnyPathsFromSections → prefixList = map · biến đổi từng phần tử (prefix)`
- [111:39](../lib/slides.ts#L111) `extractOwnedBunnyPathsFromSections → some · kiểm tra có phần tử thỏa mãn (prefix) → objectPath.startsWith`
- [157:14](../lib/slides.ts#L157) `listMySlides → map · biến đổi từng phần tử (row)`
- [162:22](../lib/slides.ts#L162) `listMySlides → map · biến đổi từng phần tử (row) → mapSlideRowToSummary`

## lib/song-constants.ts

- [66:30](../lib/song-constants.ts#L66) `module → map · biến đổi từng phần tử (item)`

## lib/songs.ts

- [83:18](../lib/songs.ts#L83) `listSongs → flatMap · biến đổi rồi gộp kết quả (row)`
- [88:21](../lib/songs.ts#L88) `listSongs → map · biến đổi từng phần tử (row) → mapSongRow`

## lib/supabase/proxy.ts

- [17:30](../lib/supabase/proxy.ts#L17) `setAll → forEach · xử lý từng phần tử ({ name, value }) → request.cookies.set`
- [19:30](../lib/supabase/proxy.ts#L19) `setAll → forEach · xử lý từng phần tử ({ name, value, options }) → response.cookies.set`
- [20:47](../lib/supabase/proxy.ts#L20) `setAll → forEach · xử lý từng phần tử ([key, value]) → response.headers.set`
- [32:56](../lib/supabase/proxy.ts#L32) `updateSession → some · kiểm tra có phần tử thỏa mãn (prefix) → pathname.startsWith`
- [61:35](../lib/supabase/proxy.ts#L61) `redirectKeepingCookies → forEach · xử lý từng phần tử (cookie) → redirect.cookies.set`

## lib/supabase/server.ts

- [15:32](../lib/supabase/server.ts#L15) `setAll → forEach · xử lý từng phần tử ({ name, value, options }) → cookieStore.set`

## lib/theme-colors.ts

- [218:30](../lib/theme-colors.ts#L218) `module → map · biến đổi từng phần tử (preset)`
- [337:54](../lib/theme-colors.ts#L337) `resolveAccentPalette → matchedByHex = find · tìm phần tử (item)`
- [411:10](../lib/theme-colors.ts#L411) `buildAccentStyleText → map · biến đổi từng phần tử ([name, value])`
- [441:54](../lib/theme-colors.ts#L441) `applyFavoriteColorToDocument → map · biến đổi từng phần tử ([name, value])`

## lib/utils.ts

- [26:33](../lib/utils.ts#L26) `generateUuid → from · chuyển đổi phần tử (b) → b.toString(16).padStart`
- [35:26](../lib/utils.ts#L35) `toTitleCaseVi → replace · tính chuỗi thay thế (word)`
