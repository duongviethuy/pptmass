"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useActionState, useState, type ReactNode } from "react";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Layers,
  Loader2,
  LockKeyhole,
  Mail,
  Monitor,
  Presentation,
  Sparkles,
  UserRound,
} from "lucide-react";

import { login, signUp, type AuthFormState } from "@/app/auth/actions";
import { cn } from "@/lib/utils";

type AuthMode = "login" | "sign-up";

const initialState: AuthFormState = { status: "idle" };

const inputClass =
  "h-11 w-full rounded-xl border border-slate-200 bg-white pl-10 pr-4 text-sm font-medium text-slate-900 outline-none transition placeholder:font-normal placeholder:text-slate-400 hover:border-slate-300 focus:border-slate-900 focus:ring-4 focus:ring-slate-900/5 aria-invalid:border-rose-400 aria-invalid:focus:border-rose-500 aria-invalid:focus:ring-rose-500/10";

const urlErrors: Record<string, string> = {
  auth_callback: "Liên kết xác thực không hợp lệ hoặc đã hết hạn. Vui lòng thử lại.",
  account_disabled: "Tài khoản đã bị quản trị viên khóa. Vui lòng liên hệ để được hỗ trợ.",
};

const HIGHLIGHTS = [
  {
    icon: Presentation,
    title: "Soạn slide trực quan 1:1",
    desc: "Căn chữ, chèn ảnh và xem trước chính xác như khi trình chiếu.",
  },
  {
    icon: Layers,
    title: "Thư viện bài hát & slide nhỏ dùng lại",
    desc: "Lưu sẵn các mục thường dùng để ghép bài trình chiếu trong vài phút.",
  },
  {
    icon: Monitor,
    title: "Trình chiếu 2 màn hình & xuất PowerPoint",
    desc: "Chiếu trực tiếp ra máy chiếu hoặc xuất tệp PowerPoint chuẩn khung.",
  },
];

