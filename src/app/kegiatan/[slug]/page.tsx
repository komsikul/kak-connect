import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, CalendarDays, Clock, Monitor } from "lucide-react";
import { getServerSupabase } from "@/lib/supabase/server";
import { SUPABASE_URL } from "@/lib/config";
import { SiteFooter } from "@/components/SiteFooter";
import { EvidenceBadge } from "@/components/EvidenceBadge";
import { EventActions } from "@/components/EventActions";
import { EVIDENCE, eventTitle, formatDateId, safeImageUrl, todayJakarta } from "@/lib/kegiatan";
import type { KakEvent } from "@/lib/types";
import { avatarHue, initials } from "@/lib/utils";

async function load(slug: string) {
  const supabase = await getServerSupabase();
  if (!supabase || !/^[a-z0-9-]{1,80}$/.test(slug)) return null;
  const { data } = await supabase.from("events").select("*").eq("slug", slug).maybeSingle();
  return (data as KakEvent | null) ?? null;
}

export async function generateMetadata(props: PageProps<"/kegiatan/[slug]">): Promise<Metadata> {
  const { slug } = await props.params;
  const e = await load(slug);
  if (!e) return { title: "Kegiatan tidak ditemukan" };
  return { title: eventTitle(e), description: e.subtitle ?? `Arsip ${eventTitle(e)} — Komunitas Akselerasi Kuliah.` };
}

const MODE = { online: "Daring (Zoom)", offline: "Luring", hybrid: "Hybrid" } as const;

export default async function KegiatanDetail(props: PageProps<"/kegiatan/[slug]">) {
  const { slug } = await props.params;
  const e = await load(slug);
  if (!e) notFound();
  const flyer = safeImageUrl(e.flyer_url, SUPABASE_URL);
  const gallery = e.gallery.map((g) => safeImageUrl(g, SUPABASE_URL)).filter(Boolean) as string[];

  return (
    <main className="pb-safe">
      <article className="mx-auto max-w-5xl px-4 py-8">
        <Link href="/kegiatan" className="inline-flex items-center gap-1 text-sm text-muted hover:text-fg"><ArrowLeft size={16} /> Arsip kegiatan</Link>
        <div className="mt-4 grid gap-8 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <div>
            {flyer ? (
              <a href={flyer} target="_blank" rel="noopener" className="block overflow-hidden rounded-2xl border border-line">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={flyer} alt={`Flyer ${eventTitle(e)}`} className="w-full" />
              </a>
            ) : (
              <div className="flex aspect-[4/5] items-center justify-center rounded-2xl border border-dashed border-line text-sm text-muted">Belum ada flyer</div>
            )}
          </div>
          <div>
            <EvidenceBadge level={e.evidence} />
            <h1 className="mt-3 text-3xl font-extrabold leading-tight">{eventTitle(e)}</h1>
            {e.subtitle && <p className="mt-2 text-lg text-muted">{e.subtitle}</p>}
            <dl className="mt-5 space-y-2 text-sm">
              <div className="flex items-center gap-2"><CalendarDays size={16} className="text-accent" aria-hidden /><dt className="sr-only">Tanggal</dt><dd>{formatDateId(e.event_date)}</dd></div>
              {e.time_label && <div className="flex items-center gap-2"><Clock size={16} className="text-accent" aria-hidden /><dt className="sr-only">Waktu</dt><dd>{e.time_label} WIB</dd></div>}
              <div className="flex items-center gap-2"><Monitor size={16} className="text-accent" aria-hidden /><dt className="sr-only">Bentuk</dt><dd>{MODE[e.mode]}</dd></div>
            </dl>

            {e.speakers.length > 0 && (
              <section className="mt-6" aria-labelledby="pengisi">
                <h2 id="pengisi" className="font-bold">Pengisi acara</h2>
                <ul className="mt-3 space-y-3">
                  {e.speakers.map((s) => (
                    <li key={s.name} className="flex items-start gap-3">
                      <span aria-hidden className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-xs font-semibold text-white" style={{ background: `hsl(${avatarHue(s.name)} 45% 38%)` }}>{initials(s.name)}</span>
                      <div>
                        <p className="font-medium">{s.name}</p>
                        <p className="text-sm text-muted">{[s.role, s.affiliation].filter(Boolean).join(" · ")}</p>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {e.description && <p className="mt-6 whitespace-pre-line leading-relaxed">{e.description}</p>}

            <EventActions eventId={e.id} slug={e.slug} upcoming={e.event_date >= todayJakarta()}
              registrationUrl={e.registration_url && /^https?:\/\//.test(e.registration_url) ? e.registration_url : null}
              certEnabled={Boolean(e.cert_enabled)} />

            <section className="mt-6 rounded-2xl border border-line bg-surface p-4 text-sm" aria-labelledby="bukti">
              <h2 id="bukti" className="font-semibold">Bukti kegiatan</h2>
              <p className="mt-1 text-muted">{EVIDENCE[e.evidence].hint}{e.evidence_note ? ` ${e.evidence_note}` : ""}</p>
            </section>
          </div>
        </div>

        {gallery.length > 0 && (
          <section className="mt-10" aria-labelledby="dok">
            <h2 id="dok" className="text-xl font-bold">Dokumentasi</h2>
            <p className="mt-1 text-sm text-muted">Mata dan nama peserta disamarkan untuk menjaga privasi.</p>
            <ul className="mt-4 grid gap-4 sm:grid-cols-2">
              {gallery.map((g, i) => (
                <li key={g}>
                  <a href={g} target="_blank" rel="noopener" className="block overflow-hidden rounded-2xl border border-line">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={g} alt={`Dokumentasi ${i + 1} ${eventTitle(e)}`} loading="lazy" className="w-full" />
                  </a>
                </li>
              ))}
            </ul>
          </section>
        )}
      </article>
      <SiteFooter />
    </main>
  );
}
