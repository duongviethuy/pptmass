# Bản đồ phụ thuộc nội bộ
> Sinh bằng `node memory-bank/index.mjs`. Không sửa trực tiếp. Vị trí tính từ 1.

Các import/re-export tĩnh (kể cả type), tên export trực tiếp và dấu vân tay mã nguồn để phát hiện thay đổi ngay cả khi tên hàm giữ nguyên.

## [app/account/actions.ts](../app/account/actions.ts) · ef9e36367efa

- Import: @/lib/account, @/lib/bunny-storage, @/lib/format, @/lib/pptmass-types, @/lib/section-media, @/lib/slide-utils, @/lib/supabase/errors, @/lib/supabase/server, @/lib/theme-colors
- Export: updateAccountProfile, updateAccountPresentationSettings, updateAccountEmail, changeAccountPassword, signOutOtherDevices, signOutAllDevices, deleteUploadedFile, cleanupOrphanedFiles

## [app/account/page.tsx](../app/account/page.tsx) · d8332c1710f7

- Import: @/components/account-dashboard, @/components/app-header, @/lib/account
- Export: metadata, AccountPage

## [app/admin/actions.ts](../app/admin/actions.ts) · 335bc6de1f75

- Import: @/lib/bunny-storage, @/lib/format, @/lib/server-actions, @/lib/supabase/admin, @/lib/supabase/errors, @/lib/supabase/server
- Export: adminToggleUserActive, adminSendPasswordReset, adminSetUserPasswordDirect, adminDeleteUserAccount, adminUpdateUserNote, adminSetUserRole, adminModerateSong

## [app/admin/page.tsx](../app/admin/page.tsx) · f7947f232e93

- Import: @/components/admin-dashboard, @/components/app-header, @/lib/admin
- Export: metadata, AdminPage

## [app/api/account/download-file/route.ts](../app/api/account/download-file/route.ts) · 86f1b9669410

- Import: @/lib/account, @/lib/bunny-storage, @/lib/supabase/errors, @/lib/supabase/server
- Export: GET

## [app/api/account/images/route.ts](../app/api/account/images/route.ts) · 6dadadf8b03b

- Import: @/lib/bunny-storage, @/lib/format, @/lib/supabase/server
- Export: UserLibraryImageItem, GET

## [app/api/download-song-pdf/route.ts](../app/api/download-song-pdf/route.ts) · bfbdad57eb78

- Import: @/lib/auth, @/lib/bunny-storage, @/lib/format, @/lib/supabase/errors, @/lib/supabase/server
- Export: GET

## [app/api/export-pptx/route.ts](../app/api/export-pptx/route.ts) · 2419bb615943

- Import: @/lib/auth, @/lib/export-pptx, @/lib/payload-normalizer, @/lib/supabase/errors
- Export: POST

## [app/api/upload-image/route.ts](../app/api/upload-image/route.ts) · ccd9a51bc593

- Import: @/lib/account, @/lib/bunny-storage, @/lib/image-processor, @/lib/supabase/server
- Export: POST, DELETE

## [app/api/upload-song-pdf/route.ts](../app/api/upload-song-pdf/route.ts) · 5383a9601bfb

- Import: @/lib/account, @/lib/auth, @/lib/bunny-storage, @/lib/pdf-processor
- Export: POST, DELETE

## [app/auth/actions.ts](../app/auth/actions.ts) · b0133eef3a7e

- Import: @/lib/server-actions, @/lib/supabase/errors, @/lib/supabase/server
- Export: AuthFormState, login, signUp, signOut, updatePasswordAfterRecovery

## [app/auth/callback/route.ts](../app/auth/callback/route.ts) · 3ef334d8e01a

- Import: @/lib/supabase/server
- Export: GET

## [app/editor/actions.ts](../app/editor/actions.ts) · 52e1307f8237

- Import: @/lib/auth, @/lib/bunny-storage, @/lib/format, @/lib/payload-normalizer, @/lib/pptmass-types, @/lib/section-media, @/lib/slide-utils, @/lib/slides, @/lib/supabase/errors, @/lib/supabase/server
- Export: saveMassSlide, deleteMassSlide, renameMassSlide, duplicateMassSlide

## [app/editor/page.tsx](../app/editor/page.tsx) · 1fd4099986b1

