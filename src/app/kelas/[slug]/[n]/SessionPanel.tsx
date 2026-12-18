"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { CheckCircle2, FileBarChart, Loader2 } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { useToast } from "@/components/Toast";
import { MaterialList } from "@/components/MaterialList";
import { ReviewThread } from "@/components/ReviewThread";
import { friendlyError } from "@/lib/utils";
import type { KelasMaterial, KelasProgress } from "@/lib/kelas";

export function SessionPanel({ classId, slug, sessionId, number, materials }: {
  classId: string; slug: string; sessionId: string; number: number; materials: KelasMaterial[];
}) {
  const { supabase, user, loading, hasRole } = useAuth();
  const toast = useToast();
  const [prog, setProg] = useState<KelasProgress | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const here = `/kelas/${slug}/${number}`;
  const isPengurus = hasRole("pengurus");

  const load = useCallback(async () => {
    if (!supabase || !user) return;
    const { data } = await supabase.rpc("my_class_progress", { p_class: classId });
    setProg(data as KelasProgress);
  }, [supabase, user, classId]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load(); }, [load]);

  const member = Boolean(prog?.member);
  const attended = Boolean(prog?.attended_ids?.includes(sessionId));
  const canPrivate = member || isPengurus;

  const checkIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setBusy(true);
    const { data, error } = await supabase.rpc("check_in_session", { p_session: sessionId, p_code: code.trim() });
    setBusy(false);
    if (error) return toast(friendlyError(error), "error");
    const out = data as { ok: boolean; error?: string };
    if (!out.ok) return toast(out.error ?? "Gagal.", "error");
    toast("Kehadiran tercatat ✅", "success");
    setCode(""); load();
  };

  return (
    <>
      <section className="mt-8 rounded-2xl border border-line bg-surface p-4" aria-label="Kehadiran">
        {loading ? <div className="skeleton h-10" /> : !user ? (
          <p className="text-sm">Peserta? <Link href={`/masuk?next=${encodeURIComponent(here)}`} className="text-accent underline">Masuk</Link> untuk mencatat kehadiran dan mengunduh materi.</p>
        ) : prog === null ? <div className="skeleton h-10" /> : !member ? (
          <p className="text-sm">Belum bergabung. <Link href={`/kelas/${slug}`} className="text-accent underline">Gabung kelas</Link> dengan kode dari pengajar.</p>
        ) : attended ? (
          <div className="flex flex-wrap items-center gap-3">
            <p className="flex flex-1 items-center gap-2 text-sm font-medium text-success"><CheckCircle2 size={18} /> Kehadiranmu di pertemuan ini sudah tercatat.</p>
            <Link href={`${here}/laporan`} className="inline-flex h-10 items-center gap-2 rounded-xl border border-line px-3 text-sm font-semibold"><FileBarChart size={16} /> Laporan pertemuan</Link>
          </div>
        ) : (
          <form onSubmit={checkIn} className="flex flex-wrap items-end gap-2">
            <label className="flex-1 text-sm">Kode hadir pertemuan {number}
              <input value={code} onChange={(e) => setCode(e.target.value.replace(/[^A-Za-z0-9]/g, "").slice(0, 32))} autoCapitalize="characters"
                className="mt-1 h-11 w-full rounded-xl border border-line bg-bg px-3 font-mono tracking-widest outline-none focus:border-accent" placeholder="Disebutkan pengajar" />
            </label>
            <button disabled={busy || code.length < 4} className="inline-flex h-11 items-center gap-2 rounded-xl bg-accent px-5 text-sm font-semibold text-accent-fg disabled:opacity-50">
              {busy && <Loader2 size={16} className="animate-spin" />} Catat hadir
            </button>
          </form>
        )}
        {isPengurus && !attended && user && <p className="mt-2 text-xs text-muted"><Link href={`${here}/laporan`} className="text-accent underline">Laporan pertemuan</Link> (akses pengurus)</p>}
      </section>

      <section className="mt-8" aria-labelledby="materi">
        <h2 id="materi" className="text-xl font-bold">Materi pertemuan</h2>
        <div className="mt-3"><MaterialList items={materials} canDownload={canPrivate} loginNext={here} /></div>
      </section>

      <section className="mt-10" aria-labelledby="ulasan">
        <h2 id="ulasan" className="text-xl font-bold">Ulasan pertemuan</h2>
        <div className="mt-3">
          <ReviewThread classId={classId} sessionId={sessionId} canReview={member && attended} canReply={canPrivate} loginNext={here}
            reviewHint={user ? (member ? "Catat kehadiran dulu untuk memberi ulasan pertemuan ini." : "Hanya peserta terdaftar yang bisa memberi ulasan.") : undefined} />
        </div>
      </section>
    </>
  );
}
