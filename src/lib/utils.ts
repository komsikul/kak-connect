import { SUPABASE_URL } from "@/lib/config";

export function cn(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(" ");
}

/** Inisial untuk avatar cadangan, mis. "Ateng Sulaeman" → "AS". */
export function initials(name: string | null | undefined): string {
  const words = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  const first = Array.from(words[0])[0] ?? "";
  const last = words.length > 1 ? Array.from(words[words.length - 1])[0] ?? "" : "";
  return (first + last).toUpperCase();
}

/** Warna latar avatar inisial yang stabil per pengguna. */
export function avatarHue(seed: string): number {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return h % 360;
}

/**
 * Mengubah nilai avatar dari view profile_public menjadi URL.
 * Mode 'google' sudah berupa URL https; mode 'upload' berupa path storage.
 */
export function resolveAvatar(avatar: string | null | undefined, mode?: string | null): string | null {
  if (!avatar) return null;
  if (mode === "upload") {
    if (!SUPABASE_URL) return null;
    return `${SUPABASE_URL}/storage/v1/object/public/avatars/${avatar.split("/").map(encodeURIComponent).join("/")}`;
  }
  return /^https:\/\//.test(avatar) ? avatar : null;
}

/** Mendeteksi browser bawaan aplikasi (Instagram, Facebook, TikTok, dll). */
export function detectInAppBrowser(ua: string): { inApp: boolean; app: string | null; android: boolean; ios: boolean } {
  const android = /Android/i.test(ua);
  const ios = /iPhone|iPad|iPod/i.test(ua);
  const apps: Array<[RegExp, string]> = [
    [/Instagram/i, "Instagram"],
    [/FBAN|FBAV|FB_IAB/i, "Facebook"],
    [/musical_ly|BytedanceWebview|TikTok/i, "TikTok"],
    [/Line\//i, "LINE"],
    [/Twitter/i, "X/Twitter"],
  ];
  const hit = apps.find(([re]) => re.test(ua));
  return { inApp: Boolean(hit), app: hit ? hit[1] : null, android, ios };
}

/** Tautan untuk membuka halaman yang sama di Chrome (Android). */
export function chromeIntentUrl(href: string): string {
  const u = new URL(href);
  return `intent://${u.host}${u.pathname}${u.search}#Intent;scheme=${u.protocol.replace(":", "")};package=com.android.chrome;end`;
}

const rtf = new Intl.RelativeTimeFormat("id-ID", { numeric: "auto" });

export function timeAgo(iso: string, now = Date.now()): string {
  const diff = (new Date(iso).getTime() - now) / 1000;
  const abs = Math.abs(diff);
  if (abs < 45) return "baru saja";
  if (abs < 3600) return rtf.format(Math.round(diff / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), "hour");
  if (abs < 86400 * 7) return rtf.format(Math.round(diff / 86400), "day");
  return new Date(iso).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
}

export function clockTime(iso: string): string {
  return new Date(iso).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
}

export function dayLabel(iso: string, now = new Date()): string {
  const d = new Date(iso);
  const sameDay = (a: Date, b: Date) => a.toDateString() === b.toDateString();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (sameDay(d, now)) return "Hari ini";
  if (sameDay(d, yesterday)) return "Kemarin";
  return d.toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
}

/** Pesan galat yang ramah untuk pengguna. */
export function friendlyError(err: unknown): string {
  const msg = typeof err === "object" && err && "message" in err ? String((err as { message: unknown }).message) : String(err);
  if (/row-level security|permission denied|Tidak diizinkan|42501/i.test(msg)) return "Kamu tidak punya izin untuk tindakan ini.";
  if (/Failed to fetch|NetworkError|network/i.test(msg)) return "Koneksi terputus. Periksa internet lalu coba lagi.";
  if (/JWT|session/i.test(msg)) return "Sesi berakhir. Silakan masuk lagi.";
  if (/duplicate key|unique/i.test(msg)) return "Data ini sudah ada.";
  if (/check constraint/i.test(msg)) return "Isian tidak sesuai ketentuan (cek panjang teks).";
  // Pesan dari fungsi database kita sudah berbahasa Indonesia.
  return msg.length < 160 ? msg : "Terjadi kesalahan. Coba lagi.";
}

/** Peringatan bila pengguna tampak menempelkan data sensitif. */
export function looksSensitive(text: string): boolean {
  return (
    /\b\d{16}\b/.test(text) || // NIK
    /(\+62|\b08)\d{8,12}\b/.test(text) || // nomor HP
    /\b(password|kata ?sandi|pin atm|cvv)\b/i.test(text)
  );
}

export const ROLE_LABELS: Record<string, string> = {
  member: "Anggota Resmi",
  mentor: "Mentor",
  moderator: "Moderator",
  pengurus: "Pengurus",
  admin_it: "Admin IT",
  superadmin: "Superadmin",
};
