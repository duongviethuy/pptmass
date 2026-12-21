/**
 * Điểm xuất hợp nhất (barrel facade) cho các tiện ích xử lý slide:
 * - Bố cục, vùng đệm, giao diện & phông chữ (`@/lib/slides/layout-and-theme`)
 * - Động cơ đo chữ & chảy chữ 2 chiều (`@/lib/slides/text-reflow`)
 * - Dựng slide từ bài hát/bài kinh, nhân bản & chuẩn hóa section (`@/lib/slides/section-builders`)
 */
export * from "@/lib/slides/layout-and-theme";
export * from "@/lib/slides/text-reflow";
export * from "@/lib/slides/section-builders";