- Import: @/components/mass-editor, @/components/user-menu, @/lib/auth, @/lib/prayers, @/lib/saved-sections, @/lib/slides, @/lib/songs
- Export: metadata, EditorPage

## [app/layout.tsx](../app/layout.tsx) · 2c2e294f216c

- Import: @/components/user-theme-client-sync, @/lib/auth, @/lib/theme-colors, ./globals.css
- Export: metadata, RootLayout

## [app/login/page.tsx](../app/login/page.tsx) · 83be41c1d409

- Import: @/components/auth-card
- Export: LoginPage

## [app/page.tsx](../app/page.tsx) · abf37c235996

- Import: @/components/user-menu, @/lib/auth, @/lib/format, @/lib/slides, @/lib/songs, @/lib/utils
- Export: Home

## [app/prayers/actions.ts](../app/prayers/actions.ts) · f10cc42d2655

- Import: @/lib/auth, @/lib/format, @/lib/payload-normalizer, @/lib/pptmass-types, @/lib/prayers, @/lib/server-actions, @/lib/supabase/errors, @/lib/supabase/server
- Export: createPrayer, updatePrayer, deletePrayer

## [app/prayers/page.tsx](../app/prayers/page.tsx) · f4a841a81e28

- Import: @/lib/auth
- Export: PrayersPage

## [app/present/page.tsx](../app/present/page.tsx) · c4c4256dd184

- Import: @/components/presentation/audience-window
- Export: metadata, PresentPage

## [app/reset-password/page.tsx](../app/reset-password/page.tsx) · 45f6a8d66487

- Import: @/components/reset-password-form
- Export: metadata, ResetPasswordPage

## [app/sections/actions.ts](../app/sections/actions.ts) · 44f3453f729d

- Import: @/lib/auth, @/lib/bunny-storage, @/lib/format, @/lib/payload-normalizer, @/lib/pptmass-types, @/lib/saved-sections, @/lib/slides, @/lib/supabase/errors, @/lib/supabase/server
- Export: saveNewSection, updateSavedSection, deleteSavedSection

## [app/sections/page.tsx](../app/sections/page.tsx) · 5b927b098ee4

- Import: @/components/app-header, @/components/saved-section-studio, @/lib/auth, @/lib/format, @/lib/prayers, @/lib/saved-sections, @/lib/songs
- Export: metadata, SectionsPage

## [app/sign-up/page.tsx](../app/sign-up/page.tsx) · 2471de072e59

- Import: @/components/auth-card
- Export: SignUpPage

## [app/slides/page.tsx](../app/slides/page.tsx) · 713a606c7a74

- Import: @/components/app-header, @/components/slide-manager, @/lib/auth, @/lib/format, @/lib/slides
- Export: metadata, SlidesPage

## [app/songs/[id]/edit/page.tsx](../app/songs/%5Bid%5D/edit/page.tsx) · bc68d3421c40

- Import: @/components/app-header, @/components/song-form, @/lib/auth, @/lib/songs
- Export: metadata, EditSongPage

## [app/songs/actions.ts](../app/songs/actions.ts) · 5bb161ffd27f

- Import: @/lib/auth, @/lib/format, @/lib/payload-normalizer, @/lib/pptmass-types, @/lib/server-actions, @/lib/songs, @/lib/supabase/errors, @/lib/supabase/server, @/lib/utils
- Export: createSong, updateSong, deleteSong

## [app/songs/new/page.tsx](../app/songs/new/page.tsx) · 9e42cfd2aaa4

- Import: @/components/app-header, @/components/song-form, @/lib/auth
- Export: metadata, NewSongPage

## [app/songs/page.tsx](../app/songs/page.tsx) · b70a645797a3

- Import: @/components/app-header, @/components/song-library, @/lib/auth, @/lib/format, @/lib/songs
- Export: metadata, SongsPage

## [components/account-dashboard.tsx](../components/account-dashboard.tsx) · ceb5502863f8

- Import: @/app/account/actions, @/components/account-file-manager, @/lib/account, @/lib/pending-images, @/lib/pptmass-types, @/lib/slide-utils, @/lib/theme-colors, @/lib/utils
- Export: AccountDashboard

## [components/account-file-manager.tsx](../components/account-file-manager.tsx) · ffb5489e85ab

