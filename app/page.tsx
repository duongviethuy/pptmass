import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  FileText,
  FolderOpen,
  Globe,
  Layers3,
  Lock,
  Music2,
  Plus,
  Presentation,
  ShieldCheck,
  Sparkles,
  Check,
  ChevronRight,
  type LucideIcon,
} from "lucide-react";
/* eslint-disable @next/next/no-img-element -- slide cover URLs are user-provided external storage URLs. */
import Link from "next/link";
import { Suspense } from "react";

import { AppHeaderNav } from "@/components/app-header-nav";
import UserMenu, { UserMenuSkeleton } from "@/components/user-menu";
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
    description: "Mở lại, quản lý và trình chiếu các Thánh lễ đã lưu.",
    icon: FolderOpen,
    tone: "bg-violet-100 text-violet-700",
  },
  {
    href: "/sections",
    title: "Mẫu đã lưu",
    description: "Lưu sẵn các mục thường dùng để chèn nhanh vào Thánh lễ sau.",
    icon: Layers3,
    tone: "bg-teal-50 text-teal-700",
  },
  {
    href: "/songs",
    title: "Thư viện bài hát",
    description: "Tìm lời hát, bản nhạc PDF và cùng xây dựng kho thánh ca.",
    icon: Music2,
    tone: "bg-amber-50 text-amber-700",
  },
];

