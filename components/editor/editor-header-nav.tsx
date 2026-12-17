import { AppHeaderNav } from "@/components/app-header-nav";

/**
 * Thanh điều hướng của không gian soạn bài: dùng chung design tokens và thành phần
 * với navbar Dashboard, nhưng giữ mục "Soạn bài" đang active trong ngữ cảnh editor.
 */
export function EditorHeaderNav({ className }: { className?: string }) {
  return <AppHeaderNav className={className} />;
}
