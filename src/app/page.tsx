import Link from "next/link";
import { ArrowRight, Award, BookOpenCheck, GraduationCap, HeartHandshake, MessageCircle, MessagesSquare, Users } from "lucide-react";
import { Logo } from "@/components/Logo";
import { SiteFooter } from "@/components/SiteFooter";
import { CommunityStats } from "@/components/CommunityStats";
import { LatestAnnouncements } from "@/components/LatestAnnouncements";
import { KAK } from "@/content/kak";

const FEATURES = [
  { icon: MessageCircle, title: "Live chat", text: "Ngobrol langsung dengan mahasiswa lintas kampus di kanal yang tertata.", href: "/chat", status: "Tersedia" },
  { icon: MessagesSquare, title: "Forum akademik", text: "Tanya skripsi, penelitian, beasiswa, teknologi, dan karier. Jawaban terbaik ditandai sebagai solusi.", href: "/forum", status: "Tersedia" },
  { icon: GraduationCap, title: "Info beasiswa", text: "Informasi bersumber resmi dan bertanggal, dikelompokkan per tahun. Tanpa unggah berkas pribadi.", href: "/beasiswa", status: "Tersedia" },
  { icon: HeartHandshake, title: "Program & kegiatan", text: "Program KAK dan arsip webinar lengkap dengan narasumber serta bukti dokumentasi.", href: "/kegiatan", status: "Tersedia" },
  { icon: Users, title: "Mentoring & polling", text: "Minta dihubungkan dengan mentor, ikut polling tema kegiatan, dan baca pengumuman resmi.", href: "/komunitas", status: "Baru" },
  { icon: Award, title: "Sertifikat digital", text: "Ambil sertifikat webinar dengan kode hadir. Setiap sertifikat punya QR untuk cek keaslian.", href: "/sertifikat", status: "Baru" },
];

export default function HomePage() {
  return (
    <main className="pb-safe">
      <section className="relative overflow-hidden">
        <div aria-hidden className="pointer-events-none absolute -top-32 right-[-10%] h-[420px] w-[420px] rounded-full bg-accent/15 blur-3xl" />
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 py-14 md:grid-cols-[1.2fr_1fr] md:py-20">
          <div className="fade-up">
            <p className="inline-flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1 text-xs text-muted">
              <span className="h-1.5 w-1.5 rounded-full bg-accent" /> Gratis untuk mahasiswa · Lintas kampus
            </p>
            <h1 className="mt-5 text-4xl font-extrabold leading-tight tracking-tight sm:text-5xl">
              Belajar, Bertumbuh, <span className="text-accent">Lulus.</span>
            </h1>
            <p className="mt-4 max-w-xl text-lg text-muted">{KAK.summary}</p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/chat" className="inline-flex h-12 items-center gap-2 rounded-xl bg-accent px-6 font-semibold text-accent-fg hover:bg-accent-strong">
                Gabung diskusi <ArrowRight size={18} />
              </Link>
              <Link href="/forum" className="inline-flex h-12 items-center gap-2 rounded-xl border border-line bg-surface px-6 font-semibold hover:bg-surface-2">
                Jelajahi forum
              </Link>
            </div>
            <p className="mt-4 text-sm text-muted">Membaca kanal publik dan forum tidak perlu akun. Untuk menulis, cukup masuk dengan Google atau kode email.</p>
          </div>
          <div className="flex justify-center md:justify-end">
            <Logo size={260} className="rounded-[2rem] shadow-2xl shadow-black/30" />
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4">
        <CommunityStats />
      </section>

      <LatestAnnouncements />

      <section className="mx-auto max-w-7xl px-4 py-14" aria-labelledby="fitur">
        <h2 id="fitur" className="text-2xl font-bold">Apa yang ada di KAK Connect</h2>
        <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(({ icon: Icon, title, text, href, status }) => {
            const body = (
              <>
                <div className="flex items-center justify-between">
                  <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-accent-soft text-accent"><Icon size={20} /></span>
                  <span className={`rounded-full px-2 py-0.5 text-[11px] ${href ? "bg-success/15 text-success" : "bg-surface-3 text-muted"}`}>{status}</span>
                </div>
                <h3 className="mt-4 font-semibold">{title}</h3>
                <p className="mt-1 text-sm text-muted">{text}</p>
              </>
            );
            return href ? (
              <Link key={title} href={href} className="rounded-2xl border border-line bg-surface p-5 transition hover:-translate-y-0.5 hover:border-accent/50">{body}</Link>
            ) : (
              <div key={title} className="rounded-2xl border border-line bg-surface p-5 opacity-80">{body}</div>
            );
          })}
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4">
        <div className="grid gap-6 rounded-3xl border border-line bg-surface p-6 md:grid-cols-3 md:p-10">
          <div className="md:col-span-2">
            <h2 className="text-2xl font-bold">Filosofi kami</h2>
            <blockquote className="mt-3 border-l-4 border-accent pl-4 text-lg italic">“{KAK.philosophy}”</blockquote>
            <p className="mt-4 text-muted">{KAK.acceleration}</p>
          </div>
          <ul className="space-y-3 text-sm">
            <li className="flex gap-3"><Users className="mt-0.5 shrink-0 text-accent" size={18} /> Pengurus dan mentor manusia adalah penggerak utama.</li>
            <li className="flex gap-3"><BookOpenCheck className="mt-0.5 shrink-0 text-accent" size={18} /> Informasi beasiswa selalu bersumber resmi dan bertanggal.</li>
            <li className="flex gap-3"><HeartHandshake className="mt-0.5 shrink-0 text-accent" size={18} /> Layanan inti gratis, tanpa iklan dan tanpa menjual data.</li>
          </ul>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-14 text-center">
        <p className="text-muted">Ikuti kegiatan terbaru KAK di Instagram</p>
        <a href={KAK.instagram.url} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-xl font-bold text-accent hover:underline">{KAK.instagram.handle}</a>
      </section>
      <SiteFooter />
    </main>
  );
}
