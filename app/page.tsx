import {
  ArrowRight,
  ArrowUpRight,
  CalendarDays,
  FileText,
  FolderOpen,
  Globe,
  House,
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
    tone: "bg-[#e3f2f1] text-[#19776d]",
  },
  {
    href: "/songs",
    title: "Thư viện bài hát",
    description: "Tìm lời hát, bản nhạc PDF và cùng xây dựng kho thánh ca.",
    icon: Music2,
    tone: "bg-[#fff1dc] text-[#b65f16]",
  },
];

export default function Home() {
  return (
    <div className="min-h-[100dvh] bg-[#f7f7f4] p-3 text-[#24202b] sm:p-4">
      <div className="mx-auto grid min-h-[calc(100dvh-1.5rem)] max-w-[1440px] overflow-hidden rounded-[28px] border border-black/[0.05] bg-[#fbfbf9] shadow-[0_26px_80px_-42px_rgba(45,30,75,0.38)] lg:grid-cols-[250px_minmax(0,1fr)] sm:min-h-[calc(100dvh-2rem)]">
        <SideNavigation />

        <div className="min-w-0">
          <MobileHeader />
          <main className="mx-auto max-w-6xl px-5 py-6 sm:px-8 sm:py-8 lg:px-10 lg:py-10">
            <div className="mb-8 hidden items-start justify-between gap-6 lg:flex">
              <div>
                <p className="text-sm font-semibold text-slate-500">Không gian chuẩn bị phụng vụ</p>
                <h1 className="mt-1 text-3xl font-extrabold tracking-[-0.04em] text-slate-950">
                  <Suspense fallback="Chào bạn, bình an nhé!"><Greeting /></Suspense>
                </h1>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <Suspense fallback={null}><AdminHomeButton /></Suspense>
                <Suspense fallback={<UserMenuSkeleton variant="card" />}><UserMenu variant="card" /></Suspense>
              </div>
            </div>

            <section className="relative overflow-hidden rounded-[28px] bg-violet-950 px-6 py-7 text-white shadow-xl shadow-violet-950/30 sm:px-8 sm:py-9">
              <div aria-hidden className="absolute -right-20 -top-24 size-72 rounded-full border-[26px] border-violet-400/20" />
              <div aria-hidden className="absolute -bottom-28 right-24 size-64 rounded-full bg-violet-500/25 blur-3xl" />
              <div className="relative grid gap-7 lg:grid-cols-[minmax(0,1fr)_250px] lg:items-end">
                <div>
                  <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-xs font-bold text-violet-200 ring-1 ring-white/15"><Sparkles className="size-3.5" /> Hôm nay tại pptmass</span>
                  <h2 className="mt-5 max-w-2xl text-3xl font-extrabold tracking-[-0.045em] sm:text-4xl">Chuẩn bị một Thánh lễ thật chỉn chu, theo cách của bạn.</h2>
                  <p className="mt-3 max-w-xl text-sm leading-6 text-violet-100/90">Bắt đầu một bài trình chiếu mới, hoặc tiếp tục từ những nội dung bạn đã chuẩn bị trước đó.</p>
                </div>
                <Link href="/editor" className="group inline-flex h-12 items-center justify-center gap-3 rounded-xl bg-violet-50 px-5 text-sm font-extrabold text-violet-950 shadow-lg shadow-black/15 transition hover:-translate-y-0.5 hover:bg-white">
                  <Presentation className="size-4.5 text-violet-600" /> Soạn Thánh lễ mới <ArrowRight className="size-4 transition group-hover:translate-x-0.5" />
                </Link>
              </div>
            </section>

            <section className="mt-8">
              <div className="mb-4 flex items-end justify-between gap-4">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.14em] text-slate-400">Bắt đầu nhanh</p>
                  <h2 className="mt-1 text-xl font-extrabold tracking-[-0.03em] text-slate-900">Không gian làm việc của bạn</h2>
                </div>
                <Link href="/slides" className="hidden items-center gap-1 text-sm font-bold text-violet-700 transition hover:text-violet-900 sm:inline-flex">Xem tất cả <ArrowRight className="size-4" /></Link>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                {workspaceLinks.map((item) => <WorkspaceCard key={item.href} item={item} />)}
              </div>
            </section>

            <section className="mt-9 grid gap-5 xl:grid-cols-[minmax(0,1.15fr)_minmax(320px,0.85fr)]">
              <ContentPanel title="Tiếp tục chuẩn bị" subtitle="Các bài trình chiếu bạn vừa soạn gần đây" icon={CalendarDays} actionHref="/slides" actionLabel="Xem tất cả">
                <Suspense fallback={<ListSkeleton rows={3} />}><RecentSlides /></Suspense>
              </ContentPanel>
              <ContentPanel title="Bài hát vừa cập nhật" subtitle="Sẵn sàng thêm vào bài trình chiếu" icon={Music2} actionHref="/songs" actionLabel="Mở thư viện">
                <Suspense fallback={<ListSkeleton rows={3} />}><RecentSongs /></Suspense>
              </ContentPanel>
            </section>
          </main>
        </div>
      </div>
    </div>
  );
}

