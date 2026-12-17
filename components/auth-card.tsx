"use client";

import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useActionState, useState } from "react";
import { AlertCircle, ArrowRight, CheckCircle2, Eye, EyeOff, Loader2, LockKeyhole, Mail, Presentation, UserRound } from "lucide-react";

import { login, signUp, type AuthFormState } from "@/app/auth/actions";
import { cn } from "@/lib/utils";

type AuthMode = "login" | "sign-up";

const initialState: AuthFormState = { status: "idle" };
const inputClass = "h-11 w-full rounded-xl border border-border bg-background/60 px-11 pr-4 text-sm font-medium text-slate-800 outline-none transition placeholder:font-normal placeholder:text-slate-400 focus:border-violet-500 focus:bg-card focus:ring-4 focus:ring-violet-100/80 aria-invalid:border-rose-400 aria-invalid:focus:ring-rose-100";

const urlErrors: Record<string, string> = {
  auth_callback: "Liên kết xác thực không hợp lệ hoặc đã hết hạn. Vui lòng thử lại.",
  account_disabled: "Tài khoản của bạn đã bị tạm khóa bởi quản trị viên. Vui lòng liên hệ để được hỗ trợ.",
};

export default function AuthCard({ mode }: { mode: AuthMode }) {
  const signingUp = mode === "sign-up";
  const [state, formAction, pending] = useActionState(signingUp ? signUp : login, initialState);
  const errors = state.fieldErrors ?? {};

  return (
    <main className="relative isolate grid min-h-[100dvh] place-items-center overflow-hidden bg-background px-4 py-10">
      <div aria-hidden className="absolute -top-44 left-1/2 -z-10 h-[30rem] w-[46rem] -translate-x-1/2 rounded-full bg-violet-300/30 blur-3xl" />
      <div aria-hidden className="absolute -bottom-56 -right-24 -z-10 size-[30rem] rounded-full bg-violet-200/40 blur-3xl" />

      <div className="grid w-full max-w-5xl overflow-hidden rounded-[24px] border border-border/70 bg-card shadow-[0_34px_90px_-50px_rgba(50,28,90,0.55)] sm:rounded-[28px] lg:grid-cols-[minmax(0,1fr)_420px]">
        <section className="order-2 p-5 sm:p-10 lg:order-1 lg:p-12">
          <div className="mx-auto w-full max-w-md">
            <Link href="/" className="mb-10 inline-flex items-center gap-2.5 text-lg font-extrabold tracking-tight text-violet-950 lg:hidden">
              <span className="grid size-10 place-items-center overflow-hidden rounded-xl bg-violet-100"><Image src="/projector-icon.png" alt="" width={40} height={40} className="size-full object-cover" /></span>
              pptmass
            </Link>
            <p className="text-xs font-bold tracking-[0.14em] text-violet-700 uppercase">{signingUp ? "Bắt đầu cùng pptmass" : "Chào mừng trở lại"}</p>
            <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-950 sm:text-4xl">{signingUp ? "Tạo tài khoản mới" : "Đăng nhập"}</h1>
            <p className="mt-3 text-sm leading-6 text-slate-500">{signingUp ? "Tạo tài khoản để lưu và chuẩn bị nội dung Thánh lễ của riêng bạn." : "Tiếp tục chuẩn bị những bài trình chiếu ý nghĩa của bạn."}</p>

            <Suspense><UrlError /></Suspense>

            {state.message && (
              <div role={state.status === "error" ? "alert" : "status"} className={cn("mt-6 flex items-start gap-2 rounded-xl p-3 text-sm leading-5", state.status === "error" ? "bg-rose-50 text-rose-700" : "bg-emerald-50 text-emerald-800")}>
                {state.status === "error" ? <AlertCircle className="mt-0.5 size-4 shrink-0" /> : <CheckCircle2 className="mt-0.5 size-4 shrink-0" />}
                <p>{state.message}</p>
              </div>
            )}

            <form action={formAction} className={cn("mt-6", signingUp ? "space-y-3" : "space-y-4")} noValidate>
              {signingUp && <TextField name="name" label="Tên hiển thị" icon={<UserRound className="size-5" />} autoComplete="name" defaultValue={state.values?.name} invalid={Boolean(errors.name)} placeholder="Ví dụ: Ban Truyền thông Long Thọ" error={errors.name} />}
              <TextField name="email" label="Email" icon={<Mail className="size-5" />} type="email" autoComplete="email" defaultValue={state.values?.email} invalid={Boolean(errors.email)} placeholder="tenban@example.com" error={errors.email} />
              <PasswordField name="password" label="Mật khẩu" autoComplete={signingUp ? "new-password" : "current-password"} invalid={Boolean(errors.password)} help={signingUp ? "Ít nhất 8 ký tự" : undefined} error={errors.password} />
              {signingUp && <PasswordField name="confirmPassword" label="Nhập lại mật khẩu" autoComplete="new-password" invalid={Boolean(errors.confirmPassword)} error={errors.confirmPassword} />}
              <button type="submit" disabled={pending} className="ui-interactive mt-1 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-violet-700 text-sm font-extrabold text-white shadow-lg shadow-violet-300/50 hover:bg-violet-800 focus:outline-none focus-visible:ring-4 focus-visible:ring-violet-200 disabled:cursor-not-allowed disabled:opacity-60">
                {pending ? <Loader2 className="size-4 animate-spin" /> : <>{signingUp ? "Tạo tài khoản" : "Đăng nhập"}<ArrowRight className="size-4" /></>}
              </button>
            </form>

            <p className="mt-6 text-center text-sm text-slate-500">{signingUp ? "Đã có tài khoản?" : "Chưa có tài khoản?"}{" "}<Link className="font-extrabold text-violet-700 transition-colors hover:text-violet-900" href={signingUp ? "/login" : "/sign-up"}>{signingUp ? "Đăng nhập" : "Đăng ký ngay"}</Link></p>
            <p className="mt-5 text-center text-xs leading-5 text-slate-400">Bằng việc tiếp tục, bạn đồng ý sử dụng dịch vụ theo quy định của pptmass.</p>
          </div>
        </section>

        <aside className="relative order-1 hidden overflow-hidden bg-gradient-to-br from-violet-950 via-violet-800 to-violet-600 p-10 text-white lg:order-2 lg:flex lg:flex-col">
          <div aria-hidden className="absolute -top-24 -right-24 size-72 rounded-full border-[28px] border-white/10" />
          <div aria-hidden className="absolute -bottom-28 -left-20 size-80 rounded-full bg-violet-400/20 blur-2xl" />
          <Link href="/" className="relative inline-flex items-center gap-3 self-start text-xl font-extrabold tracking-tight">
            <span className="grid size-11 place-items-center rounded-2xl bg-white/15 ring-1 ring-white/25"><Presentation className="size-6" /></span>
            pptmass
          </Link>
          <div className="relative my-auto max-w-sm">
            <div className="mb-8 inline-flex rounded-3xl bg-white/10 p-5 shadow-2xl shadow-violet-950/30 ring-1 ring-white/20">
              <Image src="/projector-icon.png" alt="Biểu tượng pptmass" width={108} height={108} className="size-27 rounded-2xl object-cover" priority />
            </div>
            <p className="text-xs font-bold tracking-[0.18em] text-violet-200 uppercase">Không gian phụng vụ số</p>
            <h2 className="mt-4 text-4xl leading-tight font-extrabold tracking-tight">Soạn và trình chiếu<br />Thánh lễ thật nhẹ nhàng.</h2>
            <p className="mt-5 max-w-md text-base leading-7 text-violet-100/90">Tập trung mọi bài hát, lời nguyện và trình chiếu của cộng đoàn trong một nơi quen thuộc.</p>
          </div>
          <div className="relative flex items-center gap-3 text-sm text-violet-100/80"><CheckCircle2 className="size-5 text-violet-200" /> Đơn giản, tập trung và sẵn sàng cho buổi lễ.</div>
        </aside>
      </div>
    </main>
  );
}