- Import: @/app/account/actions, @/lib/account, @/lib/format, @/lib/utils
- Export: { formatFileSize }, AccountFileManager

## [components/admin-dashboard.tsx](../components/admin-dashboard.tsx) · 71ef18714185

- Import: @/app/admin/actions, @/app/prayers/actions, @/lib/admin, @/lib/format, @/lib/payload-normalizer, @/lib/utils
- Export: AdminDashboard

## [components/app-header-nav.tsx](../components/app-header-nav.tsx) · e3417e067eed

- Import: @/lib/utils
- Export: AppHeaderNav

## [components/app-header.tsx](../components/app-header.tsx) · 93bf7cbf8e54

- Import: @/components/app-header-nav, @/components/user-menu
- Export: AppHeader

## [components/auth-card.tsx](../components/auth-card.tsx) · 87981dd6b390

- Import: @/app/auth/actions, @/lib/utils
- Export: AuthCard

## [components/editor/editable-dom.ts](../components/editor/editable-dom.ts) · 426b83932cf0

- Import: —
- Export: readEditableBodyState, setEditableCaret, syncEditableBodyDom

## [components/editor/image-library-modal.tsx](../components/editor/image-library-modal.tsx) · 4862c5c7c5ff

- Import: @/app/api/account/images/route, @/lib/format, @/lib/utils
- Export: ImageLibraryModal

## [components/editor/image-section-uploader.tsx](../components/editor/image-section-uploader.tsx) · 30b0a76d5020

- Import: @/components/editor/image-library-modal, @/components/editor/section-meta, @/lib/pending-images, @/lib/pptmass-types, @/lib/utils
- Export: ImageSectionUploader

## [components/editor/prayer-library-modal.tsx](../components/editor/prayer-library-modal.tsx) · d96730a66e3c

- Import: @/lib/pptmass-types
- Export: PrayerLibraryModal

## [components/editor/save-section-modal.tsx](../components/editor/save-section-modal.tsx) · 4a4485d4b216

- Import: @/components/editor/section-meta, @/lib/pptmass-types, @/lib/utils
- Export: SaveSectionModal

## [components/editor/section-meta.ts](../components/editor/section-meta.ts) · 4fc49955d2c1

- Import: @/lib/pptmass-types, @/lib/song-constants
- Export: { SONG_CATEGORY_FILTERS }, SECTION_META, IMAGE_CATEGORY_OPTIONS, IMAGE_CATEGORY_LABELS, DEFAULT_IMAGE_TITLES, SongFilterScope

## [components/editor/slide-canvas.tsx](../components/editor/slide-canvas.tsx) · 15f8bddec1ef

- Import: @/lib/pptmass-types, @/lib/slide-utils, @/lib/utils
- Export: SlideScaledFrame, SortableSlideThumbnail

## [components/editor/slide-inspector-panel.tsx](../components/editor/slide-inspector-panel.tsx) · b4f5328ac8dc

- Import: @/components/editor/image-library-modal, @/components/editor/section-meta, @/lib/pptmass-types, @/lib/slide-utils, @/lib/utils
- Export: SlideInspectorPanel

## [components/editor/song-library-modal.tsx](../components/editor/song-library-modal.tsx) · 8d760344ad91

- Import: @/components/editor/section-meta, @/lib/pptmass-types, @/lib/utils
- Export: SongLibraryModal

## [components/editor/sortable-section-row.tsx](../components/editor/sortable-section-row.tsx) · 75df118d50c7

- Import: @/components/editor/section-meta, @/lib/pptmass-types, @/lib/utils
- Export: SortableSectionRow, SectionRowOverlay

## [components/mass-editor.tsx](../components/mass-editor.tsx) · 6d8fec824b39

- Import: @/app/editor/actions, @/app/sections/actions, @/components/editor/image-section-uploader, @/components/editor/save-section-modal, @/components/editor/section-meta, @/components/editor/song-library-modal, @/components/editor/sortable-section-row, @/components/presentation/fullscreen-player, @/components/presentation/presentation-launch-modal, @/components/presentation/presentation-utils, @/components/presentation/presenter-console, @/components/section-studio-editor, @/lib/auth, @/lib/demo-data, @/lib/format, @/lib/payload-normalizer, @/lib/pending-images, @/lib/presentation, @/lib/pptmass-types, @/lib/slide-utils, @/lib/utils
- Export: MassEditor

