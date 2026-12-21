import Link from "next/link";

import { PptmassLogo } from "@/components/navigation/pptmass-logo";

/** Logo thương hiệu dùng chung cho navbar Dashboard và Editor (tự động đổi theo màu chủ đạo). */
export function NavbarBrand() {
  return (
    <Link
      href="/"
      title="Về trang tổng quan"
      aria-label="PPTMass - Về trang tổng quan"
      className="flex shrink-0 items-center gap-2.5"
    >
      <PptmassLogo className="size-8 rounded-lg shadow-sm shadow-violet-200/80" />
      <span className="inline-flex items-baseline text-lg font-extrabold tracking-[-0.045em] text-slate-900">
        <span className="text-violet-700">PPTMass</span>
        <span className="ml-1 text-[7px] font-normal tracking-normal text-slate-400">by Modern</span>
      </span>
    </Link>
  );
}
