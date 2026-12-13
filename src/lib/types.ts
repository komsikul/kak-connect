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
