import type { Metadata } from "next";
import Link from "next/link";
import { KAK } from "@/content/kak";
import { SiteFooter } from "@/components/SiteFooter";

export const metadata: Metadata = { title: "Tentang KAK", description: KAK.vision };

export default function AboutPage() {
  return (
    <main className="pb-safe">
      <article className="prose-kak mx-auto max-w-3xl px-4 py-10">
        <p className="text-sm text-accent">Tentang</p>
        <h1 className="mt-1 text-3xl font-extrabold">{KAK.name}</h1>
        <p className="text-lg text-muted">{KAK.mottoLong}</p>

        <h2>Visi</h2>
        <p>{KAK.vision}</p>

        <h2>Misi</h2>
        <ul>{KAK.missions.map((m) => <li key={m}>{m}</li>)}</ul>

        <h2>Tujuan</h2>
        <ul>{KAK.goals.map((m) => <li key={m}>{m}</li>)}</ul>
        <p className="text-muted">Atau sederhananya, “{KAK.summary}”</p>

        <h2>Nilai</h2>
        <p>{KAK.positioning}</p>
        <p>{KAK.acceleration}</p>

        <h2>Filosofi</h2>
        <blockquote className="border-l-4 border-accent pl-4 italic">“{KAK.philosophy}”</blockquote>

        <h2>Tiga teori pondasi</h2>
        {KAK.foundations.map((f, i) => (
          <section key={f.title} className="mt-4 rounded-2xl border border-line bg-surface p-5">
            <h3 className="!mt-0">{i + 1}. {f.title}</h3>
            <p className="!mt-1 text-xs text-muted">Penemu: {f.by}</p>
            <p>{f.text}</p>
          </section>
        ))}
        <p>{KAK.foundationsConclusion}</p>

        <h2>Sejarah</h2>
        {KAK.history.map((p) => <p key={p.slice(0, 32)}>{p}</p>)}

        <h2>Tonggak penting</h2>
        <ol className="mt-3 space-y-3 border-l-2 border-line pl-5">
          {KAK.milestones.map((m) => (
            <li key={m.date} className="relative !list-none">
              <span className="absolute -left-[27px] top-1.5 h-3 w-3 rounded-full bg-accent" />
              <p className="!my-0 text-sm font-semibold">{m.date}</p>
              <p className="!my-0 text-muted">{m.text}</p>
            </li>
          ))}
        </ol>

        <h2>Kontak</h2>
        <p>
          Email: <a className="text-accent hover:underline" href={`mailto:${KAK.email}`}>{KAK.email}</a><br />
          Instagram: <a className="text-accent hover:underline" href={KAK.instagram.url} target="_blank" rel="noopener noreferrer">{KAK.instagram.handle}</a>
        </p>
        <p className="text-sm text-muted">Lihat juga <Link href="/struktur" className="text-accent hover:underline">struktur pengurus {KAK.period}</Link>.</p>
      </article>
      <SiteFooter />
    </main>
  );
}
