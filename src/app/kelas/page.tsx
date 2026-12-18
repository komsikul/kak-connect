import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays, GraduationCap, MapPin } from "lucide-react";
import { getServerSupabase } from "@/lib/supabase/server";
import { SUPABASE_URL } from "@/lib/config";
import { SiteFooter } from "@/components/SiteFooter";
import { NotConfigured } from "@/components/NotConfigured";
import { formatDateId, safeImageUrl } from "@/lib/kegiatan";
import { CLASS_PUBLIC_COLS, type KelasClass } from "@/lib/kelas";

export const metadata: Metadata = {
  title: "Kelas",
  description: "Kelas belajar berseri Komunitas Akselerasi Kuliah: materi, ulasan peserta, karya, dan sertifikat.",
};

export default async function KelasList() {
  const supabase = await getServerSupabase();
  if (!supabase) return <main className="px-4 py-10"><NotConfigured feature="Kelas" /></main>;
  const { data } = await supabase.from("classes").select(CLASS_PUBLIC_COLS).eq("is_published", true)
    .order("start_date", { ascending: false, nullsFirst: false });
  const list = (data as KelasClass[] | null) ?? [];
  return (
    <main className="pb-safe">
      <div className="mx-auto max-w-5xl px-4 py-8">
        <h1 className="text-3xl font-extrabold">Kelas</h1>
        <p className="mt-1 text-muted">Program belajar berseri: setiap pertemuan lengkap dengan materi, dokumentasi, ulasan peserta, dan laporan.</p>
        {list.length === 0 ? (
          <p className="mt-8 rounded-2xl border border-dashed border-line p-8 text-center text-sm text-muted">Belum ada kelas.</p>
        ) : (
          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            {list.map((c) => {
              const cover = safeImageUrl(c.cover_url, SUPABASE_URL);
              return (
                <Link key={c.id} href={`/kelas/${c.slug}`} className="overflow-hidden rounded-2xl border border-line bg-surface transition hover:border-accent/50">
                  {cover ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={cover} alt="" className="aspect-[16/9] w-full object-cover" />
                  ) : (
                    <div className="flex aspect-[16/9] items-center justify-center bg-accent-soft"><GraduationCap size={40} className="text-accent" /></div>
                  )}
                  <div className="p-4">
                    <p className="font-bold">{c.title}</p>
                    {c.subtitle && <p className="mt-1 line-clamp-2 text-sm text-muted">{c.subtitle}</p>}
                    <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
                      {c.start_date && <span className="inline-flex items-center gap-1"><CalendarDays size={13} /> {formatDateId(c.start_date, false)}{c.end_date ? ` – ${formatDateId(c.end_date, false)}` : ""}</span>}
                      {c.location && <span className="inline-flex items-center gap-1"><MapPin size={13} /> {c.location}</span>}
                    </p>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </div>
      <SiteFooter />
    </main>
  );
}
