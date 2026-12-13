import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle2, Lock, MessageSquare, Pin, Plus, Search } from "lucide-react";
import { getServerSupabase } from "@/lib/supabase/server";
import { NotConfigured } from "@/components/NotConfigured";
import { SiteFooter } from "@/components/SiteFooter";
import { cn, timeAgo } from "@/lib/utils";
import type { ForumCategory, ForumTopic, PublicProfile } from "@/lib/types";

export const metadata: Metadata = {
  title: "Forum Akademik",
  description: "Diskusi skripsi, penelitian, beasiswa, teknologi, dan karier bersama mahasiswa lintas kampus.",
};

export default async function ForumPage(props: PageProps<"/forum">) {
  const sp = await props.searchParams;
  const k = typeof sp.k === "string" ? sp.k : null;
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 80) : "";
  const supabase = await getServerSupabase();
  if (!supabase) return <main className="px-4 py-10"><NotConfigured feature="Forum" /></main>;

  const { data: cats } = await supabase.from("forum_categories").select("*").order("sort_order");
  const categories = (cats as ForumCategory[]) ?? [];
  const active = categories.find((c) => c.slug === k) ?? null;

  let query = supabase.from("forum_topics").select("*").is("deleted_at", null)
    .order("is_pinned", { ascending: false }).order("last_activity_at", { ascending: false }).limit(40);
  if (active) {
    const ids = [active.id, ...categories.filter((c) => c.parent_id === active.id).map((c) => c.id)];
    query = query.in("category_id", ids);
  }
  if (q) query = query.textSearch("search", q, { type: "websearch", config: "simple" });
  const { data: rows, error } = await query;
  const topics = (rows as ForumTopic[]) ?? [];

  const userIds = Array.from(new Set(topics.map((t) => t.user_id).filter(Boolean))) as string[];
  const { data: profs } = userIds.length
    ? await supabase.from("profile_public").select("id, display_name").in("id", userIds)
    : { data: [] };
  const names = new Map(((profs as Pick<PublicProfile, "id" | "display_name">[]) ?? []).map((p) => [p.id, p.display_name]));
  const catName = new Map(categories.map((c) => [c.id, c.name]));
  const topLevel = categories.filter((c) => !c.parent_id);

  return (
    <main className="pb-safe">
      <div className="mx-auto max-w-6xl px-4 py-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-3xl font-extrabold">Forum Akademik</h1>
            <p className="mt-1 text-muted">Tanya, berbagi, dan simpan pengetahuan agar mudah ditemukan lagi.</p>
          </div>
          <Link href={active ? `/forum/baru?k=${active.slug}` : "/forum/baru"} className="inline-flex h-11 items-center gap-2 rounded-xl bg-accent px-4 font-semibold text-accent-fg hover:bg-accent-strong">
            <Plus size={18} /> Buat topik
          </Link>
        </div>

        <form className="mt-6 flex gap-2" action="/forum" role="search">
          {active && <input type="hidden" name="k" value={active.slug} />}
          <label htmlFor="q" className="sr-only">Cari topik</label>
          <div className="relative flex-1">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
            <input id="q" name="q" defaultValue={q} placeholder="Cari topik forum…" className="h-11 w-full rounded-xl border border-line bg-surface pl-9 pr-3 outline-none focus:border-accent" />
          </div>
          <button className="h-11 rounded-xl border border-line bg-surface px-4 text-sm font-medium hover:bg-surface-2">Cari</button>
        </form>

        <div className="mt-6 grid gap-6 lg:grid-cols-[240px_1fr]">
          <nav aria-label="Kategori forum" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 lg:mx-0 lg:flex-col lg:overflow-visible lg:px-0">
            <CatLink href={q ? `/forum?q=${encodeURIComponent(q)}` : "/forum"} active={!active}>Semua topik</CatLink>
            {topLevel.map((c) => (
              <div key={c.id} className="contents lg:block">
                <CatLink href={`/forum?k=${c.slug}`} active={active?.id === c.id}>{c.name}</CatLink>
                {categories.filter((s) => s.parent_id === c.id).map((s) => (
                  <CatLink key={s.id} href={`/forum?k=${s.slug}`} active={active?.id === s.id} sub>{s.name}</CatLink>
                ))}
              </div>
            ))}
          </nav>

          <section aria-label="Daftar topik">
            {active?.description && <p className="mb-3 text-sm text-muted">{active.description}</p>}
            {error && <p className="text-danger">Gagal memuat topik. Coba muat ulang halaman.</p>}
            {!error && topics.length === 0 && (
              <div className="rounded-2xl border border-dashed border-line p-10 text-center text-muted">
                <p className="text-lg font-medium text-fg">{q ? "Tidak ada topik yang cocok." : "Belum ada topik di sini."}</p>
                <p className="mt-1 text-sm">Jadilah yang pertama memulai diskusi.</p>
              </div>
            )}
            <ul className="space-y-2">
              {topics.map((t) => (
                <li key={t.id}>
                  <Link href={`/forum/t/${t.id}`} className="block rounded-2xl border border-line bg-surface p-4 transition hover:border-accent/50">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                      <span className="rounded-full bg-surface-3 px-2 py-0.5">{catName.get(t.category_id)}</span>
                      {t.is_pinned && <span className="inline-flex items-center gap-1 text-accent"><Pin size={12} /> Disematkan</span>}
                      {t.is_locked && <span className="inline-flex items-center gap-1"><Lock size={12} /> Dikunci</span>}
                      {t.solution_reply_id && <span className="inline-flex items-center gap-1 text-success"><CheckCircle2 size={12} /> Terjawab</span>}
                    </div>
                    <h2 className="mt-2 font-semibold leading-snug">{t.title}</h2>
                    <p className="mt-1 line-clamp-2 text-sm text-muted">{t.body}</p>
                    <div className="mt-3 flex items-center gap-3 text-xs text-muted">
                      <span>{t.user_id ? names.get(t.user_id) ?? "Anggota" : "Pengguna terhapus"}</span>
                      <span>·</span>
                      <span>aktif {timeAgo(t.last_activity_at)}</span>
                      <span className="ml-auto inline-flex items-center gap-1"><MessageSquare size={14} /> {t.reply_count}</span>
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>
      <SiteFooter />
    </main>
  );
}

function CatLink({ href, active, sub, children }: { href: string; active: boolean; sub?: boolean; children: React.ReactNode }) {
  return (
    <Link href={href} aria-current={active ? "page" : undefined}
      className={cn("shrink-0 whitespace-nowrap rounded-xl px-3 py-2 text-sm lg:block",
        sub && "lg:ml-4 lg:text-[13px]",
        active ? "bg-accent-soft font-semibold text-fg" : "border border-line text-muted hover:text-fg lg:border-transparent lg:hover:bg-surface-2")}>
      {sub && <span className="lg:hidden">↳ </span>}{children}
    </Link>
  );
}
