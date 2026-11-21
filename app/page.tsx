import {
  ArrowRight,
  ArrowUpRight,
  BookHeart,
  CalendarDays,
  Church,
  Clock,
  FileText,
  FolderOpen,
  Globe,
  Layers,
  Library,
  Lock,
  Music2,
  Plus,
  Presentation,
  ShieldCheck,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";

import UserMenu, { UserMenuSkeleton } from "@/components/user-menu";
import { getCurrentUser, getUserRole } from "@/lib/auth";
import { listMySlides } from "@/lib/slides";
import { formatDateTimeVi, listSongs } from "@/lib/songs";
import { cn } from "@/lib/utils";

type BentoTile = {
  href: string;
  title: string;
  description: string;
  tag: string;
  icon: LucideIcon;
  iconTone: string;
  hoverBorder: string;
};

const bentoTiles: BentoTile[] = [
  {
    href: "/slides",
    title: "Slide của tôi",
    description: "Quản lý, tìm kiếm, mở lại chỉnh sửa hoặc xóa các bài Thánh lễ đã lưu.",
    tag: "Lưu theo tên Thánh lễ",
    icon: FolderOpen,
    iconTone: "bg-violet-600 text-white",
    hoverBorder: "hover:border-violet-400",
  },
  {
    href: "/sections",
    title: "Section đã lưu",
    description: "Thiết kế sẵn và lưu lại các phần slide cá nhân để tái sử dụng nhanh.",
    tag: "Mẫu dùng lại cá nhân",
    icon: Layers,
    iconTone: "bg-sky-600 text-white",
    hoverBorder: "hover:border-sky-400",
  },
  {
    href: "/songs",
    title: "Thư viện bài hát",
    description: "Tra cứu lời hát, sheet nhạc PDF và quản lý các bài hát của bạn.",
    tag: "Lời hát & sheet nhạc PDF",
    icon: Library,
    iconTone: "bg-amber-500 text-white",
    hoverBorder: "hover:border-amber-400",
  },
  {
    href: "/prayers",
    title: "Thư viện Kinh",
    description: "Các kinh phụng vụ thường lặp lại, sẵn sàng chèn vào bài trình chiếu.",
    tag: "Kinh phụng vụ chuẩn",
    icon: BookHeart,
    iconTone: "bg-teal-600 text-white",
    hoverBorder: "hover:border-teal-400",
  },
];

export default function Home() {
  return (
    <div className="min-h-screen bg-[#f4f5f8] text-slate-900">
      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        {/* Dải nhận diện tối giản phía trên lưới Bento (không có thanh navbar) */}
        <div className="mb-5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-xl bg-violet-600 text-white shadow-sm shadow-violet-300/60">
              <Church className="size-5" />
            </span>
            <div className="leading-tight">
              <p className="text-base font-extrabold tracking-tight text-slate-950">pptmass</p>
              <p className="text-xs font-medium text-slate-500">
                <Suspense fallback="Bình an của Chúa!">
                  <Greeting />
                </Suspense>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Suspense fallback={null}>
              <AdminHomeButton />
            </Suspense>
            <Suspense fallback={<UserMenuSkeleton variant="card" />}>
              <UserMenu variant="card" />
            </Suspense>
          </div>
        </div>

        {/* Khối Bento chính: 1 khối chữ nhật Hero lớn (6 cột × 2 hàng) + 4 ô vuông chức năng (2×2 = 6 cột) */}
        <section className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-12">
          {/* Ô chữ nhật chính: Hero + thao tác tạo nhanh */}
          <div className="relative flex flex-col justify-between overflow-hidden rounded-xl border border-slate-800 bg-[#131b2e] p-6 text-white shadow-lg shadow-slate-300/50 sm:col-span-2 sm:p-8 lg:col-span-6 lg:row-span-2">
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_90%_5%,rgba(251,191,36,0.22),transparent_42%),linear-gradient(135deg,#0f172a_0%,#1e293b_55%,#172038_100%)]"
            />
            <div
              aria-hidden
              className="pointer-events-none absolute inset-0 opacity-[0.07]"
              style={{
                backgroundImage:
                  "linear-gradient(to right, #ffffff 1px, transparent 1px), linear-gradient(to bottom, #ffffff 1px, transparent 1px)",
                backgroundSize: "32px 32px",
              }}
            />

            <div className="relative">
              <span className="inline-flex items-center gap-1.5 rounded-md border border-amber-300/25 bg-amber-300/10 px-2.5 py-1 text-[11px] font-bold tracking-wider text-amber-200 uppercase">
                Không gian Phụng vụ
              </span>
              <h1 className="mt-4 text-2xl font-extrabold tracking-tight text-white sm:text-3xl sm:leading-tight">
                Hôm nay bạn muốn chuẩn bị gì cho Thánh lễ?
              </h1>
              <p className="mt-3 max-w-md text-sm leading-6 text-slate-300">
                Xây dựng thư viện bài hát & kinh một lần, rồi ghép thành bài trình chiếu hoàn chỉnh chỉ trong vài phút.
              </p>
            </div>

            <div className="relative mt-8 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <Link
                href="/editor"
                className="group inline-flex items-center justify-between gap-2 rounded-lg bg-white px-4 py-3 text-sm font-bold text-slate-950 shadow-sm transition hover:bg-amber-50"
              >
                <span className="inline-flex items-center gap-2">
                  <Presentation className="size-4 text-violet-700" />
                  Soạn Thánh lễ mới
                </span>
                <ArrowRight className="size-4 text-slate-400 transition group-hover:translate-x-0.5 group-hover:text-slate-950" />
              </Link>

              <Link
                href="/songs/new"
                className="group inline-flex items-center justify-between gap-2 rounded-lg border border-white/20 bg-white/10 px-4 py-3 text-sm font-semibold text-white backdrop-blur-xs transition hover:border-white/35 hover:bg-white/15"
              >
                <span className="inline-flex items-center gap-2">
                  <Plus className="size-4 text-amber-200" />
                  Thêm bài hát
                </span>
                <ArrowUpRight className="size-4 text-white/60 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-white" />
              </Link>
            </div>
          </div>

          {/* 4 ô vuông hiện đại (2×2 bên phải) */}
          {bentoTiles.map((tile) => (
            <BentoSquareTile key={tile.href} tile={tile} />
          ))}
        </section>

        {/* Hàng dưới: 2 khối chữ nhật bất đối xứng (7 cột Thánh lễ gần đây | 5 cột Bài hát mới cập nhật) */}
        <section className="mt-3.5 grid grid-cols-1 gap-3.5 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <RectPanel
              title="Thánh lễ gần đây"
              icon={CalendarDays}
              actionHref="/slides"
              actionLabel="Quản lý tất cả"
            >
              <Suspense fallback={<ListSkeleton rows={3} />}>
                <RecentSlides />
              </Suspense>
            </RectPanel>
          </div>

          <div className="lg:col-span-5">
            <RectPanel
              title="Bài hát mới cập nhật"
              icon={Clock}
              actionHref="/songs"
              actionLabel="Xem thư viện"
            >
              <Suspense fallback={<ListSkeleton rows={3} />}>
                <RecentSongs />
              </Suspense>
            </RectPanel>
          </div>
        </section>
      </main>
    </div>
  );
}

async function Greeting() {
  const user = await getCurrentUser();
  return <>Bình an của Chúa, {user?.name ?? "bạn"}!</>;
}

/** Chỉ hiển thị nút vào Trung tâm Quản trị trên màn hình chính khi tài khoản có quyền Admin hoặc Quản trị viên. */
async function AdminHomeButton() {
  const user = await getCurrentUser();
  if (!user) return null;
  const role = await getUserRole(user.id);
  if (role !== "admin" && role !== "moderator") return null;

  const isSuperAdmin = role === "admin";
  return (
    <Link
      href="/admin"
      title={isSuperAdmin ? "Mở Trung tâm Quản trị (Admin)" : "Mở trang Kiểm duyệt nội dung (Quản trị viên)"}
      className={cn(
        "inline-flex h-11 items-center gap-2 rounded-xl border px-3.5 text-xs font-bold shadow-2xs transition",
        isSuperAdmin
          ? "border-slate-800 bg-slate-900 text-amber-200 hover:bg-slate-800 hover:text-amber-100"
          : "border-violet-200 bg-violet-50 text-violet-700 hover:border-violet-300 hover:bg-violet-100",
      )}
    >
      <ShieldCheck className={cn("size-4", isSuperAdmin ? "text-amber-300" : "text-violet-600")} />
      <span className="hidden sm:inline">{isSuperAdmin ? "Admin" : "Quản trị viên"}</span>
    </Link>
  );
}

function formatShortDateVi(isoDate: string): string {
  if (!isoDate) return "";
  const [y, m, d] = isoDate.split("-");
  if (!y || !m || !d) return isoDate;
  return `${d}/${m}/${y}`;
}

async function RecentSlides() {
  const { slides } = await listMySlides(5);

  if (slides.length === 0) {
    return (
      <EmptyState
        icon={Presentation}
        title="Chưa có Thánh lễ nào được lưu"
        description="Các bài trình chiếu bạn lưu sẽ xuất hiện tại đây để mở lại và chỉnh sửa nhanh."
      />
    );
  }

  return (
    <div className="space-y-2">
      {slides.map((slide) => (
        <Link
          key={slide.id}
          href={`/editor?id=${encodeURIComponent(slide.id)}`}
          className="group flex items-center gap-3 rounded-lg border border-slate-200/80 bg-slate-50/50 p-2.5 transition hover:border-violet-300 hover:bg-white"
        >
          <div className="relative h-12 w-20 shrink-0 overflow-hidden rounded-md border border-slate-200 bg-slate-100">
            {slide.coverImageUrl ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img src={slide.coverImageUrl} alt={slide.title} className="h-full w-full object-cover" />
            ) : (
              <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-violet-50 to-slate-100 text-violet-400">
                <Presentation className="size-4" />
              </div>
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold text-slate-900 group-hover:text-violet-700">{slide.title}</p>
            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
              {slide.celebrationDate && (
                <span className="font-medium text-slate-600">{formatShortDateVi(slide.celebrationDate)}</span>
              )}
              <span>
                {slide.sectionCount} phần · {slide.slideCount} slide
              </span>
              <span className="rounded bg-slate-200/70 px-1.5 py-0.25 text-[10px] font-bold text-slate-600">
                {slide.aspectRatio}
              </span>
            </div>
            <p className="mt-0.5 text-[11px] text-slate-400">Cập nhật: {formatDateTimeVi(slide.updatedAt)}</p>
          </div>
          <ArrowUpRight className="size-4 shrink-0 text-slate-300 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-violet-600" />
        </Link>
      ))}
    </div>
  );
}

async function RecentSongs() {
  const { songs } = await listSongs(5);

  if (songs.length === 0) {
    return (
      <EmptyState
        icon={Music2}
        title="Thư viện bài hát đang trống"
        description="Hãy thêm bài hát đầu tiên để bắt đầu xây dựng kho lời hát."
      />
    );
  }

  return (
    <div className="space-y-2">
      {songs.map((song) => {
        const categories = song.categories ?? [];
        const isPublic = song.isPublic !== false;

        return (
          <Link
            key={song.id}
            href={`/songs?id=${encodeURIComponent(song.id)}`}
            className="group block rounded-lg border border-slate-200/80 bg-slate-50/50 p-3 transition hover:border-amber-300 hover:bg-white"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <p className="truncate text-sm font-bold text-slate-900 group-hover:text-violet-700">{song.title}</p>
                  {song.pdfUrl && (
                    <span className="inline-flex shrink-0 items-center gap-0.5 rounded bg-rose-50 px-1.5 py-0.5 text-[10px] font-bold text-rose-700">
                      <FileText className="size-2.5" /> PDF
                    </span>
                  )}
                </div>
                {song.author && <p className="mt-0.5 truncate text-xs text-slate-500">{song.author}</p>}
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <span
                  title={isPublic ? "Công khai" : "Riêng tư"}
                  className={cn(
                    "inline-flex size-6 items-center justify-center rounded-md",
                    isPublic ? "bg-emerald-50 text-emerald-600" : "bg-slate-100 text-slate-500",
                  )}
                >
                  {isPublic ? <Globe className="size-3.5" /> : <Lock className="size-3.5" />}
                </span>
                <span className="rounded-md bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-600">
                  {song.parts.length} phần
                </span>
              </div>
            </div>

            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
              <div className="flex flex-wrap items-center gap-1">
                {categories.slice(0, 2).map((cat) => (
                  <span
                    key={cat}
                    className="rounded bg-violet-50 px-1.5 py-0.5 text-[10px] font-semibold text-violet-700"
                  >
                    {cat}
                  </span>
                ))}
              </div>
              <span>{formatDateTimeVi(song.updatedAt)}</span>
            </div>
          </Link>
        );
      })}
    </div>
  );
}

function ListSkeleton({ rows }: { rows: number }) {
  return (
    <div className="space-y-2">
      {Array.from({ length: rows }).map((_, idx) => (
        <div key={idx} className="h-[68px] animate-pulse rounded-lg border border-slate-100 bg-slate-50" />
      ))}
    </div>
  );
}

function BentoSquareTile({ tile }: { tile: BentoTile }) {
  const Icon = tile.icon;
  return (
    <Link
      href={tile.href}
      className={cn(
        "group flex min-h-[172px] flex-col justify-between rounded-xl border border-slate-200/90 bg-white p-5 shadow-2xs transition hover:-translate-y-0.5 hover:shadow-md hover:shadow-slate-200/70 lg:col-span-3",
        tile.hoverBorder,
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <span className={cn("flex size-10 items-center justify-center rounded-lg shadow-xs", tile.iconTone)}>
          <Icon className="size-5" />
        </span>
        <span className="flex size-7 items-center justify-center rounded-md border border-slate-200/80 bg-slate-50 text-slate-400 transition group-hover:border-slate-300 group-hover:bg-slate-900 group-hover:text-white">
          <ArrowUpRight className="size-3.5" />
        </span>
      </div>

      <div className="mt-4">
        <h2 className="text-base font-bold tracking-tight text-slate-950">{tile.title}</h2>
        <p className="mt-1 line-clamp-2 text-xs leading-5 text-slate-500">{tile.description}</p>
      </div>

      <div className="mt-3 border-t border-slate-100 pt-2.5">
        <span className="text-[11px] font-semibold text-slate-400 transition group-hover:text-slate-700">
          {tile.tag}
        </span>
      </div>
    </Link>
  );
}

function RectPanel({
  title,
  icon: Icon,
  actionHref,
  actionLabel,
  children,
}: {
  title: string;
  icon: LucideIcon;
  actionHref: string;
  actionLabel: string;
  children: React.ReactNode;
}) {
  return (
    <div className="flex h-full flex-col rounded-xl border border-slate-200/90 bg-white p-5 shadow-2xs">
      <div className="mb-4 flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
          <span className="flex size-7 items-center justify-center rounded-lg bg-slate-100 text-violet-600">
            <Icon className="size-4" />
          </span>
          {title}
        </h2>
        <Link
          href={actionHref}
          className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-bold text-violet-700 transition hover:bg-violet-50"
        >
          {actionLabel} <ArrowRight className="size-3.5" />
        </Link>
      </div>
      <div className="flex-1">{children}</div>
    </div>
  );
}

function EmptyState({ icon: Icon, title, description }: { icon: LucideIcon; title: string; description: string }) {
  return (
    <div className="flex flex-col items-center rounded-lg border border-dashed border-slate-200 bg-slate-50/50 px-6 py-10 text-center">
      <span className="flex size-10 items-center justify-center rounded-lg bg-slate-100 text-slate-400">
        <Icon className="size-5" />
      </span>
      <p className="mt-3 text-sm font-bold text-slate-700">{title}</p>
      <p className="mt-1 max-w-xs text-xs leading-5 text-slate-500">{description}</p>
    </div>
  );
}
