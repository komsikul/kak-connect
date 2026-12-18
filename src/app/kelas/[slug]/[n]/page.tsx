import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CalendarDays, ChevronLeft, ChevronRight, Clock } from "lucide-react";
import { getServerSupabase } from "@/lib/supabase/server";
import { SUPABASE_URL } from "@/lib/config";
import { SiteFooter } from "@/components/SiteFooter";
import { RichText } from "@/components/RichText";
import { formatDateId, safeImageUrl } from "@/lib/kegiatan";
import { CLASS_PUBLIC_COLS, MATERIAL_COLS, SESSION_PUBLIC_COLS, type KelasClass, type KelasMaterial, type KelasSession } from "@/lib/kelas";
import { SessionPanel } from "./SessionPanel";

async function load(slug: string, n: string) {
  const supabase = await getServerSupabase();
  const num = Number(n);
  if (!supabase || !/^[a-z0-9-]{1,80}$/.test(slug) || !Number.isInteger(num) || num < 1 || num > 100) return null;
  const { data: c } = await supabase.from("classes").select(CLASS_PUBLIC_COLS).eq("slug", slug).maybeSingle();
  if (!c) return null;
  const k = c as KelasClass;
  const { data: all } = await supabase.from("class_sessions").select(SESSION_PUBLIC_COLS).eq("class_id", k.id).eq("is_published", true).order("number");
  const sessions = (all as KelasSession[] | null) ?? [];
  const s = sessions.find((x) => x.number === num);
  if (!s) return null;
  const { data: m } = await supabase.from("class_materials").select(MATERIAL_COLS).eq("session_id", s.id).order("created_at");
  return { k, s, sessions, materials: (m as KelasMaterial[] | null) ?? [] };
}

export async function generateMetadata(props: PageProps<"/kelas/[slug]/[n]">): Promise<Metadata> {
  const { slug, n } = await props.params;
  const d = await load(slug, n);
  if (!d) return { title: "Pertemuan tidak ditemukan" };
  return { title: `Pertemuan ${d.s.number}: ${d.s.title} · ${d.k.title}`, description: d.s.summary ?? undefined };
}

export default async function SessionPage(props: PageProps<"/kelas/[slug]/[n]">) {
  const { slug, n } = await props.params;
  const d = await load(slug, n);
  if (!d) notFound();
  const { k, s, sessions, materials } = d;
  const idx = sessions.findIndex((x) => x.id === s.id);
  const prev = sessions[idx - 1], next = sessions[idx + 1];
  const photos = (s.photos ?? []).map((p) => safeImageUrl(p, SUPABASE_URL)).filter(Boolean) as string[];

  return (
    <main className="pb-safe">
      <article className="mx-auto max-w-4xl px-4 py-8">
        <Link href={`/kelas/${k.slug}`} className="inline-flex items-center gap-1 text-sm text-muted hover:text-fg"><ArrowLeft size={16} /> {k.title}</Link>
        <p className="mt-4 text-sm font-semibold text-accent">Pertemuan {s.number} dari {sessions.length}</p>
        <h1 className="mt-1 text-3xl font-extrabold leading-tight">{s.title}</h1>
        <p className="mt-2 flex flex-wrap gap-x-4 text-sm text-muted">
          {s.session_date && <span className="inline-flex items-center gap-1"><CalendarDays size={14} /> {formatDateId(s.session_date)}</span>}
          {s.time_label && <span className="inline-flex items-center gap-1"><Clock size={14} /> {s.time_label}</span>}
        </p>
        {s.summary && <div className="mt-5 leading-relaxed"><RichText text={s.summary} /></div>}

        {photos.length > 0 && (
          <section className="mt-8" aria-labelledby="dok">
            <h2 id="dok" className="text-xl font-bold">Dokumentasi</h2>
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
              {photos.map((p) => (
                <a key={p} href={p} target="_blank" rel="noopener" className="overflow-hidden rounded-xl border border-line">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p} alt={`Dokumentasi pertemuan ${s.number}`} loading="lazy" className="aspect-[4/3] w-full object-cover" />
                </a>
              ))}
            </div>
          </section>
        )}

        <SessionPanel classId={k.id} slug={k.slug} sessionId={s.id} number={s.number} materials={materials} />

        <nav className="mt-10 flex justify-between gap-3 text-sm" aria-label="Pertemuan lain">
          {prev ? <Link href={`/kelas/${k.slug}/${prev.number}`} className="inline-flex items-center gap-1 text-accent"><ChevronLeft size={16} /> Pertemuan {prev.number}</Link> : <span />}
          {next ? <Link href={`/kelas/${k.slug}/${next.number}`} className="inline-flex items-center gap-1 text-accent">Pertemuan {next.number} <ChevronRight size={16} /></Link> : <span />}
        </nav>
      </article>
      <SiteFooter />
    </main>
  );
}
