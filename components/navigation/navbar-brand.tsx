import { Presentation } from "lucide-react";
import Link from "next/link";

/** Logo thương hiệu dùng chung cho navbar Dashboard và Editor. */
export function NavbarBrand() {
  return (
    <Link
      href="/"
      title="Về trang tổng quan"
      aria-label="PPTMass - Về trang tổng quan"
      className="flex shrink-0 items-center gap-2.5"
    >
      <span className="grid size-8 place-items-center rounded-lg bg-violet-700 text-white shadow-sm shadow-violet-200/80">
        <Presentation className="size-4" />
      </span>
      <span className="text-lg font-extrabold tracking-[-0.045em] text-slate-900">pptmass</span>
    </Link>
  );
}