function SideNavigation() {
  const navItems = [
    { href: "/", label: "Tổng quan", icon: House, active: true },
    { href: "/slides", label: "Bài trình chiếu", icon: Presentation },
    { href: "/sections", label: "Mẫu đã lưu", icon: Layers3 },
    { href: "/songs", label: "Thư viện bài hát", icon: Music2 },
  ];

  return (
    <aside className="hidden min-h-full flex-col border-r border-slate-200/80 bg-white px-4 py-6 lg:flex">
      <Link href="/" className="flex items-center gap-3 px-2">
        <span className="grid size-10 place-items-center rounded-xl bg-violet-700 text-white shadow-lg shadow-violet-200"><Presentation className="size-5" /></span>
        <span className="text-lg font-extrabold tracking-[-0.04em] text-violet-950">pptmass</span>
      </Link>
      <div className="mt-9 space-y-1">
        {navItems.map(({ href, label, icon: Icon, active }) => (
          <Link key={href} href={href} className={cn("flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-bold transition", active ? "bg-violet-100/90 text-violet-800" : "text-slate-600 hover:bg-violet-50/70 hover:text-violet-900")}>
            <Icon className="size-[18px]" /> {label}
          </Link>
        ))}
      </div>
      <div className="mt-auto rounded-2xl bg-violet-50/90 p-4">
        <span className="grid size-9 place-items-center rounded-xl bg-white text-violet-600 shadow-sm"><Plus className="size-4" /></span>
        <p className="mt-3 text-sm font-extrabold text-violet-950">Thêm vào thư viện</p>
        <p className="mt-1 text-xs leading-5 text-slate-600">Lưu bài hát mới để dùng cho những lần sau.</p>
        <Link href="/songs/new" className="mt-3 inline-flex items-center gap-1 text-xs font-extrabold text-violet-700 hover:text-violet-950">Thêm bài hát <ArrowRight className="size-3.5" /></Link>
      </div>
    </aside>
  );
}