## [components/presentation/audience-window.tsx](../components/presentation/audience-window.tsx) · 111882439f91

- Import: @/components/presentation/presentation-slide-stage, @/components/presentation/presentation-utils, @/lib/presentation, @/lib/utils
- Export: AudienceWindow

## [components/presentation/fullscreen-player.tsx](../components/presentation/fullscreen-player.tsx) · 54e8367d5cdc

- Import: @/components/presentation/presentation-slide-stage, @/components/presentation/presentation-utils, @/lib/presentation, @/lib/utils
- Export: FullscreenPlayer

## [components/presentation/presentation-launch-modal.tsx](../components/presentation/presentation-launch-modal.tsx) · 1d34801b8527

- Import: @/lib/presentation, @/lib/utils
- Export: PresentationLaunchModal

## [components/presentation/presentation-slide-stage.tsx](../components/presentation/presentation-slide-stage.tsx) · d30df0e9f219

- Import: @/lib/presentation, @/lib/pptmass-types, @/lib/slide-utils, @/lib/utils
- Export: PresentationSlideStage

## [components/presentation/presentation-utils.ts](../components/presentation/presentation-utils.ts) · 703a9fd170c8

- Import: —
- Export: openAudienceWindow, useIdleAutoHide

## [components/presentation/presenter-console.tsx](../components/presentation/presenter-console.tsx) · f2bb61c49781

- Import: @/components/editor/section-meta, @/components/presentation/presentation-slide-stage, @/components/presentation/presentation-utils, @/lib/presentation, @/lib/utils
- Export: PresenterConsole

## [components/reset-password-form.tsx](../components/reset-password-form.tsx) · 5eafea9d9b3c

- Import: @/app/auth/actions
- Export: ResetPasswordForm

## [components/saved-section-studio.tsx](../components/saved-section-studio.tsx) · 49fb9ca1117c

- Import: @/app/sections/actions, @/components/editor/image-section-uploader, @/components/editor/save-section-modal, @/components/editor/section-meta, @/components/editor/song-library-modal, @/components/section-studio-editor, @/lib/demo-data, @/lib/payload-normalizer, @/lib/pending-images, @/lib/pptmass-types, @/lib/slide-utils, @/lib/utils
- Export: SavedSectionWithLabel, SavedSectionStudio

## [components/section-studio-editor.tsx](../components/section-studio-editor.tsx) · 5a72d3413424

- Import: @/components/editor/editable-dom, @/components/editor/prayer-library-modal, @/components/editor/section-meta, @/components/editor/slide-canvas, @/components/editor/slide-inspector-panel, @/components/editor/song-library-modal, @/lib/demo-data, @/lib/pending-images, @/lib/pptmass-types, @/lib/slide-utils, @/lib/utils
- Export: —

## [components/slide-manager.tsx](../components/slide-manager.tsx) · 776f90c431e8

- Import: @/app/editor/actions, @/lib/format, @/lib/pptmass-types, @/lib/utils
- Export: SavedSlideWithLabels, SlideManager

## [components/song-form.tsx](../components/song-form.tsx) · faf5b86b6ddb

- Import: @/app/songs/actions, @/components/song-pdf-uploader, @/lib/format, @/lib/payload-normalizer, @/lib/pptmass-types, @/lib/song-constants, @/lib/utils
- Export: SongForm

## [components/song-library.tsx](../components/song-library.tsx) · 2998f745c739

- Import: @/app/admin/actions, @/app/songs/actions, @/lib/format, @/lib/pptmass-types, @/lib/song-constants, @/lib/utils
- Export: SongWithLabels, SongLibrary

## [components/song-pdf-uploader.tsx](../components/song-pdf-uploader.tsx) · 86354f16a8db

- Import: @/lib/format, @/lib/utils
- Export: formatPdfBytes, SongPdfUploader

## [components/user-menu.tsx](../components/user-menu.tsx) · 439cc7237984

- Import: @/app/auth/actions, @/lib/auth
- Export: UserMenu, UserMenuSkeleton

## [components/user-theme-client-sync.tsx](../components/user-theme-client-sync.tsx) · 2c4a2725d71e

