"use client";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { Globe, Hash, Lock, Users } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { NotConfigured } from "@/components/NotConfigured";
import { cn, friendlyError } from "@/lib/utils";
import type { Room } from "@/lib/types";
import { ChatRoom } from "./ChatRoom";

const GROUPS: Array<{ access: Room["access"]; label: string; icon: typeof Globe }> = [
  { access: "public", label: "Kanal publik", icon: Globe },
  { access: "member", label: "Anggota resmi", icon: Users },
  { access: "pengurus", label: "Pengurus", icon: Lock },
];

export function ChatShell({ slug }: { slug: string | null }) {
  const { supabase, user, loading: authLoading } = useAuth();
  const [rooms, setRooms] = useState<Room[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!supabase || authLoading) return;
    supabase
      .from("rooms")
      .select("*")
      .eq("is_active", true)
      .order("sort_order")
      .then(({ data, error }) => {
        if (error) setError(friendlyError(error));
        else setRooms((data as Room[]) ?? []);
      });
    // Muat ulang daftar saat status login berubah (ruang anggota bisa muncul).
  }, [supabase, authLoading, user?.id]);

  const current = useMemo(() => rooms?.find((r) => r.slug === slug) ?? null, [rooms, slug]);

  if (!supabase) {
    return <main className="px-4 py-10"><NotConfigured feature="Live chat" /></main>;
  }

  const sidebar = (
    <nav aria-label="Daftar kanal" className="flex h-full flex-col gap-5 overflow-y-auto p-3">
      {rooms === null && !error && Array.from({ length: 5 }).map((_, i) => <div key={i} className="skeleton h-9" />)}
      {error && <p className="p-2 text-sm text-danger">{error}</p>}
      {rooms &&
        GROUPS.map((g) => {
          const list = rooms.filter((r) => r.access === g.access);
          if (list.length === 0) return null;
          return (
            <div key={g.access}>
              <p className="flex items-center gap-1.5 px-2 text-[11px] font-semibold uppercase tracking-wider text-muted">
                <g.icon size={12} /> {g.label}
              </p>
              <ul className="mt-1.5 space-y-0.5">
                {list.map((r) => (
                  <li key={r.id}>
                    <Link
                      href={`/chat/${r.slug}`}
                      aria-current={r.slug === slug ? "page" : undefined}
                      className={cn(
                        "flex min-h-11 items-center gap-2 rounded-lg px-2.5 py-2 text-[15px] transition-colors",
                        r.slug === slug ? "bg-accent-soft font-semibold text-fg" : "text-muted hover:bg-surface-2 hover:text-fg",
                      )}
                    >
                      <Hash size={16} className="shrink-0 opacity-70" />
                      <span className="truncate">{r.name}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      {rooms && !user && (
        <p className="mt-auto rounded-xl border border-line bg-surface-2 p-3 text-xs text-muted">
          Kamu sedang membaca sebagai tamu. <Link href="/masuk?next=/chat" className="font-semibold text-accent">Masuk</Link> untuk ikut menulis.
        </p>
      )}
    </nav>
  );

  return (
    <main className="mx-auto flex h-[calc(100dvh-3.5rem)] max-w-7xl md:border-x md:border-line">
      <aside className={cn("w-full shrink-0 border-line bg-surface md:block md:w-64 md:border-r", slug ? "hidden" : "block pb-safe")}>
        {sidebar}
      </aside>
      <section className={cn("min-w-0 flex-1 flex-col", slug ? "flex" : "hidden md:flex")}>
        {slug ? (
          rooms === null ? (
            <div className="flex-1 space-y-4 p-6">{Array.from({ length: 6 }).map((_, i) => <div key={i} className="skeleton h-12" />)}</div>
          ) : current ? (
            <ChatRoom key={current.id} room={current} />
          ) : (
            <div className="m-auto max-w-sm p-6 text-center">
              <p className="text-lg font-semibold">Kanal tidak ditemukan</p>
              <p className="mt-1 text-sm text-muted">Kanal ini tidak ada, nonaktif, atau khusus untuk anggota/pengurus.</p>
              <Link href="/chat" className="mt-4 inline-block text-accent">← Kembali ke daftar kanal</Link>
            </div>
          )
        ) : (
          <div className="m-auto max-w-sm p-6 text-center text-muted">
            <Hash size={40} className="mx-auto opacity-40" />
            <p className="mt-3">Pilih kanal di sebelah kiri untuk mulai membaca dan berdiskusi.</p>
          </div>
        )}
      </section>
    </main>
  );
}
