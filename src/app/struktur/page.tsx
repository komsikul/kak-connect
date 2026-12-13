import type { Metadata } from "next";
import { ExternalLink } from "lucide-react";
import { KAK, STRUCTURE } from "@/content/kak";
import { SiteFooter } from "@/components/SiteFooter";
import { initials, avatarHue } from "@/lib/utils";

export const metadata: Metadata = { title: "Struktur Pengurus", description: `Struktur Komunitas Akselerasi Kuliah ${KAK.period}.` };

export default function StructurePage() {
  return (
    <main className="pb-safe">
      <div className="mx-auto max-w-5xl px-4 py-10">
        <p className="text-sm text-accent">Struktur</p>
        <h1 className="mt-1 text-3xl font-extrabold">Pengurus KAK</h1>
        <p className="mt-2 text-muted">{KAK.period}. KAK masih berkembang dan membuka kesempatan bagi mahasiswa yang ingin ikut berkontribusi.</p>
        <div className="mt-8 space-y-10">
          {STRUCTURE.map((g) => (
            <section key={g.title} aria-labelledby={g.title}>
              <h2 id={g.title} className="text-lg font-bold">{g.title}</h2>
              <ul className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {g.people.map((p) => (
                  <li key={g.title + p.name + p.role} className="flex items-start gap-3 rounded-2xl border border-line bg-surface p-4">
                    <span aria-hidden className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-sm font-semibold text-white"
                      style={{ background: `hsl(${avatarHue(p.name)} 45% 38%)` }}>{initials(p.name)}</span>
                    <div className="min-w-0">
                      <p className="font-semibold">{p.name}</p>
                      <p className="text-sm text-accent">{p.role}</p>
                      {p.note && <p className="mt-0.5 text-xs text-muted">{p.note}</p>}
                      {p.link && (
                        <a href={p.link} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex items-center gap-1 text-xs text-muted hover:text-fg">
                          Google Scholar <ExternalLink size={12} />
                        </a>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
      <SiteFooter />
    </main>
  );
}