- Import: @/lib/theme-colors
- Export: UserThemeClientSync

## [eslint.config.mjs](../eslint.config.mjs) · 870f1adccecf

- Import: —
- Export: —

## [lib/account.ts](../lib/account.ts) · d4e4dcffefdf

- Import: @/lib/auth, @/lib/bunny-storage, @/lib/format, @/lib/pptmass-types, @/lib/section-media, @/lib/slide-utils, @/lib/supabase/errors, @/lib/supabase/server, @/lib/theme-colors
- Export: UploadedFileCategory, UploadedFileLink, ManagedUploadedFile, AccountProfileData, AccountStats, AccountOverviewResult, isObjectPathOwnedByUser, getAccountOverview

## [lib/admin.ts](../lib/admin.ts) · 8fd3148bac2e

- Import: @/lib/auth, @/lib/bunny-storage, @/lib/format, @/lib/pptmass-types, @/lib/prayers, @/lib/supabase/admin, @/lib/supabase/server, @/lib/theme-colors
- Export: AdminPrayerItem, AdminUserRecord, AdminPublicSongItem, AdminAuditLogItem, AdminSystemStats, AdminOverviewResult, getAdminOverview

## [lib/auth.ts](../lib/auth.ts) · de0f81840e1f

- Import: @/lib/format, @/lib/pptmass-types, @/lib/slide-utils, @/lib/supabase/errors, @/lib/supabase/server, @/lib/theme-colors
- Export: CurrentUser, getCurrentUser, UserRole, getUserRole, isAdminUser, isModeratorOrAdmin, resolveProfileDisplayNames

## [lib/bunny-storage.ts](../lib/bunny-storage.ts) · a942d472b8ee

- Import: @/lib/format
- Export: BunnyStorageConfig, BunnyUploadResult, BunnyStorageFileItem, getBunnyStorageConfig, isBunnyStorageConfigured, uploadToBunnyStorage, downloadFromBunnyStorage, deleteFromBunnyStorage, deleteDirectoryFromBunnyStorage, listBunnyFilesRecursive, extractBunnyObjectPathFromUrl, buildSafeStorageSlug, buildDatedImageFileName, sanitizePreservedPdfFileName, bunnyFileExists

## [lib/demo-data.ts](../lib/demo-data.ts) · eedf1ff48403

- Import: @/lib/pptmass-types
- Export: songLibrary, demoPrayers

## [lib/export-pptx.ts](../lib/export-pptx.ts) · e08922d15d0c

- Import: @/lib/format, @/lib/pptmass-types, @/lib/slide-utils
- Export: toPptxHex, generateMassPptxBuffer

## [lib/format.ts](../lib/format.ts) · 6f3c62dfe740

- Import: —
- Export: DATE_ISO_RE, isValidUuid, formatDateTimeVi, formatIsoDateVi, formatFileSize, getFileNameFromUrl, slugifyVi, extractFilenameFromDisposition, triggerBlobDownload

## [lib/image-processor.ts](../lib/image-processor.ts) · c0d7ef0702dc

- Import: —
- Export: IMAGE_ALLOWED_MIME_TYPES, IMAGE_MAX_INPUT_BYTES, IMAGE_DEFAULT_MAX_OUTPUT_BYTES, IMAGE_FULL_HD_MAX_WIDTH, IMAGE_FULL_HD_MAX_HEIGHT, ImageOutputFormat, CompressImageOptions, CompressedImageResult, ImageValidationError, validateAndCompressImage

## [lib/payload-normalizer.ts](../lib/payload-normalizer.ts) · 51ab1f09fb88

- Import: @/lib/pptmass-types, @/lib/slide-utils, @/lib/utils
- Export: NormalizedSongPayload, NormalizedPrayerPayload, ExportPptxRequestPayload, normalizeMultilineText, normalizeCustomTheme, normalizeSectionForStorage, buildExportPptxPayload, hydrateExportPptxPayload, normalizeSongLyrics, normalizeSongPayload, normalizePrayerPayload

## [lib/pdf-processor.ts](../lib/pdf-processor.ts) · 674b27771345