export default function Home() {
  return (
    <div className="min-h-screen bg-[#f7f6f2] text-slate-900">
      <header className="sticky top-0 z-30 border-b border-[#e8e4dc] bg-[#fbfaf7]/90 backdrop-blur-xl">
        <div className="mx-auto flex min-h-16 max-w-[1320px] items-center justify-between gap-2 px-3 py-2 sm:px-6 sm:py-0 lg:px-8">
          <div className="flex min-w-0 items-center gap-3 lg:gap-7">
            <Link href="/" aria-label="pptmass — Trang chủ" className="flex shrink-0 items-center gap-2.5">
              <span className="grid size-9 place-items-center rounded-xl bg-violet-700 text-white shadow-md shadow-violet-200/70">
                <Presentation aria-hidden="true" className="size-[18px]" />
              </span>
              <span className="text-lg font-extrabold tracking-[-0.05em] text-violet-950">pptmass</span>
            </Link>
            <AppHeaderNav />
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Suspense fallback={null}><AdminHomeButton /></Suspense>
            <Suspense fallback={<UserMenuSkeleton variant="card" />}><UserMenu variant="card" /></Suspense>
          </div>
        </div>
        <div className="border-t border-[#ebe7df] md:hidden">
          <div className="mx-auto max-w-[1320px] px-2 py-1"><AppHeaderNav className="flex" /></div>
        </div>
      </header>

      <main className="mx-auto max-w-[1320px] px-4 pb-12 pt-7 sm:px-6 sm:pt-9 lg:px-8 lg:pt-11">
        <section className="mb-6 flex flex-wrap items-end justify-between gap-3 sm:mb-7">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-violet-700">Không gian chuẩn bị phụng vụ</p>
            <h1 className="mt-1.5 text-[1.7rem] font-extrabold tracking-[-0.045em] text-violet-950 sm:text-3xl">
              <Suspense fallback="Chào bạn, bình an nhé!"><Greeting /></Suspense>
            </h1>
          </div>
          <p className="hidden items-center gap-2 pb-1 text-xs font-medium text-slate-500 sm:inline-flex">
            <span className="size-2 rounded-full bg-emerald-500" /> Mọi nội dung trong tầm tay
          </p>
        </section>

        <section className="relative isolate overflow-hidden rounded-[28px] bg-violet-950 shadow-xl shadow-violet-950/25 sm:rounded-[32px]">
          <div aria-hidden="true" className="absolute -right-24 -top-32 -z-10 size-[28rem] rounded-full bg-violet-500/35 blur-[90px]" />
          <div aria-hidden="true" className="absolute -bottom-40 left-[28%] -z-10 size-[24rem] rounded-full bg-amber-500/20 blur-[90px]" />
          <div className="grid gap-8 px-5 py-7 text-white sm:px-9 sm:py-9 lg:grid-cols-[minmax(0,1fr)_340px] lg:items-center lg:gap-12 lg:px-12 lg:py-12">
            <div className="max-w-2xl">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.08] px-3 py-1.5 text-[11px] font-bold tracking-wide text-[#eee4f4]">
                <Sparkles aria-hidden="true" className="size-3.5 text-amber-200" /> MỘT KHÔNG GIAN — MỌI CHUẨN BỊ
              </span>
              <h2 className="mt-5 max-w-xl text-[2rem] font-extrabold leading-[1.12] tracking-[-0.045em] sm:text-[2.75rem] lg:text-[3.15rem]">
                Bài trình chiếu chỉn chu, bắt đầu từ đây.
              </h2>
              <p className="mt-4 max-w-lg text-sm leading-6 text-violet-100 sm:text-[15px] sm:leading-7">
                Sắp xếp bài hát, lời nguyện và hình ảnh thành một mạch phụng vụ rõ ràng — rồi trình chiếu hoặc mang theo PowerPoint.
              </p>
              <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
                <Link href="/editor" className="group inline-flex min-h-12 items-center justify-center gap-2.5 rounded-xl bg-amber-100 px-5 text-sm font-extrabold text-violet-950 shadow-lg shadow-black/15 transition hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
                  <Plus aria-hidden="true" className="size-4" /> Soạn Thánh lễ mới
                  <ArrowRight aria-hidden="true" className="size-4 transition-transform group-hover:translate-x-0.5" />
                </Link>
                <Link href="/slides" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-white/20 px-5 text-sm font-bold text-white transition hover:bg-white/10">
                  <FolderOpen aria-hidden="true" className="size-4" /> Mở bài đã lưu
                </Link>
              </div>
            </div>

            <div className="relative mx-auto w-full max-w-sm lg:max-w-none">
              <div aria-hidden="true" className="absolute -inset-4 rounded-[28px] border border-white/[0.08]" />
              <div className="relative rounded-[22px] border border-white/15 bg-[#f8f5ef] p-4 text-violet-950 shadow-2xl shadow-black/25 sm:p-5">
                <div className="flex items-center justify-between gap-3 border-b border-[#e8e0d5] pb-3">
                  <div>
                    <p className="text-[10px] font-extrabold uppercase tracking-[0.15em] text-[#887c8e]">Quy trình của bạn</p>
                    <p className="mt-1 text-sm font-extrabold">Từ soạn bài đến trình chiếu</p>
                  </div>
                  <span className="grid size-9 place-items-center rounded-xl bg-violet-100 text-violet-800"><Presentation aria-hidden="true" className="size-[18px]" /></span>
                </div>
                <ol className="mt-4 space-y-1">
                  <WorkflowStep number="01" title="Sắp xếp nội dung" detail="Bài hát · lời nguyện · hình ảnh" />
                  <WorkflowStep number="02" title="Soát từng trang" detail="Chỉnh chữ, nền và thứ tự slide" />
                  <WorkflowStep number="03" title="Sẵn sàng trình chiếu" detail="Màn hình cộng đoàn hoặc PowerPoint" last />
                </ol>
                <div className="mt-4 flex items-center gap-2 rounded-xl bg-violet-50 px-3 py-2.5 text-[11px] font-semibold text-violet-900">
                  <Check aria-hidden="true" className="size-4 shrink-0 text-emerald-700" /> Bạn luôn có thể xem lại trước khi lưu.
                </div>
              </div>
            </div>
          </div>
          <div aria-hidden="true" className="absolute bottom-0 left-0 right-0 h-px bg-gradient-to-r from-transparent via-[#e2c79e]/70 to-transparent" />
        </section>

        <section className="mt-9 sm:mt-11">
          <div className="mb-4 flex items-end justify-between gap-4 sm:mb-5">
            <div>
              <p className="text-[11px] font-extrabold uppercase tracking-[0.16em] text-violet-700">BẮT ĐẦU NHANH</p>
              <h2 className="mt-1 text-xl font-extrabold tracking-[-0.035em] text-[#282132] sm:text-2xl">Không gian làm việc</h2>
            </div>
            <Link href="/songs/new" className="hidden min-h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-bold text-violet-800 transition hover:bg-white sm:inline-flex">
              Thêm bài hát <ChevronRight aria-hidden="true" className="size-4" />
            </Link>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-3">
            {workspaceLinks.map((item, index) => <WorkspaceCard key={item.href} item={item} index={index} />)}
          </div>
        </section>

        <section className="mt-9 grid gap-4 lg:mt-11 lg:grid-cols-2 lg:gap-5">
          <ContentPanel title="Tiếp tục chuẩn bị" subtitle="Bài trình chiếu bạn vừa soạn" icon={CalendarDays} actionHref="/slides" actionLabel="Tất cả bài">
            <Suspense fallback={<ListSkeleton rows={3} />}><RecentSlides /></Suspense>
          </ContentPanel>
          <ContentPanel title="Bài hát mới cập nhật" subtitle="Sẵn sàng thêm vào bài trình chiếu" icon={Music2} actionHref="/songs" actionLabel="Mở thư viện">
            <Suspense fallback={<ListSkeleton rows={3} />}><RecentSongs /></Suspense>
          </ContentPanel>
        </section>
      </main>
    </div>
  );
}

