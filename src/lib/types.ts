export type Room = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  access: "public" | "member" | "pengurus";
  guest_readable: boolean;
  is_active: boolean;
  ai_enabled: boolean;
  sort_order: number;
};

export type Message = {
  id: string;
  room_id: string;
  user_id: string | null;
  content: string | null;
  reply_to_id: string | null;
  created_at: string;
  edited_at: string | null;
  deleted_at: string | null;
  // status lokal untuk pesan yang sedang/ gagal dikirim
  _status?: "sending" | "failed";
};

export type Reaction = { id: string; message_id: string; user_id: string; emoji: string };

export type PublicProfile = {
  id: string;
  display_name: string;
  avatar: string | null;
  avatar_mode: string;
  bio: string | null;
  created_at: string;
};

export type ForumCategory = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  parent_id: string | null;
  sort_order: number;
};

export type ForumTopic = {
  id: string;
  category_id: string;
  user_id: string | null;
  title: string;
  body: string;
  is_pinned: boolean;
  is_locked: boolean;
  solution_reply_id: string | null;
  reply_count: number;
  last_activity_at: string;
  created_at: string;
  edited_at: string | null;
  deleted_at: string | null;
};

export type ForumReply = {
  id: string;
  topic_id: string;
  parent_reply_id: string | null;
  user_id: string | null;
  body: string;
  created_at: string;
  edited_at: string | null;
  deleted_at: string | null;
};

export const REACTIONS = ["👍", "❤️", "😂", "🙏", "🎉", "💡"] as const;

export const REPORT_REASONS: Array<{ value: string; label: string }> = [
  { value: "spam", label: "Spam atau promosi" },
  { value: "pelecehan", label: "Pelecehan atau kebencian" },
  { value: "data_pribadi", label: "Membagikan data pribadi" },
  { value: "tidak_pantas", label: "Konten tidak pantas" },
  { value: "lainnya", label: "Lainnya" },
];

// ---------- Tahap 2 ----------
export type EvidenceLevel = "terdokumentasi" | "jejak_publikasi" | "belum_terdokumentasi";
export type Speaker = { name: string; role?: string; affiliation?: string };

export type KakEvent = {
  id: string;
  slug: string;
  kind: "webinar" | "meeting" | "bootcamp" | "kelas" | "lainnya";
  number: number | null;
  title: string;
  subtitle: string | null;
  event_date: string;
  time_label: string | null;
  mode: "online" | "offline" | "hybrid";
  description: string | null;
  speakers: Speaker[];
  evidence: EvidenceLevel;
  flyer_url: string | null;
  gallery: string[];
  evidence_note: string | null;
  is_published: boolean;
};

export type Program = {
  id: string;
  slug: string;
  name: string;
  summary: string;
  category: "akademik" | "mentoring" | "informasi" | "pengembangan" | "kewirausahaan";
  status: "aktif" | "direncanakan" | "selesai";
  status_note: string | null;
  sort_order: number;
  is_published: boolean;
};

export type Scholarship = {
  id: string;
  title: string;
  provider: string;
  levels: string | null;
  funding: string | null;
  open_date: string | null;
  deadline: string | null;
  official_url: string | null;
  summary: string | null;
  poster_url: string | null;
  is_published: boolean;
};
