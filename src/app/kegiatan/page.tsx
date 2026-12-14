import type { Metadata } from "next";
import Link from "next/link";
import { CalendarDays, Users } from "lucide-react";
import { getServerSupabase } from "@/lib/supabase/server";
import { SUPABASE_URL } from "@/lib/config";
import { NotConfigured } from "@/components/NotConfigured";
import { SiteFooter } from "@/components/SiteFooter";
import { EvidenceBadge } from "@/components/EvidenceBadge";
import { EVIDENCE, eventTitle, formatDateId, groupByYear, safeImageUrl, todayJakarta } from "@/lib/kegiatan";
import type { KakEvent } from "@/lib/types";

export const metadata: Metadata = {
  title: "Arsip Kegiatan",
  description: "Arsip webinar dan kegiatan Komunitas Akselerasi Kuliah, lengkap dengan narasumber dan bukti dokumentasi.",
};

export default async function KegiatanPage() {
  const supabase = await getServerSupabase();
  if (!supabase) return <main className="px-4 py-10"><NotConfigured feature="Arsip kegiatan" /></main>;
  const today = todayJakarta();
  const { data, error } = await supabase.from("events").select("*").eq("is_published", true).order("event_date", { ascending: false });
  const events = (data as KakEvent[]) ?? [];
  const years = groupByYear(events, (e) => e.event_date);

  return (
    <main className="pb-safe">
      <div className="mx-auto max-w-6xl px-4 py-8">
        <p className="text-sm text-accent">Kegiatan</p>
        <h1 className="mt-1 text-3xl font-extrabold">Arsip Kegiatan KAK</h1>
        <p className="mt-2 max-w-2xl text-muted">Webinar dan kegiatan yang pernah diadakan. Setiap kegiatan diberi label bukti agar jelas mana yang terdokumentasi.</p>
        <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted" aria-label="Arti label bukti">
          {(Object.keys(EVIDENCE) as Array<keyof typeof EVIDENCE>).map((k) => (
            <li key={k} className="flex items-center gap-2"><EvidenceBadge level={k} /> {EVIDENCE[k].hint}</li>
          ))}
        </ul>

        {error && <p className="mt-8 text-danger">Gagal memuat arsip. Coba muat ulang halaman.</p>}
        {!error && events.length === 0 && (
          <div className="mt-8 rounded-2xl border border-dashed border-line p-10 text-center text-muted">Belum ada kegiatan yang diarsipkan.</div>
        )}

        {years.map(({ year, items }) => (
          <section key={year} className="mt-10" aria-labelledby={`th-${year}`}>
            <h2 id={`th-${year}`} className="text-xl font-bold">{year}</h2>
            <ul className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {items.map((e) => {
                const flyer = safeImageUrl(e.flyer_url, SUPABASE_URL);
                return (
                  <li key={e.id}>
                    <Link href={`/kegiatan/${e.slug}`} className="group flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-surface transition hover:border-accent/50">
                      <div className="aspect-[4/5] overflow-hidden bg-surface-2">
                        {flyer ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={flyer} alt={`Flyer ${eventTitle(e)}`} loading="lazy" className="h-full w-full object-cover transition group-hover:scale-[1.02]" />
                        ) : (
                          <div className="flex h-full items-center justify-center text-sm text-muted">Belum ada flyer</div>
                        )}
                      </div>
                      <div className="flex flex-1 flex-col gap-2 p-4">
                        <div className="flex flex-wrap items-center gap-2">
                          {e.event_date >= today
                            ? <span className="rounded-full bg-accent px-2 py-0.5 text-[11px] font-semibold text-accent-fg">Akan datang</span>
                            : <EvidenceBadge level={e.evidence} />}
                          {e.cert_enabled && <span className="rounded-full border border-line px-2 py-0.5 text-[11px] text-muted">Sertifikat</span>}
                        </div>
                        <h3 className="font-semibold leading-snug">{eventTitle(e)}</h3>
                        {e.subtitle && <p className="text-sm text-muted">{e.subtitle}</p>}
                        <div className="mt-auto space-y-1 pt-2 text-xs text-muted">
                          <p className="flex items-center gap-1.5"><CalendarDays size={13} aria-hidden /> {formatDateId(e.event_date)}</p>
                          {e.speakers.length > 0 && (
                            <p className="flex items-start gap-1.5"><Users size={13} aria-hidden className="mt-0.5 shrink-0" /> {e.speakers.map((s) => s.name).join(", ")}</p>
                          )}
                        </div>
                      </div>
                    </Link>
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
