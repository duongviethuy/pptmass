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
const inputClass = "h-11 w-full rounded-xl border border-violet-100 bg-white px-11 pr-4 text-sm font-medium text-slate-800 outline-none transition placeholder:font-normal placeholder:text-slate-400 focus:border-violet-500 focus:ring-4 focus:ring-violet-100/80 aria-invalid:border-rose-400 aria-invalid:focus:ring-rose-100";

const urlErrors: Record<string, string> = {
  auth_callback: "Liên kết xác thực không hợp lệ hoặc đã hết hạn. Vui lòng thử lại.",
  account_disabled: "Tài khoản của bạn đã bị tạm khóa bởi quản trị viên. Vui lòng liên hệ để được hỗ trợ.",
};

export default function AuthCard({ mode }: { mode: AuthMode }) {
  const signingUp = mode === "sign-up";
  const [state, formAction, pending] = useActionState(signingUp ? signUp : login, initialState);
  const errors = state.fieldErrors ?? {};

  return (
    <main className="relative isolate min-h-[100dvh] overflow-hidden bg-[#f8f7ff] px-5 py-8 lg:grid lg:h-[100dvh] lg:min-h-0 lg:grid-cols-2 lg:p-0">
      <div className="absolute -left-32 top-[-10rem] -z-10 size-[32rem] rounded-full bg-violet-300/30 blur-3xl" />
      <div className="absolute -bottom-48 right-0 -z-10 size-[34rem] rounded-full bg-violet-200/40 blur-3xl" />

      <aside className="relative hidden overflow-hidden bg-gradient-to-br from-violet-950 via-violet-800 to-violet-600 px-12 py-14 text-white lg:flex lg:flex-col">
        <div className="absolute -right-28 top-16 size-96 rounded-full border-[36px] border-white/10" />
        <div className="absolute -bottom-28 -left-24 size-[28rem] rounded-full border-[50px] border-violet-300/15" />
        <Link href="/" className="relative inline-flex items-center gap-3 self-start text-xl font-extrabold tracking-tight">
          <span className="grid size-11 place-items-center rounded-2xl bg-white/15 ring-1 ring-white/25"><Presentation className="size-6" /></span>
          pptmass
        </Link>
        <div className="relative my-auto max-w-lg">
          <div className="mb-8 inline-flex rounded-3xl bg-white/10 p-5 ring-1 ring-white/20 shadow-2xl shadow-violet-950/30">
            <Image src="/projector-icon.png" alt="Biểu tượng pptmass" width={108} height={108} className="size-27 rounded-2xl object-cover" priority />
          </div>
          <p className="text-sm font-bold uppercase tracking-[0.18em] text-violet-200">Không gian phụng vụ số</p>
          <h2 className="mt-4 text-4xl font-extrabold leading-tight tracking-tight">Soạn và trình chiếu<br />Thánh lễ thật nhẹ nhàng.</h2>
          <p className="mt-5 max-w-md text-base leading-7 text-violet-100/90">Tập trung mọi bài hát, lời nguyện và trình chiếu của cộng đoàn trong một nơi quen thuộc.</p>
        </div>
        <div className="relative flex items-center gap-3 text-sm text-violet-100/80"><CheckCircle2 className="size-5 text-violet-200" /> Đơn giản, tập trung và sẵn sàng cho buổi lễ.</div>
      </aside>

      <section className="relative mx-auto flex w-full max-w-lg items-center py-6 lg:h-full lg:max-w-none lg:py-4 lg:px-12 xl:px-20">
        <div className="w-full max-w-md lg:mx-auto">
          <Link href="/" className="mb-10 inline-flex items-center gap-2 text-lg font-extrabold tracking-tight text-violet-950 lg:hidden">
            <span className="grid size-10 place-items-center overflow-hidden rounded-xl bg-violet-100"><Image src="/projector-icon.png" alt="" width={40} height={40} className="size-full object-cover" /></span>
            pptmass
          </Link>
          <p className="text-sm font-bold text-violet-700">{signingUp ? "Bắt đầu cùng pptmass" : "Chào mừng trở lại"}</p>
          <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-slate-950 sm:text-4xl lg:text-3xl">{signingUp ? "Tạo tài khoản mới" : "Đăng nhập"}</h1>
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
            <button type="submit" disabled={pending} className="mt-1 flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-700 to-purple-600 text-sm font-extrabold text-white shadow-lg shadow-violet-300/50 transition hover:from-violet-800 hover:to-purple-700 focus:outline-none focus:ring-4 focus:ring-violet-200 disabled:cursor-not-allowed disabled:opacity-60">
              {pending ? <Loader2 className="size-4 animate-spin" /> : <>{signingUp ? "Tạo tài khoản" : "Đăng nhập"}<ArrowRight className="size-4" /></>}
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-slate-500">{signingUp ? "Đã có tài khoản?" : "Chưa có tài khoản?"}{" "}<Link className="font-extrabold text-violet-700 transition hover:text-violet-900" href={signingUp ? "/login" : "/sign-up"}>{signingUp ? "Đăng nhập" : "Đăng ký ngay"}</Link></p>
          <p className="mt-5 text-center text-xs leading-5 text-slate-400">Bằng việc tiếp tục, bạn đồng ý sử dụng dịch vụ theo quy định của pptmass.</p>
        </div>
      </section>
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
