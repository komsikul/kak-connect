"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { Bell } from "lucide-react";
import { useAuth } from "./AuthProvider";
import { cn, timeAgo } from "@/lib/utils";
import type { AppNotification } from "@/lib/types";

/** Lonceng notifikasi di situs: balasan forum, jawaban AI, status mentoring, keanggotaan. */
export function NotificationBell() {
  const { supabase, user } = useAuth();
  const [items, setItems] = useState<AppNotification[]>([]);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  const load = useCallback(async () => {
    if (!supabase || !user) return;
    const { data } = await supabase.from("notifications").select("*").eq("user_id", user.id)
      .order("created_at", { ascending: false }).limit(15);
    setItems((data as AppNotification[]) ?? []);
  }, [supabase, user]);

  useEffect(() => {
    if (!supabase || !user) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
    const ch = supabase.channel(`notif-${user.id}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${user.id}` },
        (p) => setItems((prev) => [p.new as AppNotification, ...prev].slice(0, 15)))
      .subscribe();
    const t = setInterval(load, 120_000);
    return () => { supabase.removeChannel(ch); clearInterval(t); };
  }, [supabase, user, load]);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", esc); };
  }, [open]);

  if (!user) return null;
  const unread = items.filter((n) => !n.read_at).length;

  const markAll = async () => {
    if (!supabase || unread === 0) return;
    setItems((prev) => prev.map((n) => (n.read_at ? n : { ...n, read_at: new Date().toISOString() })));
    await supabase.rpc("mark_notifications_read", { p_ids: null });
  };
  const markOne = async (n: AppNotification) => {
    setOpen(false);
    if (!supabase || n.read_at) return;
    setItems((prev) => prev.map((x) => (x.id === n.id ? { ...x, read_at: new Date().toISOString() } : x)));
    await supabase.rpc("mark_notifications_read", { p_ids: [n.id] });
  };

  return (
    <div ref={box} className="relative">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-haspopup="true"
        aria-label={unread ? `Notifikasi, ${unread} belum dibaca` : "Notifikasi"}
        className="relative inline-flex h-10 w-10 items-center justify-center rounded-xl text-muted hover:bg-surface-2 hover:text-fg">
        <Bell size={18} />
        {unread > 0 && (
          <span className="absolute right-1.5 top-1.5 inline-flex min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-bold leading-4 text-white">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>
      {open && (
        <div className="fixed inset-x-2 top-16 z-50 max-h-[70dvh] overflow-y-auto rounded-2xl border border-line bg-surface shadow-2xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-12 sm:w-96">
          <div className="sticky top-0 flex items-center justify-between border-b border-line bg-surface px-4 py-3">
            <p className="font-semibold">Notifikasi</p>
            <button onClick={markAll} disabled={unread === 0} className="text-xs text-accent disabled:text-muted">Tandai semua dibaca</button>
          </div>
          {items.length === 0 ? (
            <p className="p-6 text-center text-sm text-muted">Belum ada notifikasi.</p>
          ) : (
            <ul className="divide-y divide-line">
              {items.map((n) => {
                const inner = (
                  <>
                    <span className={cn("mt-1.5 h-2 w-2 shrink-0 rounded-full", n.read_at ? "bg-transparent" : "bg-accent")} aria-hidden />
                    <span className="min-w-0">
                      <span className={cn("block text-sm", !n.read_at && "font-semibold")}>{n.title}</span>
                      {n.body && <span className="block truncate text-xs text-muted">{n.body}</span>}
                      <span className="block text-[11px] text-muted">{timeAgo(n.created_at)}</span>
                    </span>
                  </>
                );
                return (
                  <li key={n.id}>
                    {n.link && n.link.startsWith("/") ? (
                      <Link href={n.link} onClick={() => markOne(n)} className="flex gap-3 px-4 py-3 hover:bg-surface-2">{inner}</Link>
                    ) : (
                      <button type="button" onClick={() => markOne(n)} className="flex w-full gap-3 px-4 py-3 text-left hover:bg-surface-2">{inner}</button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