function MobileHeader() {
  return (
    <header className="flex items-center justify-between border-b border-slate-200/80 bg-white px-5 py-4 lg:hidden">
      <Link href="/" className="flex items-center gap-2.5"><span className="grid size-9 place-items-center rounded-xl bg-violet-700 text-white"><Presentation className="size-4.5" /></span><span className="font-extrabold tracking-[-0.04em] text-violet-950">pptmass</span></Link>
      <div className="flex items-center gap-2"><Suspense fallback={null}><AdminHomeButton /></Suspense><Suspense fallback={<UserMenuSkeleton variant="card" />}><UserMenu variant="card" /></Suspense></div>
    </header>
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
  return <Link href="/admin" title={admin ? "Mở Trung tâm Quản trị" : "Mở trang Kiểm duyệt nội dung"} className={cn("inline-flex size-11 items-center justify-center rounded-xl border text-sm transition sm:w-auto sm:gap-2 sm:px-3", admin ? "border-[#e6dbbd] bg-[#fffbed] text-[#826719] hover:bg-[#fff6d7]" : "border-violet-100 bg-violet-50 text-violet-700 hover:bg-violet-100")}><ShieldCheck className="size-4" /><span className="hidden sm:inline">{admin ? "Quản trị" : "Kiểm duyệt"}</span></Link>;
}

function WorkspaceCard({ item }: { item: WorkspaceLink }) {
  const Icon = item.icon;
  return <Link href={item.href} className="group rounded-2xl border border-slate-200/80 bg-white p-4 transition hover:-translate-y-1 hover:border-violet-200 hover:shadow-[0_14px_28px_-20px_rgba(67,37,111,0.4)]"><div className="flex items-start justify-between"><span className={cn("grid size-10 place-items-center rounded-xl", item.tone)}><Icon className="size-[18px]" /></span><ArrowUpRight className="mt-1 size-4 text-slate-400 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-violet-700" /></div><h3 className="mt-5 text-sm font-extrabold text-slate-900">{item.title}</h3><p className="mt-1.5 text-xs leading-5 text-slate-500">{item.description}</p></Link>;
}

function ContentPanel({ title, subtitle, icon: Icon, actionHref, actionLabel, children }: { title: string; subtitle: string; icon: LucideIcon; actionHref: string; actionLabel: string; children: React.ReactNode }) {
  return <section className="rounded-3xl border border-slate-200/80 bg-white p-5 sm:p-6"><div className="mb-5 flex items-start justify-between gap-3"><div className="flex gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-violet-100/90 text-violet-700"><Icon className="size-[18px]" /></span><div><h2 className="text-sm font-extrabold text-slate-900">{title}</h2><p className="mt-0.5 text-xs text-slate-500">{subtitle}</p></div></div><Link href={actionHref} className="inline-flex shrink-0 items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-bold text-violet-700 transition hover:bg-violet-50">{actionLabel}<ArrowRight className="size-3.5" /></Link></div>{children}</section>;
}

async function RecentSlides() {
  const { slides } = await listMySlides(5);
  if (slides.length === 0) return <EmptyState icon={Presentation} title="Chưa có bài trình chiếu nào" description="Bài trình chiếu bạn lưu sẽ hiện ở đây để mở lại nhanh." actionHref="/editor" actionLabel="Soạn Thánh lễ mới" />;
  return <div className="space-y-2.5">{slides.map((slide) => <Link key={slide.id} href={`/editor?id=${encodeURIComponent(slide.id)}`} className="group flex items-center gap-3 rounded-2xl border border-transparent bg-slate-50/70 p-2.5 transition hover:border-violet-200 hover:bg-violet-50/60"><div className="grid h-12 w-[76px] shrink-0 place-items-center overflow-hidden rounded-xl border border-violet-100 bg-violet-100/70 text-violet-600">{slide.coverImageUrl ? <img src={slide.coverImageUrl} alt={slide.title} className="h-full w-full object-cover" /> : <Presentation className="size-4" />}</div><div className="min-w-0 flex-1"><p className="truncate text-sm font-extrabold text-slate-900 group-hover:text-violet-700">{slide.title}</p><div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-medium text-slate-500">{slide.celebrationDate && <span>{formatIsoDateVi(slide.celebrationDate)}</span>}<span>{slide.sectionCount} mục · {slide.slideCount} slide</span><span className="rounded-md bg-white px-1.5 py-0.5 text-[10px] font-bold text-slate-600">{slide.aspectRatio}</span></div></div><ArrowUpRight className="size-4 shrink-0 text-slate-400 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-violet-700" /></Link>)}</div>;
}

async function RecentSongs() {
  const { songs } = await listSongs(5);
  if (songs.length === 0) return <EmptyState icon={Music2} title="Thư viện bài hát đang trống" description="Thêm bài hát đầu tiên để bắt đầu xây dựng kho thánh ca của bạn." actionHref="/songs/new" actionLabel="Thêm bài hát" />;
  return <div className="space-y-2.5">{songs.map((song) => { const isPublic = song.isPublic !== false; return <Link key={song.id} href={`/songs?id=${encodeURIComponent(song.id)}`} className="group flex items-center gap-3 rounded-2xl border border-transparent bg-slate-50/70 p-3 transition hover:border-violet-200 hover:bg-violet-50/60"><span className="grid size-10 shrink-0 place-items-center rounded-xl bg-[#fff1df] text-[#b4671e]"><Music2 className="size-[18px]" /></span><div className="min-w-0 flex-1"><div className="flex items-center gap-1.5"><p className="truncate text-sm font-extrabold text-slate-900 group-hover:text-violet-700">{song.title}</p>{song.pdfUrl && <FileText className="size-3.5 shrink-0 text-[#c06076]" />}</div>{song.author && <p className="mt-0.5 truncate text-xs text-slate-500">{song.author}</p>}</div><span title={isPublic ? "Công khai" : "Riêng tư"} className={cn("grid size-7 shrink-0 place-items-center rounded-lg", isPublic ? "bg-[#eaf7ef] text-[#2c8b5b]" : "bg-[#f0eef1] text-[#837a89]")}>{isPublic ? <Globe className="size-3.5" /> : <Lock className="size-3.5" />}</span></Link>; })}</div>;
}

function EmptyState({ icon: Icon, title, description, actionHref, actionLabel }: { icon: LucideIcon; title: string; description: string; actionHref: string; actionLabel: string }) {
  return <div className="flex min-h-[232px] flex-col items-center justify-center rounded-2xl border border-dashed border-violet-200 bg-violet-50/40 px-6 py-8 text-center"><span className="grid size-11 place-items-center rounded-2xl bg-white text-violet-600 shadow-sm"><Icon className="size-5" /></span><p className="mt-3 text-sm font-extrabold text-slate-900">{title}</p><p className="mt-1 max-w-xs text-xs leading-5 text-slate-500">{description}</p><Link href={actionHref} className="mt-4 inline-flex items-center gap-1.5 text-xs font-extrabold text-violet-700">{actionLabel}<ArrowRight className="size-3.5" /></Link></div>;
}

function ListSkeleton({ rows }: { rows: number }) {
  return <div className="space-y-2.5">{Array.from({ length: rows }).map((_, index) => <div key={index} className="h-[68px] animate-pulse rounded-2xl bg-[#f6f3f8]" />)}</div>;
}
