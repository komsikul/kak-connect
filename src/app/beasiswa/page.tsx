import type { Metadata } from "next";
import { CalendarClock, ExternalLink, GraduationCap, ShieldAlert, Wallet } from "lucide-react";
import { getServerSupabase } from "@/lib/supabase/server";
import { SUPABASE_URL } from "@/lib/config";
import { NotConfigured } from "@/components/NotConfigured";
import { SiteFooter } from "@/components/SiteFooter";
import { formatDateId, groupByYear, safeImageUrl, scholarshipStatus, todayJakarta } from "@/lib/kegiatan";
import type { Scholarship } from "@/lib/types";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Info Beasiswa",
  description: "Papan info beasiswa yang dikurasi pengurus Komunitas Akselerasi Kuliah, dikelompokkan per tahun.",
};

const STATUS = {
  dibuka: { label: "Dibuka", cls: "bg-success/15 text-success" },
  segera: { label: "Segera dibuka", cls: "bg-accent-soft text-accent" },
  ditutup: { label: "Ditutup", cls: "bg-surface-3 text-muted" },
  tanpa_tenggat: { label: "Cek tautan resmi", cls: "bg-surface-3 text-muted" },
} as const;

export default async function BeasiswaPage() {
  const supabase = await getServerSupabase();
  if (!supabase) return <main className="px-4 py-10"><NotConfigured feature="Info beasiswa" /></main>;
  const { data, error } = await supabase.from("scholarships").select("*").eq("is_published", true)
    .order("deadline", { ascending: false, nullsFirst: false });
  const list = (data as Scholarship[]) ?? [];
  const today = todayJakarta();
  const years = groupByYear(list, (s) => s.deadline ?? s.open_date);

  return (
    <main className="pb-safe">
      <div className="mx-auto max-w-5xl px-4 py-8">
        <p className="text-sm text-accent">Beasiswa</p>
        <h1 className="mt-1 text-3xl font-extrabold">Info Beasiswa</h1>
        <p className="mt-2 max-w-2xl text-muted">Dikurasi pengurus KAK dan dikelompokkan per tahun. Selalu cek ulang syarat dan tenggat di tautan resmi penyelenggara.</p>
        <p className="mt-4 flex items-start gap-2 rounded-xl border border-line bg-surface p-3 text-sm text-muted">
          <ShieldAlert size={16} className="mt-0.5 shrink-0 text-accent" aria-hidden />
          KAK tidak pernah meminta dokumen pendaftaran (KTP, KTM, transkrip, dll.) lewat situs ini. Kirim berkas hanya melalui situs resmi penyelenggara.
        </p>

        {error && <p className="mt-8 text-danger">Gagal memuat info beasiswa. Coba muat ulang halaman.</p>}
        {!error && list.length === 0 && <div className="mt-8 rounded-2xl border border-dashed border-line p-10 text-center text-muted">Belum ada info beasiswa.</div>}

        {years.map(({ year, items }) => (
          <section key={year} className="mt-10" aria-labelledby={`b-${year}`}>
            <h2 id={`b-${year}`} className="text-xl font-bold">{year}</h2>
            <ul className="mt-4 space-y-4">
              {items.map((s) => {
                const st = STATUS[scholarshipStatus(s, today)];
                const poster = safeImageUrl(s.poster_url, SUPABASE_URL);
                return (
                  <li key={s.id} className="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-5 sm:flex-row">
                    {poster && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={poster} alt={`Poster ${s.title}`} loading="lazy" className="w-full rounded-xl border border-line sm:w-40" />
                    )}
                    <div className="min-w-0 flex-1">
                      <span className={cn("rounded-full px-2 py-0.5 text-xs font-medium", st.cls)}>{st.label}</span>
                      <h3 className="mt-2 font-semibold leading-snug">{s.title}</h3>
                      <p className="text-sm text-muted">{s.provider}</p>
                      <dl className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm">
                        {s.levels && <div className="flex items-center gap-1.5"><GraduationCap size={15} className="text-accent" aria-hidden /><dt className="sr-only">Jenjang</dt><dd>{s.levels}</dd></div>}
                        {s.funding && <div className="flex items-center gap-1.5"><Wallet size={15} className="text-accent" aria-hidden /><dt className="sr-only">Pendanaan</dt><dd>{s.funding}</dd></div>}
                        {s.deadline && <div className="flex items-center gap-1.5"><CalendarClock size={15} className="text-accent" aria-hidden /><dt className="sr-only">Tenggat</dt>
                          <dd>{s.open_date ? `${formatDateId(s.open_date, false)} – ` : "Tenggat "}{formatDateId(s.deadline, false)}</dd></div>}
                      </dl>
                      {s.summary && <p className="mt-3 text-sm leading-relaxed">{s.summary}</p>}
                      {s.official_url && (
                        <a href={s.official_url} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex items-center gap-1 text-sm font-medium text-accent hover:underline">
                          Tautan resmi <ExternalLink size={14} aria-hidden />
                        </a>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
      <SiteFooter />
    </main>
  );
}