- Import: —
- Export: MAX_PDF_UPLOAD_BYTES, MAX_PDF_PAGES, PDF_TARGET_BYTES_PER_PAGE, PDF_TARGET_PPI, PDF_MAX_A4_WIDTH_PX, PDF_MAX_A4_HEIGHT_PX, PdfValidationFailureCode, PdfValidationResult, PdfCompressionResult, validatePdfBuffer, compressPdfForStorage

## [lib/pending-images.ts](../lib/pending-images.ts) · 35085ef38d43

- Import: @/lib/pptmass-types, @/lib/section-media
- Export: validateLocalImageFile, registerPendingImageFile, isPendingImageUrl, revokePendingImageUrl, countPendingImagesInSections, rollbackUploadedImages, uploadPendingImagesForSections, inlinePendingImagesForExport

## [lib/pptmass-types.ts](../lib/pptmass-types.ts) · 84a8017b846b

- Import: —
- Export: SectionKind, SongPartKind, SongPart, Song, Prayer, SlideTextAlign, SlideFontFamily, SlidePadding, TextStyle, TextCustomSlide, ImageFitMode, ImageCategory, SlideBackgroundImage, EditableSlideItem, ImageSection, TextSection, PrayerSection, SongSection, MassSection, SavedSection, SlideAspectRatio, MassThemeId, CustomSlideTheme, Mass, SavedSlideSummary

## [lib/prayers.ts](../lib/prayers.ts) · 4a1036eb350d

- Import: @/lib/auth, @/lib/pptmass-types, @/lib/supabase/errors, @/lib/supabase/server
- Export: PrayerRow, ListPrayersResult, mapPrayerRow, listPrayers

## [lib/presentation.ts](../lib/presentation.ts) · b6d1dc4df22b

- Import: @/lib/pptmass-types, @/lib/slide-utils
- Export: PresentationStartFrom, PresentationDisplayMode, PresentationSlide, PresentationSectionSummary, PresentationDeck, PresentationMessage, getPresentationChannelName, buildPresentationDeck, findGlobalSlideIndex

## [lib/saved-sections.ts](../lib/saved-sections.ts) · 9ca07778630b

- Import: @/lib/auth, @/lib/pptmass-types, @/lib/supabase/errors, @/lib/supabase/server
- Export: SavedSectionRow, ListSavedSectionsResult, mapSavedSectionRow, listSavedSections

## [lib/section-media.ts](../lib/section-media.ts) · 8386b5a33e7b

- Import: @/lib/pptmass-types
- Export: collectImageUrlsFromSections, replaceImageUrlsInSections, findCoverImageUrl

## [lib/server-actions.ts](../lib/server-actions.ts) · ba3ac349944e

- Import: @/lib/auth, @/lib/bunny-storage
- Export: getRequestOrigin, requireAuthorizedUser, deleteSongPdfFromBunny

## [lib/slide-utils.ts](../lib/slide-utils.ts) · 42ca622d5f51

- Import: @/lib/pptmass-types
- Export: PPTX_FONT_FACE, SLIDE_FONT_FAMILY, SLIDE_DPI, MIN_SLIDE_PADDING_PX, MAX_SLIDE_PADDING_X_PX, MAX_SLIDE_PADDING_Y_PX, DEFAULT_SLIDE_PADDING, SLIDE_PADDING_PRESETS, normalizeSlidePadding, isDefaultSlidePadding, normalizeAspectRatio, findSlidePaddingPreset, resolveEffectiveSectionTheme, resolveSectionSlidePadding, SlideBoxIn, getSlideDimensions, getSlideLayoutBoxes, PresetThemeId, MassThemeConfig, PRESET_THEMES, DEFAULT_CUSTOM_THEME, normalizeHexColor, getCustomThemeBackgroundStyle, resolveSlideTheme, SLIDE_FONT_OPTIONS, getSlideFontOption, MIN_SLIDE_FONT_PT, MAX_SLIDE_FONT_PT, MIN_TITLE_FONT_PT, MAX_TITLE_FONT_PT, clampSlideFontPt, clampTitleFontPt, clampLineSpacingPt, getSlideTypography, getTitleTypography, SlidePreviewItem, cloneSectionWithNewId, splitTextIntoSlideChunks, formatSongPartPrefix, buildDefaultSongPartOrder, buildRepeatChorusOrder, resolveSlideVisibility, createEditableSlidesFromSongPart, createEditableSlidesFromSongOrder, createEditableSlidesFromPrayer, getEffectiveEditableSlides, ReflowedChunk, reflowTextToChunks, mapGlobalCursorToChunk, SlideEditOperation, ReflowSlidesResult, reflowEditableSlides, reorderEditableSlideCluster, buildSectionSlides

