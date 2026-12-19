import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  CheckCircle2,
  ChevronRight,
  FileText,
  FolderOpen,
  Globe,
  Images,
  Layers3,
  Lock,
  Music2,
  Plus,
  Presentation,
  ShieldCheck,
  Sparkles,
  type LucideIcon,
} from "lucide-react";
/* eslint-disable @next/next/no-img-element -- slide cover URLs are user-provided external storage URLs. */
import Link from "next/link";
import { Suspense } from "react";

import AppHeader from "@/components/app-header";
import { getCurrentUser, getUserRole } from "@/lib/auth";
import { formatIsoDateVi } from "@/lib/format";
import { listMySlides } from "@/lib/slides";
import { listSongs } from "@/lib/songs";
import { cn } from "@/lib/utils";

type WorkspaceLink = {
  href: string;
  title: string;
  description: string;
  icon: LucideIcon;
  tone: string;
};

const workspaceLinks: WorkspaceLink[] = [
  {
    href: "/slides",
    title: "Bài trình chiếu",
    description: "Mở, quản lý và trình chiếu các Thánh lễ đã lưu.",
    icon: FolderOpen,
    tone: "bg-violet-50 text-violet-700",
  },
  {
    href: "/sections",
    title: "Slide nhỏ đã lưu",
    description: "Lưu các mục thường dùng để chèn nhanh.",
    icon: Layers3,
    tone: "bg-teal-50 text-teal-700",
  },
  {
    href: "/songs",
    title: "Thư viện bài hát",
    description: "Quản lý lời bài hát và bản nhạc PDF sắc nét.",
    icon: Music2,
    tone: "bg-amber-50 text-amber-700",
  },
  {
    href: "/images",
    title: "Kho ảnh",
    description: "Sắp xếp hình ảnh theo thư mục để dùng lại nhanh.",
    icon: Images,
    tone: "bg-sky-50 text-sky-700",
  },
];