async function Greeting() {
  const user = await getCurrentUser();
  return <>Chào {user?.name ?? "bạn"}, bình an nhé!</>;
}

async function AdminHomeButton() {
  const user = await getCurrentUser();
  if (!user) return null;
  const role = await getUserRole(user.id);
  if (role !== "admin" && role !== "moderator") return null;
  const admin = role === "admin";
  return <Link href="/admin" title={admin ? "Mở Trung tâm Quản trị" : "Mở trang Kiểm duyệt nội dung"} className={cn("inline-flex size-11 items-center justify-center rounded-xl border text-sm transition sm:w-auto sm:gap-2 sm:px-3", admin ? "border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100" : "border-violet-100 bg-violet-50 text-violet-700 hover:bg-violet-100")}><ShieldCheck className="size-4" /><span className="hidden sm:inline">{admin ? "Quản trị" : "Kiểm duyệt"}</span></Link>;
}

function WorkflowStep({ number, title, detail, last = false }: { number: string; title: string; detail: string; last?: boolean }) {
  return (
    <li className="relative flex gap-3 rounded-xl px-2 py-2.5 transition hover:bg-white/70">
      {!last && <span aria-hidden="true" className="absolute bottom-[-7px] left-[21px] top-11 w-px bg-violet-200" />}
      <span className="relative z-10 grid size-7 shrink-0 place-items-center rounded-full border border-violet-200 bg-white text-[9px] font-extrabold text-violet-800">{number}</span>
      <span className="min-w-0 pt-0.5">
        <span className="block text-xs font-extrabold text-violet-950">{title}</span>
        <span className="mt-0.5 block text-[11px] leading-4 text-[#756c7b]">{detail}</span>
      </span>
    </li>
  );
}

function WorkspaceCard({ item, index }: { item: WorkspaceLink; index: number }) {
  const Icon = item.icon;
  return (
    <Link href={item.href} className="group relative flex min-h-[174px] flex-col overflow-hidden rounded-2xl border border-[#e8e3da] bg-white p-5 shadow-[0_10px_28px_-26px_rgba(44,31,59,0.55)] transition duration-200 hover:-translate-y-0.5 hover:border-[#d5c9de] hover:shadow-[0_20px_38px_-28px_rgba(54,35,76,0.35)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-600 sm:p-6">
      <span aria-hidden="true" className="absolute right-5 top-4 text-[11px] font-extrabold tracking-[0.12em] text-[#b2aab6]">0{index + 1}</span>
      <span className={cn("grid size-11 place-items-center rounded-[14px] transition-transform duration-200 group-hover:scale-105", item.tone)}><Icon aria-hidden="true" className="size-[19px]" /></span>
      <span className="mt-5 block text-[15px] font-extrabold tracking-[-0.02em] text-[#30283a]">{item.title}</span>
      <span className="mt-1.5 block max-w-sm text-xs leading-5 text-[#766e7b]">{item.description}</span>
      <ArrowUpRight aria-hidden="true" className="absolute bottom-5 right-5 size-4 text-[#a69baa] transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-violet-700" />
    </Link>
  );
}

function ContentPanel({ title, subtitle, icon: Icon, actionHref, actionLabel, children }: { title: string; subtitle: string; icon: LucideIcon; actionHref: string; actionLabel: string; children: React.ReactNode }) {
  return (
    <section className="min-w-0 rounded-2xl border border-[#e8e3da] bg-white p-4 shadow-[0_12px_32px_-30px_rgba(44,31,59,0.5)] sm:rounded-3xl sm:p-6">
      <div className="mb-4 flex items-start justify-between gap-3 sm:mb-5">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-violet-100 text-violet-800"><Icon aria-hidden="true" className="size-[18px]" /></span>
          <div className="min-w-0">
            <h2 className="truncate text-sm font-extrabold text-[#30283a] sm:text-[15px]">{title}</h2>
            <p className="mt-0.5 text-[11px] leading-4 text-[#817987] sm:text-xs">{subtitle}</p>
          </div>
        </div>
        <Link href={actionHref} className="inline-flex min-h-10 shrink-0 items-center gap-1 rounded-lg px-2 text-[11px] font-bold text-violet-800 transition hover:bg-violet-50 sm:text-xs">
          {actionLabel}<ChevronRight aria-hidden="true" className="size-3.5" />
        </Link>
      </div>
      {children}
    </section>
  );
}

