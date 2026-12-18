import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CalendarDays, ChevronRight, MapPin, Users } from "lucide-react";
import { getServerSupabase } from "@/lib/supabase/server";
import { SUPABASE_URL } from "@/lib/config";
import { SiteFooter } from "@/components/SiteFooter";
import { RichText } from "@/components/RichText";
import { formatDateId, safeImageUrl } from "@/lib/kegiatan";
import { CLASS_PUBLIC_COLS, fmtStars, MATERIAL_COLS, SESSION_PUBLIC_COLS, type KelasClass, type KelasMaterial, type KelasSession, type RatingRow } from "@/lib/kelas";
import { ClassPanel } from "./ClassPanel";

async function load(slug: string) {
  const supabase = await getServerSupabase();
  if (!supabase || !/^[a-z0-9-]{1,80}$/.test(slug)) return null;
  const { data: c } = await supabase.from("classes").select(CLASS_PUBLIC_COLS).eq("slug", slug).maybeSingle();
  if (!c) return null;
  const k = c as KelasClass;
  const [{ data: s }, { data: r }, { data: st }, { data: m }] = await Promise.all([
    supabase.from("class_sessions").select(SESSION_PUBLIC_COLS).eq("class_id", k.id).eq("is_published", true).order("number"),
    supabase.rpc("class_rating_summary", { p_class: k.id }),
    supabase.rpc("class_stats", { p_class: k.id }),
    supabase.from("class_materials").select(MATERIAL_COLS).eq("class_id", k.id).is("session_id", null).order("created_at"),
  ]);
  return {
    k, sessions: (s as KelasSession[] | null) ?? [], ratings: (r as RatingRow[] | null) ?? [],
    stats: (st as { members: number; sessions: number; works: number; certificates: number } | null) ?? null,
    materials: (m as KelasMaterial[] | null) ?? [],
  };
}

export async function generateMetadata(props: PageProps<"/kelas/[slug]">): Promise<Metadata> {
  const { slug } = await props.params;
  const d = await load(slug);
  if (!d) return { title: "Kelas tidak ditemukan" };
  return { title: d.k.title, description: d.k.subtitle ?? `Kelas ${d.k.title} — Komunitas Akselerasi Kuliah.` };
}

export default async function KelasDetail(props: PageProps<"/kelas/[slug]">) {
  const { slug } = await props.params;
  const d = await load(slug);
  if (!d) notFound();
  const { k, sessions, ratings, stats, materials } = d;
  const cover = safeImageUrl(k.cover_url, SUPABASE_URL);
  const rate = (sid: string | null) => ratings.find((r) => r.session_id === sid);

  return (
    <main className="pb-safe">
      <article className="mx-auto max-w-5xl px-4 py-8">
        <Link href="/kelas" className="inline-flex items-center gap-1 text-sm text-muted hover:text-fg"><ArrowLeft size={16} /> Semua kelas</Link>
        {cover && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={cover} alt="" className="mt-4 aspect-[21/9] w-full rounded-2xl border border-line object-cover" />
        )}
        <h1 className="mt-4 text-3xl font-extrabold leading-tight">{k.title}</h1>
        {k.subtitle && <p className="mt-2 text-lg text-muted">{k.subtitle}</p>}
        <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">
          {k.organizer && <span>{k.organizer}</span>}
          {k.start_date && <span className="inline-flex items-center gap-1"><CalendarDays size={14} /> {formatDateId(k.start_date, false)}{k.end_date ? ` – ${formatDateId(k.end_date, false)}` : ""}</span>}
          {k.location && <span className="inline-flex items-center gap-1"><MapPin size={14} /> {k.location}</span>}
          {stats && <span className="inline-flex items-center gap-1"><Users size={14} /> {stats.members} peserta</span>}
        </p>
        {k.description && <div className="mt-5 leading-relaxed"><RichText text={k.description} /></div>}

        <ClassPanel classId={k.id} slug={k.slug} certEnabled={k.cert_enabled} enrollmentOpen={k.enrollment_open}
          materials={materials} finalAvg={rate(null)?.avg_stars ?? null} />

        <section className="mt-10" aria-labelledby="pertemuan">
          <h2 id="pertemuan" className="text-xl font-bold">Pertemuan ({sessions.length})</h2>
          {sessions.length === 0 ? <p className="mt-3 text-sm text-muted">Belum ada pertemuan.</p> : (
            <ol className="mt-3 divide-y divide-line rounded-2xl border border-line bg-surface">
              {sessions.map((s) => {
                const r = rate(s.id);
                return (
                  <li key={s.id}>
                    <Link href={`/kelas/${k.slug}/${s.number}`} className="flex items-center gap-3 p-4 hover:bg-surface-2">
                      <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent-soft text-sm font-bold text-accent">{s.number}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-medium">{s.title}</span>
                        <span className="block text-xs text-muted">
                          {s.session_date ? formatDateId(s.session_date, false) : "Tanggal menyusul"}
                          {r ? ` · ⭐ ${fmtStars(r.avg_stars)} (${r.reviews})` : ""}
                        </span>
                      </span>
                      <ChevronRight size={18} className="text-muted" />
                    </Link>
                  </li>
                );
              })}
            </ol>
          )}
        </section>
      </article>
      <SiteFooter />
    </main>
  );
}