/** Khung đăng nhập / đăng ký tối giản, trung tính, đồng bộ phong cách biên tập viên pptmass. */
export default function AuthCard({ mode }: { mode: AuthMode }) {
  const signingUp = mode === "sign-up";
  const [state, formAction, pending] = useActionState(signingUp ? signUp : login, initialState);
  const errors = state.fieldErrors ?? {};

  return (
    <main className="grid min-h-[100dvh] place-items-center bg-slate-50 px-4 py-8 text-slate-900 sm:px-6">
      <div className="grid w-full max-w-[960px] overflow-hidden rounded-3xl border border-slate-200/90 bg-white shadow-[0_20px_60px_-30px_rgba(15,23,42,0.16)] lg:grid-cols-[minmax(0,1fr)_410px]">
        {/* Cột biểu mẫu */}
        <section className="flex flex-col justify-center p-6 sm:p-10 lg:p-12">
          <div className="mx-auto w-full max-w-[380px]">
            <Link
              href="/"
              className="inline-flex items-center gap-2.5 text-base font-extrabold tracking-tight text-slate-900 transition hover:opacity-80"
            >
              <span className="flex size-8 items-center justify-center rounded-lg bg-slate-900 text-white">
                <Presentation className="size-4" />
              </span>
              <span>pptmass</span>
            </Link>

            <div className="mt-7">
              <h1 className="text-2xl font-bold tracking-tight text-slate-950 sm:text-[28px]">
                {signingUp ? "Tạo tài khoản" : "Đăng nhập"}
              </h1>
              <p className="mt-1.5 text-sm text-slate-500">
                {signingUp
                  ? "Tạo tài khoản để lưu bài trình chiếu, bài hát và mẫu dùng lại."
                  : "Nhập thông tin tài khoản để tiếp tục soạn bài trình chiếu."}
              </p>
            </div>

            <div className="mt-5 grid grid-cols-2 rounded-xl bg-slate-100 p-1 text-xs font-semibold">
              <Link
                href="/login"
                className={cn(
                  "rounded-lg py-2 text-center transition",
                  !signingUp
                    ? "bg-white text-slate-950 shadow-2xs"
                    : "text-slate-500 hover:text-slate-800",
                )}
              >
                Đăng nhập
              </Link>
              <Link
                href="/sign-up"
                className={cn(
                  "rounded-lg py-2 text-center transition",
                  signingUp
                    ? "bg-white text-slate-950 shadow-2xs"
                    : "text-slate-500 hover:text-slate-800",
                )}
              >
                Đăng ký
              </Link>
            </div>

            <Suspense>
              <UrlError />
            </Suspense>

            {state.message && (
              <div
                role={state.status === "error" ? "alert" : "status"}
                className={cn(
                  "mt-5 flex items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs leading-5 font-medium",
                  state.status === "error"
                    ? "border-rose-200 bg-rose-50 text-rose-700"
                    : "border-emerald-200 bg-emerald-50 text-emerald-800",
                )}
              >
                {state.status === "error" ? (
                  <AlertCircle className="mt-0.5 size-4 shrink-0" />
                ) : (
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
                )}
                <p>{state.message}</p>
              </div>
            )}

            <form action={formAction} className={cn("mt-5", signingUp ? "space-y-3.5" : "space-y-4")} noValidate>
              {signingUp && (
                <TextField
                  name="name"
                  label="Tên hiển thị"
                  icon={<UserRound className="size-4" />}
                  autoComplete="name"
                  defaultValue={state.values?.name}
                  invalid={Boolean(errors.name)}
                  placeholder="Ví dụ: Ban Truyền thông Long Thọ"
                  error={errors.name}
                />
              )}
              <TextField
                name="email"
                label="Email"
                icon={<Mail className="size-4" />}
                type="email"
                autoComplete="email"
                defaultValue={state.values?.email}
                invalid={Boolean(errors.email)}
                placeholder="tenban@example.com"
                error={errors.email}
              />
              <PasswordField
                name="password"
                label="Mật khẩu"
                autoComplete={signingUp ? "new-password" : "current-password"}
                invalid={Boolean(errors.password)}
                help={signingUp ? "Ít nhất 8 ký tự" : undefined}
                error={errors.password}
              />
              {signingUp && (
                <PasswordField
                  name="confirmPassword"
                  label="Nhập lại mật khẩu"
                  autoComplete="new-password"
                  invalid={Boolean(errors.confirmPassword)}
                  error={errors.confirmPassword}
                />
              )}

              <button
                type="submit"
                disabled={pending}
                className="mt-2 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-slate-900 text-sm font-semibold text-white transition hover:bg-slate-800 focus:outline-none focus-visible:ring-4 focus-visible:ring-slate-900/15 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60"
              >
                {pending ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <>
                    <span>{signingUp ? "Tạo tài khoản" : "Đăng nhập"}</span>
                    <ArrowRight className="size-4" />
                  </>
                )}
              </button>
            </form>

            <p className="mt-6 text-center text-xs leading-5 text-slate-400">
              Bằng việc tiếp tục, bạn đồng ý sử dụng dịch vụ theo quy định của pptmass.
            </p>
          </div>
        </section>

        {/* Cột giới thiệu tối giản bên phải */}
        <aside className="hidden flex-col justify-between border-l border-slate-200/80 bg-slate-50/90 p-9 lg:flex">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600">
              <Sparkles className="size-3 text-slate-500" />
              Không gian chuẩn bị Thánh lễ
            </span>
            <h2 className="mt-4 text-xl leading-snug font-bold tracking-tight text-slate-900">
              Gọn gàng từ lúc soạn bài đến khi trình chiếu.
            </h2>
            <p className="mt-2 text-xs leading-5 text-slate-500">
              Quản lý trình tự Thánh lễ, lời bài hát và thư viện hình ảnh trong một giao diện rõ ràng, tập trung.
            </p>
          </div>

          {/* Minh họa thu nhỏ slide trình chiếu */}
          <div className="my-6 rounded-2xl border border-slate-200/90 bg-white p-3 shadow-xs">
            <div className="mb-2 flex items-center justify-between px-1">
              <div className="flex items-center gap-1">
                <span className="size-2 rounded-full bg-slate-200" />
                <span className="size-2 rounded-full bg-slate-200" />
                <span className="size-2 rounded-full bg-slate-200" />
              </div>
              <span className="text-[10px] font-semibold text-slate-400">16:9 · Slide 1/12</span>
            </div>
            <div className="flex aspect-video flex-col items-center justify-center rounded-xl border border-slate-200/80 bg-slate-50/70 px-5 text-center">
              <span className="text-[10px] font-extrabold tracking-[0.14em] text-rose-700 uppercase">
                Kinh Vinh Danh
              </span>
              <p className="mt-2 text-sm leading-snug font-bold text-slate-900">
                Vinh danh Thiên Chúa trên các tầng trời
              </p>
              <p className="mt-1 text-[11px] text-slate-500">
                và bình an dưới thế cho người thiện tâm.
              </p>
            </div>
          </div>

          <ul className="space-y-3">
            {HIGHLIGHTS.map(({ icon: Icon, title, desc }) => (
              <li key={title} className="flex items-start gap-2.5">
                <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700">
                  <Icon className="size-3.5" />
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-slate-800">{title}</p>
                  <p className="mt-0.5 text-[11px] leading-4 text-slate-500">{desc}</p>
                </div>
              </li>
            ))}
          </ul>
        </aside>
      </div>
    </main>
  );
}

