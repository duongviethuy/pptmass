"use client";

import { AlertCircle, CheckCircle2, Eye, EyeOff, KeyRound, Loader2, Presentation } from "lucide-react";
import Link from "next/link";
import { useState, type FormEvent } from "react";

import { updatePasswordAfterRecovery } from "@/app/auth/actions";

export default function ResetPasswordForm() {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ status: "success" | "error"; message: string } | null>(null);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (isSubmitting) return;
    setIsSubmitting(true);
    setFeedback(null);
    try {
      const result = await updatePasswordAfterRecovery({ password, confirmPassword });
      setFeedback(result);
      if (result.status === "success") {
        setPassword("");
        setConfirmPassword("");
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="relative grid min-h-[100dvh] place-items-center overflow-hidden bg-[#f8f7ff] p-5">
      <div aria-hidden className="absolute -left-32 top-[-10rem] size-[30rem] rounded-full bg-violet-200/45 blur-3xl" />
      <div aria-hidden className="absolute -bottom-48 right-[-8rem] size-[32rem] rounded-full bg-violet-200/40 blur-3xl" />
      <section className="relative w-full max-w-md rounded-3xl border border-white bg-white/90 p-7 shadow-[0_28px_70px_-40px_rgba(64,30,121,0.45)] backdrop-blur sm:p-9">
        <Link href="/" className="mb-8 inline-flex items-center gap-2.5 text-lg font-extrabold tracking-[-0.04em] text-violet-950">
          <span className="grid size-10 place-items-center rounded-xl bg-violet-700 text-white shadow-lg shadow-violet-200">
            <Presentation className="size-5" />
          </span>
          pptmass
        </Link>

        <div className="flex items-center gap-2 text-violet-700">
          <KeyRound className="size-4" />
          <p className="text-xs font-bold tracking-wide uppercase">Khôi phục tài khoản</p>
        </div>
        <h1 className="mt-1.5 text-3xl font-extrabold tracking-[-0.04em] text-violet-950">Đặt lại mật khẩu mới</h1>
        <p className="mt-1.5 text-sm leading-6 text-slate-500">
          Nhập mật khẩu mới cho tài khoản của bạn (tối thiểu 8 ký tự).
        </p>

        {feedback && (
          <div
            role={feedback.status === "error" ? "alert" : "status"}
            className={`mt-5 flex items-start gap-2 rounded-xl border p-3 text-xs font-semibold leading-5 ${
              feedback.status === "error"
                ? "border-rose-200 bg-rose-50 text-rose-800"
                : "border-emerald-200 bg-emerald-50 text-emerald-800"
            }`}
          >
            {feedback.status === "error" ? (
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
            ) : (
              <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
            )}
            <p>{feedback.message}</p>
          </div>
        )}

        {feedback?.status === "success" ? (
          <div className="mt-6">
            <Link
              href="/"
              className="flex w-full items-center justify-center rounded-xl bg-violet-600 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-violet-700"
            >
              Vào trang chủ
            </Link>
          </div>
        ) : (
          <form onSubmit={(event) => void handleSubmit(event)} className="mt-6 space-y-4">
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setShowPasswords((prev) => !prev)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-100"
              >
                {showPasswords ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                {showPasswords ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
              </button>
            </div>

            <label className="block text-sm font-semibold text-slate-700">
              Mật khẩu mới
              <input
                type={showPasswords ? "text" : "password"}
                required
                minLength={8}
                maxLength={72}
                autoComplete="new-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="Ít nhất 8 ký tự"
                className="mt-1.5 h-11 w-full rounded-xl border border-violet-100 bg-white px-3.5 text-sm outline-none transition focus:border-violet-500 focus:ring-4 focus:ring-violet-100"
              />
            </label>

            <label className="block text-sm font-semibold text-slate-700">
              Xác nhận mật khẩu mới
              <input
                type={showPasswords ? "text" : "password"}
                required
                minLength={8}
                maxLength={72}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                placeholder="Nhập lại mật khẩu mới"
                className="mt-1.5 h-11 w-full rounded-xl border border-violet-100 bg-white px-3.5 text-sm outline-none transition focus:border-violet-500 focus:ring-4 focus:ring-violet-100"
              />
            </label>

            <button
              type="submit"
              disabled={isSubmitting}
              className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-700 to-purple-600 text-sm font-extrabold text-white shadow-lg shadow-violet-200 transition hover:from-violet-800 hover:to-purple-700 disabled:opacity-60"
            >
              {isSubmitting && <Loader2 className="size-4 animate-spin" />}
              {isSubmitting ? "Đang cập nhật..." : "Lưu mật khẩu mới"}
            </button>
          </form>
        )}
      </section>
    </main>
  );
}