export default function Home() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      <AppHeader />

      <main className="mx-auto max-w-[1440px] space-y-6 px-4 py-6 sm:space-y-7 sm:px-6 lg:px-8 lg:py-8">
        {/* Greeting Row */}
        <section className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-[1.75rem]">
              <Suspense fallback="Xin chào!">
                <Greeting />
              </Suspense>
            </h1>
            <p className="mt-0.5 text-sm text-slate-500">
              Không gian chuẩn bị và trình chiếu Thánh lễ gọn gàng, tập trung.
            </p>
          </div>
          <Suspense fallback={null}>
            <AdminHomeButton />
          </Suspense>
        </section>

        {/* Light Modern SaaS Hero Card */}
        <section className="rounded-2xl border border-slate-200/90 bg-gradient-to-br from-white via-white to-violet-50/45 p-5 shadow-2xs sm:p-7 lg:p-8">
          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px] lg:items-center lg:gap-10">
            <div className="max-w-2xl">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-violet-200/80 bg-violet-50 px-3 py-1 text-[11px] font-bold tracking-wide text-violet-700">
                <Sparkles aria-hidden="true" className="size-3.5" />
                Tất cả trong một nơi
              </span>

              <h2 className="mt-4 text-balance text-2xl font-extrabold leading-[1.18] tracking-tight text-slate-900 sm:text-4xl">
                Soạn và trình chiếu Thánh lễ nhanh hơn.
              </h2>

              <p className="mt-3 max-w-xl text-sm leading-6 text-slate-600 sm:text-[15px]">
                Sắp xếp bài hát, bản nhạc PDF, hình ảnh và slide nhỏ — lưu lại để mở chỉnh sửa bất cứ lúc nào, trình chiếu mượt hoặc xuất sang PowerPoint.
              </p>

              <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
                <Link
                  href="/editor"
                  className="group inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-violet-700 px-5 text-sm font-bold text-white shadow-xs transition hover:bg-violet-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600"
                >
                  <Plus aria-hidden="true" className="size-4" />
                  Soạn bài mới
                  <ArrowRight aria-hidden="true" className="size-4 transition-transform group-hover:translate-x-0.5" />
                </Link>
                <Link
                  href="/slides"
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-5 text-sm font-semibold text-slate-700 shadow-2xs transition hover:border-slate-300 hover:bg-slate-50"
                >
                  <FolderOpen aria-hidden="true" className="size-4 text-slate-500" />
                  Mở bài đã lưu
                </Link>
              </div>
            </div>

            {/* Compact 3-step workflow card */}
            <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-2xs sm:p-5">
              <div className="flex items-center justify-between gap-3 border-b border-slate-100 pb-3">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Quy trình</p>
                  <p className="mt-0.5 text-sm font-bold text-slate-900">Từ soạn bài đến trình chiếu</p>
                </div>
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-700">
                  <Presentation aria-hidden="true" className="size-4.5" />
                </span>
              </div>

              <ol className="mt-3 space-y-1">
                <WorkflowStep
                  number="1"
                  title="Thêm nội dung"
                  detail="Bài hát · văn bản · hình ảnh · slide mẫu"
                />
                <WorkflowStep
                  number="2"
                  title="Chỉnh sửa slide"
                  detail="Căn chữ, chọn nền và sắp xếp thứ tự"
                />
                <WorkflowStep
                  number="3"
                  title="Trình chiếu & xuất tệp"
                  detail="Lưu bài · trình chiếu · xuất PowerPoint"
                  last
                />
              </ol>

              <div className="mt-3 flex items-center gap-2 rounded-xl bg-slate-50 px-3 py-2 text-[11px] font-medium text-slate-600">
                <CheckCircle2 aria-hidden="true" className="size-3.5 shrink-0 text-emerald-600" />
                Có thể mở lại bài đã lưu để cập nhật mọi lúc.
              </div>
            </div>
          </div>
        </section>

        {/* Primary Shortcuts (4 balanced cards) */}
        <section>
          <div className="mb-3.5 flex items-center justify-between gap-3">
            <h2 className="text-base font-bold tracking-tight text-slate-900 sm:text-lg">
              Lối tắt nhanh
            </h2>
          </div>

          <div className="grid gap-3.5 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
            {workspaceLinks.map((item) => (
              <WorkspaceCard key={item.href} item={item} />
            ))}
          </div>
        </section>

        {/* Recent Content (items-start prevents empty vertical stretch) */}
        <section className="grid items-start gap-5 lg:grid-cols-2">
          <ContentPanel
            title="Bài trình chiếu gần đây"
            subtitle="Các bài bạn vừa soạn hoặc cập nhật"
            icon={CalendarDays}
            actionHref="/slides"
            actionLabel="Xem tất cả"
          >
            <Suspense fallback={<ListSkeleton rows={3} />}>
              <RecentSlides />
            </Suspense>
          </ContentPanel>

          <ContentPanel
            title="Bài hát mới cập nhật"
            subtitle="Chọn để xem lời, bản nhạc PDF hoặc chỉnh sửa"
            icon={Music2}
            actionHref="/songs"
            actionLabel="Mở thư viện"
          >
            <Suspense fallback={<ListSkeleton rows={4} />}>
              <RecentSongs />
            </Suspense>
          </ContentPanel>
        </section>
      </main>
    </div>
  );
}

async function Greeting() {
  const user = await getCurrentUser();
  return <>Xin chào, {user?.name ?? "bạn"}!</>;
}

async function AdminHomeButton() {
  const user = await getCurrentUser();
  if (!user) return null;
  const role = await getUserRole(user.id);
  if (role !== "admin" && role !== "moderator") return null;
  const admin = role === "admin";
  return (
    <Link
      href="/admin"
      title={admin ? "Mở Trung tâm Quản trị" : "Mở trang Kiểm duyệt nội dung"}
      className={cn(
        "inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border px-3.5 text-xs font-bold transition",
        admin
          ? "border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100"
          : "border-violet-200 bg-violet-50 text-violet-700 hover:bg-violet-100",
      )}
    >
      <ShieldCheck className="size-4" />
      <span>{admin ? "Quản trị" : "Kiểm duyệt"}</span>
    </Link>
  );
}