async function RecentSlides() {
  const { slides } = await listMySlides(5);
  if (slides.length === 0) return <EmptyState icon={Presentation} title="Chưa có bài trình chiếu nào" description="Bài trình chiếu bạn lưu sẽ hiện ở đây để mở lại nhanh." actionHref="/editor" actionLabel="Soạn Thánh lễ mới" />;
  return (
    <div className="space-y-2">
      {slides.map((slide) => (
        <Link key={slide.id} href={`/editor?id=${encodeURIComponent(slide.id)}`} className="group flex min-h-[68px] items-center gap-3 rounded-xl border border-transparent bg-[#f8f7f4] p-2.5 transition hover:border-[#e2d8e9] hover:bg-[#f7f2fa] sm:gap-3.5 sm:p-3">
          <div className="grid h-12 w-[76px] shrink-0 place-items-center overflow-hidden rounded-lg border border-violet-200 bg-violet-100 text-violet-800">
            {slide.coverImageUrl ? <img src={slide.coverImageUrl} alt={slide.title} loading="lazy" className="h-full w-full object-cover" /> : <Presentation aria-hidden="true" className="size-4" />}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-extrabold text-[#30283a] group-hover:text-violet-800">{slide.title}</p>
            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[10px] font-medium text-[#817987] sm:text-[11px]">
              {slide.celebrationDate && <span>{formatIsoDateVi(slide.celebrationDate)}</span>}
              <span>{slide.sectionCount} mục · {slide.slideCount} slide</span>
              <span className="rounded-md bg-white px-1.5 py-0.5 text-[10px] font-bold text-[#6c6372]">{slide.aspectRatio}</span>
            </div>
          </div>
          <ArrowUpRight aria-hidden="true" className="size-4 shrink-0 text-[#a69baa] transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-violet-700" />
        </Link>
      ))}
    </div>
  );
}

async function RecentSongs() {
  const { songs } = await listSongs(5);
  if (songs.length === 0) return <EmptyState icon={Music2} title="Thư viện bài hát đang trống" description="Thêm bài hát đầu tiên để bắt đầu xây dựng kho thánh ca của bạn." actionHref="/songs/new" actionLabel="Thêm bài hát" />;
  return (
    <div className="space-y-2">
      {songs.map((song) => {
        const isPublic = song.isPublic !== false;
        return (
          <Link key={song.id} href={`/songs?id=${encodeURIComponent(song.id)}`} className="group flex min-h-[68px] items-center gap-3 rounded-xl border border-transparent bg-[#f8f7f4] p-3 transition hover:border-[#eadfce] hover:bg-[#fbf6ee]">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#f8efe0] text-[#9b713c]"><Music2 aria-hidden="true" className="size-[18px]" /></span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1.5">
                <span className="truncate text-sm font-extrabold text-[#30283a] group-hover:text-violet-800">{song.title}</span>
                {song.pdfUrl && <FileText aria-hidden="true" className="size-3.5 shrink-0 text-rose-500" />}
              </span>
              {song.author && <span className="mt-0.5 block truncate text-xs text-[#817987]">{song.author}</span>}
            </span>
            <span title={isPublic ? "Công khai" : "Riêng tư"} className={cn("grid size-8 shrink-0 place-items-center rounded-lg", isPublic ? "bg-emerald-50 text-emerald-700" : "bg-[#efede9] text-[#77717a]")}>
              {isPublic ? <Globe aria-hidden="true" className="size-3.5" /> : <Lock aria-hidden="true" className="size-3.5" />}
            </span>
          </Link>
        );
      })}
    </div>
  );
}

function EmptyState({ icon: Icon, title, description, actionHref, actionLabel }: { icon: LucideIcon; title: string; description: string; actionHref: string; actionLabel: string }) {
  return (
    <div className="flex min-h-[210px] flex-col items-center justify-center rounded-xl border border-dashed border-[#ddd3e4] bg-[#faf8fb] px-5 py-7 text-center sm:min-h-[230px] sm:rounded-2xl sm:px-6">
      <span className="grid size-11 place-items-center rounded-2xl bg-white text-violet-800 shadow-sm"><Icon aria-hidden="true" className="size-5" /></span>
      <p className="mt-3 text-sm font-extrabold text-[#30283a]">{title}</p>
      <p className="mt-1 max-w-xs text-xs leading-5 text-[#817987]">{description}</p>
      <Link href={actionHref} className="mt-4 inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3 text-xs font-extrabold text-violet-800 transition hover:bg-white">{actionLabel}<ArrowRight aria-hidden="true" className="size-3.5" /></Link>
    </div>
  );
}

function ListSkeleton({ rows }: { rows: number }) {
  return <div className="space-y-2.5">{Array.from({ length: rows }).map((_, index) => <div key={index} className="h-[68px] skeleton rounded-2xl bg-slate-100" />)}</div>;
}
