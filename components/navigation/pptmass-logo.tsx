import { PPTMASS_LOGO_PATHS, PPTMASS_LOGO_VIEWBOX } from "@/lib/brand-logo-svg";
import { cn } from "@/lib/utils";

type PptmassLogoProps = {
  className?: string;
  /**
   * Khi `true` (mặc định), màu nền và vệt sáng của logo tự động đổi theo màu chủ đạo (`--accent-700` / `--accent-300`).
   * Khi `false`, giữ màu xanh thương hiệu gốc từ `app/icon.svg`.
   */
  adaptiveColor?: boolean;
};

/**
 * Logo vector PPTMass được trích từ 4 hình khối chính của `app/icon.svg` (chữ P + nút Play + 2 vệt điểm nhấn).
 * Tự động thích ứng theo màu chủ đạo tài khoản mà vẫn sắc nét ở mọi kích thước.
 */
export function PptmassLogo({ className, adaptiveColor = true }: PptmassLogoProps) {
  return (
    <svg
      viewBox={PPTMASS_LOGO_VIEWBOX}
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={cn("size-8 shrink-0 overflow-hidden rounded-lg", className)}
    >
      <rect
        x="80"
        y="80"
        width="1094"
        height="1094"
        rx="240"
        fill={adaptiveColor ? "var(--accent-700, #01407D)" : "#01407D"}
      />
      <path d={PPTMASS_LOGO_PATHS.letterP} fill="#FFFFFF" />
      <path
        d={PPTMASS_LOGO_PATHS.accentRibbon}
        fill={adaptiveColor ? "var(--accent-300, #08AFFD)" : "#08AFFD"}
      />
      <path d={PPTMASS_LOGO_PATHS.goldRibbon} fill="#FDA501" />
      <path d={PPTMASS_LOGO_PATHS.playTriangle} fill="#FFFFFF" />
    </svg>
  );
}
