"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { BarChart3, Check } from "lucide-react";
import { useAuth } from "./AuthProvider";
import { useToast } from "./Toast";
import { cn, friendlyError } from "@/lib/utils";
import type { Poll, PollOption } from "@/lib/types";

type Loaded = Poll & { options: PollOption[]; votes: Record<string, number>; mine: string | null };

export function PollList() {
  const { supabase, user } = useAuth();
  const toast = useToast();
  const [polls, setPolls] = useState<Loaded[] | null>(null);

  const load = useCallback(async () => {
    if (!supabase) return;
    const { data } = await supabase.from("polls").select("*").eq("is_published", true).order("created_at", { ascending: false }).limit(10);
    const list = (data as Poll[]) ?? [];
    if (list.length === 0) return setPolls([]);
    const ids = list.map((p) => p.id);
    const [{ data: opts }, results, { data: mine }] = await Promise.all([
      supabase.from("poll_options").select("*").in("poll_id", ids).order("sort_order"),
      Promise.all(ids.map((id) => supabase.rpc("poll_results", { p_poll: id }))),
      user ? supabase.from("poll_votes").select("poll_id, option_id").eq("user_id", user.id).in("poll_id", ids) : Promise.resolve({ data: [] }),
    ]);
    const votes: Record<string, number> = {};
    results.forEach((r) => ((r.data as Array<{ option_id: string; votes: number }>) ?? []).forEach((x) => { votes[x.option_id] = x.votes; }));
    const myMap = Object.fromEntries(((mine as Array<{ poll_id: string; option_id: string }>) ?? []).map((m) => [m.poll_id, m.option_id]));
    setPolls(list.map((p) => ({
      ...p,
      options: ((opts as PollOption[]) ?? []).filter((o) => o.poll_id === p.id),
      votes, mine: myMap[p.id] ?? null,
    })));
  }, [supabase, user]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load(); }, [load]);

  const vote = async (p: Loaded, optionId: string) => {
    if (!supabase) return;
    const { error } = await supabase.rpc("vote_poll", { p_poll: p.id, p_option: optionId });
    if (error) return toast(friendlyError(error), "error");
    toast("Suaramu tercatat.", "success");
    load();
  };

  if (polls === null) return <div className="skeleton h-40" />;
  if (polls.length === 0) return <p className="rounded-2xl border border-dashed border-line p-6 text-center text-sm text-muted">Belum ada polling.</p>;
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {polls.map((p) => {
        const open = p.is_open && (!p.closes_at || new Date(p.closes_at) > new Date());
        const total = p.options.reduce((n, o) => n + (p.votes[o.id] ?? 0), 0);
        const showResults = !open || Boolean(p.mine) || !user;
        return (
          <article key={p.id} className="rounded-2xl border border-line bg-surface p-5">
            <p className="flex items-center gap-2 text-xs text-muted"><BarChart3 size={13} className="text-accent" /> {open ? "Polling dibuka" : "Polling ditutup"} · {total} suara</p>
            <h3 className="mt-2 font-bold">{p.question}</h3>
            {p.description && <p className="mt-1 text-sm text-muted">{p.description}</p>}
            <ul className="mt-4 space-y-2">
              {p.options.map((o) => {
                const n = p.votes[o.id] ?? 0;
                const pct = total ? Math.round((n / total) * 100) : 0;
                const mine = p.mine === o.id;
                return (
                  <li key={o.id}>
                    <button type="button" disabled={!open || !user} onClick={() => vote(p, o.id)}
                      aria-pressed={mine}
                      className={cn("relative w-full overflow-hidden rounded-xl border px-3 py-2.5 text-left text-sm",
                        mine ? "border-accent" : "border-line", open && user && "hover:border-accent/60")}>
                      {showResults && <span aria-hidden className="absolute inset-y-0 left-0 bg-accent-soft" style={{ width: `${pct}%` }} />}
                      <span className="relative flex items-center gap-2">
                        {mine && <Check size={14} className="text-accent" />}
                        <span className="flex-1">{o.label}</span>
                        {showResults && <span className="text-xs text-muted">{pct}% ({n})</span>}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
            {!user && open && <p className="mt-3 text-xs text-muted"><Link href="/masuk?next=/komunitas" className="text-accent underline">Masuk</Link> untuk ikut memilih.</p>}
            {user && open && <p className="mt-3 text-xs text-muted">{p.mine ? "Kamu bisa mengganti pilihan selama polling dibuka." : "Pilih satu jawaban. Pilihanmu tidak ditampilkan ke orang lain."}</p>}
          </article>
        );
      })}
    </div>
  );
}