function WorkflowStep({
  number,
  title,
  detail,
  last = false,
}: {
  number: string;
  title: string;
  detail: string;
  last?: boolean;
}) {
  return (
    <li className="relative flex gap-3 rounded-xl px-2 py-2">
      {!last && (
        <span
          aria-hidden="true"
          className="absolute bottom-[-6px] left-[19px] top-9 w-px bg-slate-200"
        />
      )}
      <span className="relative z-10 flex size-6 shrink-0 items-center justify-center rounded-full border border-violet-200 bg-violet-50 text-[11px] font-bold text-violet-700">
        {number}
      </span>
      <span className="min-w-0 pt-0.5">
        <span className="block text-xs font-bold text-slate-900">{title}</span>
        <span className="mt-0.5 block text-[11px] leading-4 text-slate-500">{detail}</span>
      </span>
    </li>
  );
}

function WorkspaceCard({ item }: { item: WorkspaceLink }) {
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      className="group flex flex-col gap-3 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-2xs transition hover:border-violet-300 hover:shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600"
    >
      <div className="flex items-start justify-between gap-2">
        <span
          className={cn(
            "flex size-10 shrink-0 items-center justify-center rounded-xl transition-transform duration-150 group-hover:scale-105",
            item.tone,
          )}
        >
          <Icon aria-hidden="true" className="size-5" />
        </span>
        <ArrowUpRight
          aria-hidden="true"
          className="size-4 text-slate-300 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-violet-700"
        />
      </div>
      <div>
        <span className="block text-sm font-bold text-slate-900 group-hover:text-violet-700">
          {item.title}
        </span>
        <span className="mt-1 block text-xs leading-5 text-slate-500">{item.description}</span>
      </div>
    </Link>
  );
}

function ContentPanel({
  title,
  subtitle,
  icon: Icon,
  actionHref,
  actionLabel,
  children,
}: {
  title: string;
  subtitle: string;
  icon: LucideIcon;
  actionHref: string;
  actionLabel: string;
  children: React.ReactNode;
}) {
  return (
    <section className="min-w-0 rounded-2xl border border-slate-200/90 bg-white p-4 shadow-2xs sm:p-5">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-700">
            <Icon aria-hidden="true" className="size-4.5" />
          </span>
          <div className="min-w-0">
            <h2 className="truncate text-sm font-bold text-slate-900 sm:text-[15px]">{title}</h2>
            <p className="mt-0.5 text-xs text-slate-500">{subtitle}</p>
          </div>
        </div>
        <Link
          href={actionHref}
          className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg px-2 text-xs font-semibold text-violet-700 transition hover:bg-violet-50"
        >
          {actionLabel}
          <ChevronRight aria-hidden="true" className="size-3.5" />
        </Link>
      </div>
      {children}
    </section>
  );
}

