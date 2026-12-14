import type { EvidenceLevel, KakEvent, Scholarship } from "./types";

export const EVIDENCE: Record<EvidenceLevel, { label: string; hint: string; tone: "ok" | "info" | "muted" }> = {
  terdokumentasi: { label: "Terdokumentasi", hint: "Ada flyer, foto, tangkapan layar, atau rekaman.", tone: "ok" },
  jejak_publikasi: { label: "Jejak publikasi", hint: "Ada jejak publikasi (mis. unggahan Instagram).", tone: "info" },
  belum_terdokumentasi: { label: "Belum terdokumentasi", hint: "Tercatat, tetapi bukti belum dihimpun.", tone: "muted" },
};

export const KIND_LABEL: Record<KakEvent["kind"], string> = {
  webinar: "Webinar", meeting: "Pertemuan", bootcamp: "Bootcamp", kelas: "Kelas", lainnya: "Kegiatan",
};

const BULAN = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];
const HARI = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];

/** "2026-04-05" → "Minggu, 5 April 2026" (tanpa pergeseran zona waktu). */
export function formatDateId(isoDate: string, withDay = true): string {
  const [y, m, d] = isoDate.slice(0, 10).split("-").map(Number);
  if (!y || !m || !d) return isoDate;
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return `${withDay ? HARI[dow] + ", " : ""}${d} ${BULAN[m - 1]} ${y}`;
}

export function eventTitle(e: Pick<KakEvent, "kind" | "number" | "title">): string {
  return e.number ? `${KIND_LABEL[e.kind]} #${e.number}: ${e.title}` : e.title;
}

export function groupByYear<T>(items: T[], dateOf: (t: T) => string | null): Array<{ year: string; items: T[] }> {
  const map = new Map<string, T[]>();
  for (const it of items) {
    const y = (dateOf(it) ?? "").slice(0, 4) || "Tanpa tanggal";
    if (!map.has(y)) map.set(y, []);
    map.get(y)!.push(it);
  }
  return [...map.entries()].sort((a, b) => (/^\d/.test(b[0]) ? 1 : 0) - (/^\d/.test(a[0]) ? 1 : 0) || b[0].localeCompare(a[0])).map(([year, list]) => ({ year, items: list }));
}

/** Status beasiswa dibanding tanggal hari ini (format YYYY-MM-DD, zona WIB dianggap cukup). */
export function scholarshipStatus(s: Pick<Scholarship, "open_date" | "deadline">, today: string): "segera" | "dibuka" | "ditutup" | "tanpa_tenggat" {
  if (s.open_date && today < s.open_date) return "segera";
  if (!s.deadline) return "tanpa_tenggat";
  return today > s.deadline ? "ditutup" : "dibuka";
}

export function todayJakarta(now = new Date()): string {
  return new Date(now.getTime() + 7 * 3600 * 1000).toISOString().slice(0, 10);
}

/** Hanya izinkan gambar dari folder statis situs atau Storage Supabase proyek ini. */
export function safeImageUrl(url: string | null | undefined, supabaseUrl: string): string | null {
  if (!url) return null;
  if (/^\/[a-z0-9/_.-]+$/i.test(url) && !url.includes("..")) return url;
  if (supabaseUrl && url.startsWith(`${supabaseUrl}/storage/v1/object/public/media/`)) return url;
  return null;
}
