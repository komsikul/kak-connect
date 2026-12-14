import Link from "next/link";
import { getServerSupabase } from "@/lib/supabase/server";
import { AnnouncementCard } from "./AnnouncementCard";
import type { Announcement } from "@/lib/types";

/** Tiga pengumuman resmi terbaru di beranda. Tidak tampil bila belum ada. */
export async function LatestAnnouncements() {
  const supabase = await getServerSupabase();
  if (!supabase) return null;
  const { data } = await supabase.from("announcements").select("*").eq("is_published", true)
    .order("is_pinned", { ascending: false }).order("created_at", { ascending: false }).limit(3);
  const list = (data as Announcement[]) ?? [];
  if (list.length === 0) return null;
  return (
    <section className="mx-auto max-w-7xl px-4 pt-10" aria-labelledby="pengumuman">
      <div className="flex items-end justify-between gap-3">
        <h2 id="pengumuman" className="text-2xl font-bold">Pengumuman</h2>
        <Link href="/komunitas" className="text-sm text-accent hover:underline">Semua →</Link>
      </div>
      <div className="mt-4 grid gap-4 md:grid-cols-3">
        {list.map((a) => <AnnouncementCard key={a.id} a={a} compact />)}
      </div>
    </section>
  );
}