async function RecentSlides() {
  const { slides } = await listMySlides(5);
  if (slides.length === 0) {
    return (
      <EmptyState
        icon={Presentation}
        title="Chưa có bài trình chiếu nào"
        description="Bài trình chiếu bạn lưu sẽ hiển thị tại đây."
        actionHref="/editor"
        actionLabel="Soạn bài mới"
      />
    );
  }
  return (
    <div className="divide-y divide-slate-100 rounded-xl border border-slate-200/70 bg-white">
      {slides.map((slide) => (
        <Link
          key={slide.id}
          href={`/editor?id=${encodeURIComponent(slide.id)}`}
          className="group flex items-center gap-3 p-3 transition first:rounded-t-xl last:rounded-b-xl hover:bg-slate-50/80"
        >
          <div className="flex h-12 w-20 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200/80 bg-white text-violet-700">
            {slide.coverImageUrl ? (
              <img
                src={slide.coverImageUrl}
                alt={slide.title}
                loading="lazy"
                className="size-full object-cover"
              />
            ) : (
              <Presentation aria-hidden="true" className="size-4.5" />
            )}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-slate-900 group-hover:text-violet-700">
              {slide.title}
            </p>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
              {slide.celebrationDate && <span>{formatIsoDateVi(slide.celebrationDate)}</span>}
              <span>
                {slide.sectionCount} mục · {slide.slideCount} slide
              </span>
              <span className="shrink-0 whitespace-nowrap rounded bg-slate-100 px-1.5 py-0.2 text-[11px] font-medium text-slate-600">
                {slide.aspectRatio}
              </span>
            </div>
          </div>
          <ArrowUpRight
            aria-hidden="true"
            className="size-4 shrink-0 text-slate-300 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-violet-700"
          />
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
        description="Thêm bài hát đầu tiên để bắt đầu."
        actionHref="/songs/new"
        actionLabel="Thêm bài hát"
      />
    );
  }
  return (
    <div className="divide-y divide-slate-100 rounded-xl border border-slate-200/70 bg-white">
      {songs.map((song) => {
        const isPublic = song.isPublic !== false;
        return (
          <Link
            key={song.id}
            href={`/songs?id=${encodeURIComponent(song.id)}`}
            className="group flex items-center gap-3 p-3 transition first:rounded-t-xl last:rounded-b-xl hover:bg-slate-50/80"
          >
            <span
              className={cn(
                "flex size-10 shrink-0 items-center justify-center rounded-xl",
                song.pdfUrl ? "bg-rose-50 text-rose-600" : "bg-violet-50 text-violet-700",
              )}
            >
              {song.pdfUrl ? (
                <FileText aria-hidden="true" className="size-4.5" />
              ) : (
                <Music2 aria-hidden="true" className="size-4.5" />
              )}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold text-slate-900 group-hover:text-violet-700">
                {song.title}
              </span>
              {song.author && (
                <span className="mt-0.5 block truncate text-xs text-slate-500">{song.author}</span>
              )}
            </span>
            <span
              title={isPublic ? "Công khai" : "Riêng tư"}
              aria-label={isPublic ? "Công khai" : "Riêng tư"}
              className={cn(
                "inline-flex size-7 shrink-0 items-center justify-center rounded-lg",
                isPublic ? "text-violet-700" : "text-slate-400",
              )}
            >
              {isPublic ? (
                <Globe aria-hidden="true" className="size-3.5" />
              ) : (
                <Lock aria-hidden="true" className="size-3.5" />
              )}
            </span>
          </Link>
        );
      })}
    </div>
  );
}

function EmptyState({
  icon: Icon,
  title,
  description,
  actionHref,
  actionLabel,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  actionHref: string;
  actionLabel: string;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50 px-5 py-10 text-center">
      <span className="flex size-11 items-center justify-center rounded-xl bg-white text-violet-700 shadow-2xs">
        <Icon aria-hidden="true" className="size-5" />
      </span>
      <p className="mt-3 text-sm font-bold text-slate-900">{title}</p>
      <p className="mt-1 max-w-xs text-xs leading-5 text-slate-500">{description}</p>
      <Link
        href={actionHref}
        className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-xl bg-violet-700 px-4 text-xs font-bold text-white shadow-xs transition hover:bg-violet-800"
      >
        {actionLabel}
        <ArrowRight aria-hidden="true" className="size-3.5" />
      </Link>
    </div>
  );
}

function ListSkeleton({ rows }: { rows: number }) {
  return (
    <div className="space-y-2">
      {Array.from({ length: rows }).map((_, index) => (
        <div key={index} className="skeleton h-16 rounded-xl bg-slate-100" />
      ))}
    </div>
  );
}