## [lib/slides.ts](../lib/slides.ts) · 03e44baed844

- Import: @/lib/auth, @/lib/bunny-storage, @/lib/format, @/lib/pptmass-types, @/lib/section-media, @/lib/slide-utils, @/lib/supabase/errors, @/lib/supabase/server
- Export: { isValidUuid }, SlideSummaryRow, SlideFullRow, ListMySlidesResult, mapSlideRowToSummary, mapSlideRowToMass, extractOwnedBunnyPathsFromSections, listMySlides, getMySlideById

## [lib/song-constants.ts](../lib/song-constants.ts) · ee965dffdec7

- Import: @/lib/pptmass-types
- Export: SONG_CATEGORIES, SONG_CATEGORY_FILTERS, SONG_TOPIC_OPTIONS, SONG_PART_KIND_OPTIONS, SONG_PART_KIND_META

## [lib/songs.ts](../lib/songs.ts) · 63ce9f16103a

- Import: @/lib/auth, @/lib/pptmass-types, @/lib/supabase/errors, @/lib/supabase/server
- Export: SongRow, ListSongsResult, mapSongRow, listSongs, getSongByIdForEdit

## [lib/supabase/admin.ts](../lib/supabase/admin.ts) · 92504b400d91

- Import: —
- Export: createAdminClient, isSupabaseAdminKeyConfigured

## [lib/supabase/errors.ts](../lib/supabase/errors.ts) · 0e35bb391acb

- Import: —
- Export: isMissingTableError, isMissingColumnError, isSchemaMismatchError, isMissingRpcError, isForbiddenRlsError, extractZodFieldErrors, buildAttachmentHeaders

## [lib/supabase/proxy.ts](../lib/supabase/proxy.ts) · 466b1ba878b6

- Import: —
- Export: updateSession

## [lib/supabase/server.ts](../lib/supabase/server.ts) · acb77ae972e1

- Import: —
- Export: createClient

## [lib/theme-colors.ts](../lib/theme-colors.ts) · ac9893c51a90

- Import: —
- Export: AccentShadeKey, AccentPalette, FavoriteColorPreset, DEFAULT_FAVORITE_COLOR, FAVORITE_COLOR_COOKIE_NAME, FAVORITE_COLOR_PRESETS, isValidFavoriteColor, normalizeFavoriteColor, resolveAccentPalette, getFavoriteColorSwatchHex, getFavoriteColorLabel, parseFavoriteColorCookie, buildAccentStyleText, getActiveClientFavoriteColor, applyFavoriteColorToDocument

## [lib/utils.ts](../lib/utils.ts) · ad41576f2e0a

- Import: —
- Export: { cn }, generateUuid, toTitleCaseVi

## [next.config.ts](../next.config.ts) · 24beaf0209a4

- Import: —
- Export: —

## [proxy.ts](../proxy.ts) · 7cd4451ce44a

- Import: @/lib/supabase/proxy
- Export: proxy, config

## [supabase/schema.sql](../supabase/schema.sql) · b869eb8ddbfa

- table: public.songs
- function: public.handle_updated_at
- trigger: set_songs_updated_at
- table: public.profiles
- trigger: set_profiles_updated_at
- function: public.is_admin
- function: public.is_moderator_or_admin
- function: public.get_profile_display_names
- function: public.handle_new_user_profile
- trigger: on_auth_user_created_profile
- function: public.handle_auth_user_email_sync
- trigger: on_auth_user_email_updated
- table: public.prayers
- trigger: set_prayers_updated_at
- table: public.saved_sections
- trigger: set_saved_sections_updated_at
- table: public.slides
- trigger: set_slides_updated_at
- table: public.admin_audit_logs
- function: public.admin_list_users
- function: public.admin_set_user_active
- function: public.admin_update_user_note
- function: public.admin_set_user_role
- function: public.admin_delete_user
- function: public.admin_moderate_song
