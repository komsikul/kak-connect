import type { Metadata } from "next";
import Link from "next/link";
import { Award, CalendarCheck, HeartHandshake, Sparkles } from "lucide-react";
import { getServerSupabase } from "@/lib/supabase/server";
import { AnnouncementCard } from "@/components/AnnouncementCard";
import { PollList } from "@/components/PollList";
import { SiteFooter } from "@/components/SiteFooter";
import type { Announcement } from "@/lib/types";

export const metadata: Metadata = {
  title: "Komunitas",
  description: "Pengumuman resmi, polling, permintaan mentoring, dan sertifikat kegiatan Komunitas Akselerasi Kuliah.",
};

const LINKS = [
  { href: "/mentoring", icon: HeartHandshake, title: "Minta mentoring", text: "Ceritakan kebutuhanmu, pengurus akan menghubungkan dengan mentor yang sesuai." },
  { href: "/kegiatan", icon: CalendarCheck, title: "Kegiatan", text: "Tandai “Saya ikut” untuk acara yang akan datang dan lihat arsip webinar." },
  { href: "/sertifikat", icon: Award, title: "Sertifikat saya", text: "Unduh ulang sertifikat atau periksa keaslian sertifikat KAK." },
  { href: "/chat", icon: Sparkles, title: "Ajukan pertanyaan", text: "Di kanal tertentu, tombol “Ajukan Pertanyaan” memberi satu jawaban awal dari AI." },
];

export default async function KomunitasPage() {
  const supabase = await getServerSupabase();
  const { data } = supabase
    ? await supabase.from("announcements").select("*").eq("is_published", true)
        .order("is_pinned", { ascending: false }).order("created_at", { ascending: false }).limit(20)
    : { data: [] };
  const list = (data as Announcement[]) ?? [];
  return (
    <main className="pb-safe">
      <div className="mx-auto max-w-5xl px-4 py-8">
        <h1 className="text-3xl font-extrabold">Komunitas</h1>
        <p className="mt-1 text-muted">Kabar resmi, suara anggota, dan bantuan dari sesama.</p>

        <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {LINKS.map(({ href, icon: Icon, title, text }) => (
            <Link key={href} href={href} className="rounded-2xl border border-line bg-surface p-4 transition hover:border-accent/50">
              <Icon size={20} className="text-accent" />
              <p className="mt-2 font-semibold">{title}</p>
              <p className="mt-1 text-xs text-muted">{text}</p>
            </Link>
          ))}
        </div>

        <section className="mt-10" aria-labelledby="pengumuman">
          <h2 id="pengumuman" className="text-xl font-bold">Pengumuman resmi</h2>
          {list.length === 0 ? (
            <p className="mt-3 rounded-2xl border border-dashed border-line p-6 text-center text-sm text-muted">Belum ada pengumuman.</p>
          ) : (
            <div className="mt-3 space-y-3">{list.map((a) => <AnnouncementCard key={a.id} a={a} />)}</div>
          )}
        </section>

        <section className="mt-10" aria-labelledby="polling">
          <h2 id="polling" className="text-xl font-bold">Polling</h2>
          <p className="mt-1 text-sm text-muted">Bantu pengurus menentukan tema dan jadwal kegiatan berikutnya.</p>
          <div className="mt-3"><PollList /></div>
        </section>
      </div>
      <SiteFooter />
    </main>
  );
}