function TextField({ name, label, icon, type = "text", autoComplete, defaultValue, invalid, placeholder, error }: { name: "name" | "email"; label: string; icon: React.ReactNode; type?: string; autoComplete: string; defaultValue?: string; invalid: boolean; placeholder: string; error?: string }) {
  return <label className="block text-sm font-bold text-slate-700"><span>{label}</span><div className="relative mt-1.5"><span className="pointer-events-none absolute left-4 top-3 text-violet-400">{icon}</span><input name={name} type={type} autoComplete={autoComplete} defaultValue={defaultValue} aria-invalid={invalid} placeholder={placeholder} className={inputClass} /></div><FieldError message={error} /></label>;
}

function PasswordField({ name, label, autoComplete, invalid, help, error }: { name: "password" | "confirmPassword"; label: string; autoComplete: string; invalid: boolean; help?: string; error?: string }) {
  const [visible, setVisible] = useState(false);
  return <label className="block text-sm font-bold text-slate-700"><span className="flex items-baseline justify-between gap-3">{label}{help && <span className="text-xs font-medium text-slate-400">{help}</span>}</span><div className="relative mt-1.5"><LockKeyhole className="pointer-events-none absolute left-4 top-3 size-5 text-violet-400" /><input name={name} type={visible ? "text" : "password"} autoComplete={autoComplete} aria-invalid={invalid} placeholder={name === "confirmPassword" ? "Nhập lại mật khẩu" : "Nhập mật khẩu"} className={cn(inputClass, "pr-12")} /><button type="button" aria-label={visible ? "Ẩn mật khẩu" : "Hiện mật khẩu"} onClick={() => setVisible((value) => !value)} className="absolute right-2 top-1.5 grid size-8 place-items-center rounded-lg text-slate-400 transition hover:bg-violet-50 hover:text-violet-700">{visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}</button></div><FieldError message={error} /></label>;
}

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return <span className="mt-1.5 block text-xs font-medium text-rose-600">{message}</span>;
}

function UrlError() {
  const code = useSearchParams().get("error");
  const message = code ? urlErrors[code] : undefined;
  if (!message) return null;
  return <div role="alert" className="mt-6 flex items-start gap-2 rounded-xl bg-rose-50 p-3 text-sm leading-5 text-rose-700"><AlertCircle className="mt-0.5 size-4 shrink-0" /><p>{message}</p></div>;
}
