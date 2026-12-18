// Tipe & konstanta fitur Kelas. Kolom dipilih eksplisit karena sebagian kolom tidak publik.
export const CLASS_PUBLIC_COLS =
  "id, slug, title, subtitle, description, organizer, location, start_date, end_date, cover_url, enrollment_open, cert_enabled, is_published, created_at";
export const CLASS_ADMIN_COLS = `${CLASS_PUBLIC_COLS}, cert_signers, cert_template_url, report_code`;
export const SESSION_PUBLIC_COLS = "id, class_id, number, title, session_date, time_label, summary, photos, is_published";
export const SESSION_ADMIN_COLS = `${SESSION_PUBLIC_COLS}, report, report_code`;
export const MATERIAL_COLS = "id, class_id, session_id, title, kind, file_name, file_size, created_at";

export type KelasClass = {
  id: string; slug: string; title: string; subtitle: string | null; description: string | null;
  organizer: string | null; location: string | null; start_date: string | null; end_date: string | null;
  cover_url: string | null; enrollment_open: boolean; cert_enabled: boolean; is_published: boolean; created_at: string;
  cert_signers?: Array<{ name: string; title: string }>; cert_template_url?: string | null; report_code?: string;
};
export type KelasSession = {
  id: string; class_id: string; number: number; title: string; session_date: string | null; time_label: string | null;
  summary: string | null; photos: string[]; is_published: boolean; report?: string | null; report_code?: string;
};
export type KelasMaterial = {
  id: string; class_id: string; session_id: string | null; title: string; kind: "materi" | "modul" | "templat" | "lainnya";
  file_name: string; file_size: number | null; created_at: string;
};
export type KelasComment = {
  id: string; class_id: string; session_id: string | null; parent_id: string | null; user_id: string | null;
  stars: number | null; body: string; is_hidden: boolean; created_at: string; edited_at: string | null;
};
export type KelasWork = {
  id: string; class_id: string; user_id: string | null; title: string; description: string | null;
  image_url: string | null; link_url: string | null; is_hidden: boolean; created_at: string;
};
export type KelasProgress = { member: boolean; total: number; attended: number; attended_ids: string[]; certificate: string | null };
export type RatingRow = { session_id: string | null; avg_stars: number | string | null; reviews: number };

export const MATERIAL_KIND: Record<KelasMaterial["kind"], string> = {
  materi: "Materi", modul: "Modul", templat: "Templat", lainnya: "Lainnya",
};

export function formatSize(bytes: number | null): string {
  if (!bytes) return "";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1).replace(".", ",")} MB`;
}

export function fmtStars(avg: number | string | null | undefined): string {
  const n = Number(avg);
  return Number.isFinite(n) && n > 0 ? n.toFixed(1).replace(".", ",") : "–";
}

/** Nama file aman untuk path Storage: huruf/angka/titik/strip saja. */
export function safeFileName(name: string): string {
  const dot = name.lastIndexOf(".");
  const ext = dot > 0 ? name.slice(dot + 1).toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 6) : "";
  const base = (dot > 0 ? name.slice(0, dot) : name)
    .normalize("NFKD").replace(/[^\w\s-]/g, "").trim().replace(/\s+/g, "-").toLowerCase().slice(0, 60) || "berkas";
  return ext ? `${base}.${ext}` : base;
}

export const ALLOWED_MATERIAL_TYPES = [
  "application/pdf", "application/msword", "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-powerpoint", "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/vnd.ms-excel", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "image/png", "image/jpeg", "application/zip", "text/plain",
];
