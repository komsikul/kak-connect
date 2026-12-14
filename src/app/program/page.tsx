import type { Metadata } from "next";
import Link from "next/link";
import { BookOpen, Briefcase, Compass, Info, Users } from "lucide-react";
import { getServerSupabase } from "@/lib/supabase/server";
import { NotConfigured } from "@/components/NotConfigured";
import { SiteFooter } from "@/components/SiteFooter";
import type { Program } from "@/lib/types";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Program",
  description: "Program Komunitas Akselerasi Kuliah: webinar, mentoring spesialis, info beasiswa, magang, dan lainnya.",
};

const CAT = {
  akademik: { label: "Akademik", icon: BookOpen },
  mentoring: { label: "Mentoring", icon: Users },
  informasi: { label: "Informasi", icon: Info },
  pengembangan: { label: "Pengembangan diri", icon: Compass },
  kewirausahaan: { label: "Kewirausahaan", icon: Briefcase },
} as const;

const STATUS = {
  aktif: { label: "Berjalan", cls: "bg-success/15 text-success" },
  direncanakan: { label: "Direncanakan", cls: "bg-accent-soft text-accent" },
  selesai: { label: "Selesai", cls: "bg-surface-3 text-muted" },
} as const;

export default async function ProgramPage() {
  const supabase = await getServerSupabase();
  if (!supabase) return <main className="px-4 py-10"><NotConfigured feature="Program" /></main>;
  const { data, error } = await supabase.from("programs").select("*").eq("is_published", true).order("sort_order");
  const programs = (data as Program[]) ?? [];

  return (
    <main className="pb-safe">
      <div className="mx-auto max-w-5xl px-4 py-8">
        <p className="text-sm text-accent">Program</p>
        <h1 className="mt-1 text-3xl font-extrabold">Program KAK</h1>
        <p className="mt-2 max-w-2xl text-muted">Program yang berjalan dan yang sedang disiapkan. Info pendaftaran diumumkan di grup anggota, Instagram, dan kanal chat.</p>
        {error && <p className="mt-8 text-danger">Gagal memuat program. Coba muat ulang halaman.</p>}
        <ul className="mt-8 grid gap-4 sm:grid-cols-2">
          {programs.map((p) => {
            const c = CAT[p.category];
            const s = STATUS[p.status];
            return (
              <li key={p.id} className="flex gap-4 rounded-2xl border border-line bg-surface p-5">
                <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent" aria-hidden><c.icon size={20} /></span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="text-muted">{c.label}</span>
                    <span className={cn("rounded-full px-2 py-0.5 font-medium", s.cls)}>{s.label}</span>
                  </div>
                  <h2 className="mt-1 font-semibold">{p.name}</h2>
                  <p className="mt-1 text-sm text-muted">{p.summary}</p>
                  {p.status_note && <p className="mt-2 text-xs text-muted">{p.status_note}</p>}
                </div>
              </li>
            );
          })}
        </ul>
        <div className="mt-10 flex flex-wrap gap-3">
          <Link href="/kegiatan" className="inline-flex h-11 items-center rounded-xl border border-line bg-surface px-4 text-sm font-medium hover:bg-surface-2">Lihat arsip kegiatan</Link>
          <Link href="/beasiswa" className="inline-flex h-11 items-center rounded-xl border border-line bg-surface px-4 text-sm font-medium hover:bg-surface-2">Info beasiswa</Link>
        </div>
      </div>
      <SiteFooter />
    </main>
  );
}
