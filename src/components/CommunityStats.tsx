"use client";
import { useEffect, useState } from "react";
import { getSupabase } from "@/lib/supabase/client";

type Stats = { users: number; members: number; topics: number; messages_7d: number };

/** Statistik nyata dari database. Tidak menampilkan apa pun bila belum ada data. */
export function CommunityStats() {
  const [stats, setStats] = useState<Stats | null>(null);
  useEffect(() => {
    const sb = getSupabase();
    if (!sb) return;
    sb.rpc("community_stats").then(({ data }) => data && setStats(data as Stats));
  }, []);
  if (!stats || stats.users === 0) return null;
  const items = [
    { label: "Pengguna terdaftar", value: stats.users },
    { label: "Anggota resmi", value: stats.members },
    { label: "Topik forum", value: stats.topics },
    { label: "Pesan 7 hari terakhir", value: stats.messages_7d },
  ];
  return (
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {items.map((i) => (
        <div key={i.label} className="rounded-2xl border border-line bg-surface p-4">
          <dt className="text-xs text-muted">{i.label}</dt>
          <dd className="mt-1 text-2xl font-bold">{i.value.toLocaleString("id-ID")}</dd>
        </div>
      ))}
    </dl>
  );
}
