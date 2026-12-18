"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Copy, ExternalLink, Mail } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { GoogleSignInButton } from "@/components/GoogleSignInButton";
import { GOOGLE_CLIENT_ID } from "@/lib/config";
import { Logo } from "@/components/Logo";
import { NotConfigured } from "@/components/NotConfigured";
import { useToast } from "@/components/Toast";
import { chromeIntentUrl, detectInAppBrowser, friendlyError } from "@/lib/utils";
import { safeNext } from "@/lib/safe-next";

function GoogleIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.3 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.3 0-9.7-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

export function LoginForm() {
  const { supabase, user } = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  const toast = useToast();
  const next = safeNext(params.get("next"));
  const urlError = params.get("galat");

  const [ua, setUa] = useState("");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"email" | "code">("email");
  const [busy, setBusy] = useState(false);
  const [cooldown, setCooldown] = useState(0);

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setUa(navigator.userAgent), []);
  useEffect(() => {
    if (user) router.replace(next);
  }, [user, next, router]);
  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const inApp = useMemo(() => detectInAppBrowser(ua), [ua]);
  const [gisFailed, setGisFailed] = useState(!GOOGLE_CLIENT_ID);
  const onGisUnavailable = useCallback(() => setGisFailed(true), []);
  const onGisError = useCallback((m: string) => toast(friendlyError(new Error(m)), "error"), [toast]);

  if (!supabase) return <NotConfigured feature="Login" />;

  const google = async () => {
    setBusy(true);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${location.origin}/auth/callback?next=${encodeURIComponent(next)}` },
    });
    if (error) {
      toast(friendlyError(error), "error");
      setBusy(false);
    }
  };

  const sendCode = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (cooldown > 0) return;
    setBusy(true);
    const { error } = await supabase.auth.signInWithOtp({ email: email.trim(), options: { shouldCreateUser: true } });
    setBusy(false);
    if (error) {
      toast(/rate limit|security purposes/i.test(error.message) ? "Terlalu sering meminta kode. Tunggu sebentar lalu coba lagi." : friendlyError(error), "error");
      return;
    }
    setStep("code");
    setCooldown(60);
    toast("Kode 6 digit sudah dikirim. Cek juga folder Spam/Promosi.", "success");
  };

  const verify = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: "email" });
    setBusy(false);
    if (error) toast(/expired|invalid/i.test(error.message) ? "Kode salah atau sudah kedaluwarsa." : friendlyError(error), "error");
  };

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(location.href);
      toast("Tautan disalin. Tempel di Chrome atau Safari.", "success");
    } catch {
      toast("Tidak bisa menyalin otomatis. Salin alamat dari menu browser.", "error");
    }
  };

  return (
    <div className="fade-up rounded-3xl border border-line bg-surface p-6 shadow-xl shadow-black/10 sm:p-8">
      <div className="flex flex-col items-center text-center">
        <Logo size={64} />
        <h1 className="mt-4 text-2xl font-bold">Masuk ke KAK Connect</h1>
        <p className="mt-1 text-sm text-muted">Gratis. Tanpa nomor HP, NIM, atau dokumen.</p>
      </div>

      {urlError && <p role="alert" className="mt-4 rounded-xl bg-danger/10 p-3 text-sm text-danger">{urlError}</p>}

      {inApp.inApp ? (
        <div className="mt-6 rounded-2xl border border-accent/40 bg-accent-soft p-4 text-sm">
          <p className="font-semibold">Kamu membuka dari browser {inApp.app}.</p>
          <p className="mt-1 text-muted">
            Google tidak mengizinkan login dari browser di dalam aplikasi. Pilih salah satu:
          </p>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-muted">
            <li>Masuk dengan <strong className="text-fg">kode email</strong> di bawah, atau</li>
            <li>
              Buka di Chrome/Safari untuk login Google
              {inApp.ios && <> (ketuk menu <strong className="text-fg">⋯</strong> → “Buka di browser eksternal”)</>}.
            </li>
          </ol>
          <div className="mt-3 flex flex-wrap gap-2">
            {inApp.android && (
              <a href={chromeIntentUrl(typeof location === "undefined" ? "https://localhost" : location.href)}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-accent px-3 font-semibold text-accent-fg">
                <ExternalLink size={16} /> Buka di Chrome
              </a>
            )}
            <button type="button" onClick={copyLink} className="inline-flex h-10 items-center gap-2 rounded-xl border border-line bg-surface px-3">
              <Copy size={16} /> Salin tautan
            </button>
          </div>
          <p className="mt-3 text-xs text-muted">Catatan: sesi di browser Instagram dan di Chrome/Safari terpisah, jadi kamu mungkin perlu masuk lagi di masing-masing.</p>
        </div>
      ) : !gisFailed ? (
        <GoogleSignInButton supabase={supabase} onError={onGisError} onUnavailable={onGisUnavailable} />
      ) : (
        <button type="button" onClick={google} disabled={busy}
          className="mt-6 flex h-12 w-full items-center justify-center gap-3 rounded-xl border border-line bg-white font-semibold text-[#1f1f1f] hover:bg-gray-50 disabled:opacity-60">
          <GoogleIcon /> Lanjutkan dengan Google
        </button>
      )}

      <div className="my-6 flex items-center gap-3 text-xs text-muted">
        <span className="h-px flex-1 bg-line" /> atau dengan kode email <span className="h-px flex-1 bg-line" />
      </div>

      {step === "email" ? (
        <form onSubmit={sendCode} className="space-y-3">
          <label className="block text-sm font-medium" htmlFor="email">Email</label>
          <input id="email" type="email" required autoComplete="email" inputMode="email" value={email}
            onChange={(e) => setEmail(e.target.value)} placeholder="nama@email.com"
            className="h-12 w-full rounded-xl border border-line bg-surface-2 px-4 outline-none focus:border-accent" />
          <button type="submit" disabled={busy || !email}
            className="flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-accent font-semibold text-accent-fg hover:bg-accent-strong disabled:opacity-60">
            <Mail size={18} /> {busy ? "Mengirim…" : "Kirim kode"}
          </button>
        </form>
      ) : (
        <form onSubmit={verify} className="space-y-3">
          <label className="block text-sm font-medium" htmlFor="otp">Kode 6 digit untuk <span className="text-accent">{email}</span></label>
          <input id="otp" required autoComplete="one-time-code" inputMode="numeric" pattern="[0-9]{6}" maxLength={6}
            value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} placeholder="••••••"
            className="h-14 w-full rounded-xl border border-line bg-surface-2 px-4 text-center text-2xl tracking-[0.5em] outline-none focus:border-accent" />
          <button type="submit" disabled={busy || code.length !== 6}
            className="h-12 w-full rounded-xl bg-accent font-semibold text-accent-fg hover:bg-accent-strong disabled:opacity-60">
            {busy ? "Memeriksa…" : "Masuk"}
          </button>
          <div className="flex justify-between text-sm">
            <button type="button" onClick={() => { setStep("email"); setCode(""); }} className="text-muted hover:text-fg">Ganti email</button>
            <button type="button" onClick={() => sendCode()} disabled={cooldown > 0} className="text-accent disabled:text-muted">
              {cooldown > 0 ? `Kirim ulang (${cooldown}s)` : "Kirim ulang kode"}
            </button>
          </div>
        </form>
      )}

      <p className="mt-6 text-center text-xs text-muted">
        Dengan masuk, kamu menyetujui <Link href="/aturan" className="underline">Aturan Komunitas</Link> dan{" "}
        <Link href="/privasi" className="underline">Kebijakan Privasi</Link>.
      </p>
    </div>
  );
}