function TextField({
  name,
  label,
  icon,
  type = "text",
  autoComplete,
  defaultValue,
  invalid,
  placeholder,
  error,
}: {
  name: "name" | "email";
  label: string;
  icon: ReactNode;
  type?: string;
  autoComplete: string;
  defaultValue?: string;
  invalid: boolean;
  placeholder: string;
  error?: string;
}) {
  return (
    <label className="block text-xs font-semibold text-slate-700">
      <span>{label}</span>
      <div className="relative mt-1.5">
        <span className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-slate-400">{icon}</span>
        <input
          name={name}
          type={type}
          autoComplete={autoComplete}
          defaultValue={defaultValue}
          aria-invalid={invalid}
          placeholder={placeholder}
          className={inputClass}
        />
      </div>
      <FieldError message={error} />
    </label>
  );
}

function PasswordField({
  name,
  label,
  autoComplete,
  invalid,
  help,
  error,
}: {
  name: "password" | "confirmPassword";
  label: string;
  autoComplete: string;
  invalid: boolean;
  help?: string;
  error?: string;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <label className="block text-xs font-semibold text-slate-700">
      <span className="flex items-baseline justify-between gap-3">
        <span>{label}</span>
        {help && <span className="text-[11px] font-normal text-slate-400">{help}</span>}
      </span>
      <div className="relative mt-1.5">
        <LockKeyhole className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-slate-400" />
        <input
          name={name}
          type={visible ? "text" : "password"}
          autoComplete={autoComplete}
          aria-invalid={invalid}
          placeholder={name === "confirmPassword" ? "Nhập lại mật khẩu" : "Nhập mật khẩu"}
          className={cn(inputClass, "pr-11 [&::-ms-clear]:hidden [&::-ms-reveal]:hidden")}
        />
        <button
          type="button"
          aria-label={visible ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
          onClick={() => setVisible((value) => !value)}
          className="absolute top-1/2 right-1.5 grid size-8 -translate-y-1/2 place-items-center rounded-lg text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
        >
          {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </button>
      </div>
      <FieldError message={error} />
    </label>
  );
}

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return <span className="mt-1.5 block text-xs font-medium text-rose-600">{message}</span>;
}

function UrlError() {
  const code = useSearchParams().get("error");
  const message = code ? urlErrors[code] : undefined;
  if (!message) return null;
  return (
    <div
      role="alert"
      className="mt-5 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs leading-5 font-medium text-rose-700"
    >
      <AlertCircle className="mt-0.5 size-4 shrink-0" />
      <p>{message}</p>
    </div>
  );
}
