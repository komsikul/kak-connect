"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Award, FileBarChart, Loader2, LogIn, Plus } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { useToast } from "@/components/Toast";
import { downloadCertificate } from "@/components/EventActions";
import { MaterialList } from "@/components/MaterialList";
import { ReviewThread } from "@/components/ReviewThread";
import { WorksGallery } from "@/components/WorksGallery";
import { friendlyError } from "@/lib/utils";
import type { KelasMaterial, KelasProgress } from "@/lib/kelas";

export function ClassPanel({ classId, slug, certEnabled, enrollmentOpen, materials }: {
  classId: string; slug: string; certEnabled: boolean; enrollmentOpen: boolean; materials: KelasMaterial[]; finalAvg: number | string | null;
}) {
  const { supabase, user, loading, hasRole } = useAuth();
  const toast = useToast();
  const [prog, setProg] = useState<KelasProgress | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const isPengurus = hasRole("pengurus");
  const here = `/kelas/${slug}`;

  const load = useCallback(async () => {
    if (!supabase || !user) return;
    const { data } = await supabase.rpc("my_class_progress", { p_class: classId });
    setProg(data as KelasProgress);
  }, [supabase, user, classId]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load(); }, [load]);

  const join = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setBusy(true);
    const { data, error } = await supabase.rpc("join_class", { p_slug: slug, p_code: code.trim() });
    setBusy(false);
    if (error) return toast(friendlyError(error), "error");
    const out = data as { ok: boolean; error?: string };
    if (!out.ok) return toast(out.error ?? "Gagal bergabung.", "error");
    toast("Selamat bergabung di kelas! 🎉", "success");
    setCode(""); load();
  };

  const claim = async () => {
    if (!supabase) return;
    setBusy(true);
    try {
      const { data, error } = await supabase.rpc("claim_class_certificate", { p_class: classId });
      if (error) throw error;
      const out = data as { ok: boolean; serial?: string; error?: string };
      if (!out.ok || !out.serial) { toast(out.error ?? "Gagal.", "error"); return; }
      await downloadCertificate(supabase, out.serial);
      toast("Sertifikat diunduh 🎉", "success");
      load();
    } catch (e) { toast(friendlyError(e), "error"); } finally { setBusy(false); }
  };

  const member = Boolean(prog?.member);
  const canPrivate = member || isPengurus;
  const done = prog && prog.total > 0 && prog.attended >= prog.total;

  return (
    <>
      <section className="mt-6 rounded-2xl border border-accent/40 bg-accent-soft p-4" aria-label="Status peserta">
        {loading ? <div className="skeleton h-12" /> : !user ? (
          <div className="flex flex-wrap items-center gap-3">
            <p className="flex-1 text-sm">Peserta? Masuk lalu gabung dengan <strong>kode kelas</strong> dari pengajar.</p>
            <Link href={`/masuk?next=${encodeURIComponent(here)}`} className="inline-flex h-10 items-center gap-2 rounded-xl bg-accent px-4 text-sm font-semibold text-accent-fg"><LogIn size={16} /> Masuk</Link>
          </div>
        ) : prog === null ? <div className="skeleton h-12" /> : !member ? (
          enrollmentOpen ? (
            <form onSubmit={join} className="flex flex-wrap items-end gap-2">
              <label className="flex-1 text-sm">Kode kelas
                <input value={code} onChange={(e) => setCode(e.target.value.replace(/[^A-Za-z0-9]/g, "").slice(0, 32))} autoCapitalize="characters"
                  className="mt-1 h-11 w-full rounded-xl border border-line bg-bg px-3 font-mono tracking-widest outline-none focus:border-accent" placeholder="Dari pengajar" />
              </label>
              <button disabled={busy || code.length < 4} className="h-11 rounded-xl bg-accent px-5 text-sm font-semibold text-accent-fg disabled:opacity-50">Gabung kelas</button>
              <p className="w-full text-xs text-muted">Nama akunmu akan tercetak di sertifikat. Pastikan nama di profil sudah nama asli.</p>
            </form>
          ) : <p className="text-sm">Pendaftaran kelas ini sudah ditutup.</p>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <p className="flex-1 text-sm">Kamu peserta kelas ini · Hadir <strong>{prog.attended}</strong> dari <strong>{prog.total}</strong> pertemuan.</p>
              <Link href={`${here}/laporan`} className="inline-flex h-10 items-center gap-2 rounded-xl border border-line bg-surface px-3 text-sm font-semibold"><FileBarChart size={16} /> Laporan kelas</Link>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-surface"><div className="h-full bg-accent" style={{ width: `${prog.total ? Math.round((prog.attended / prog.total) * 100) : 0}%` }} /></div>
            {certEnabled && (prog.certificate ? (
              <button onClick={() => supabase && downloadCertificate(supabase, prog.certificate!).catch((e) => toast(friendlyError(e), "error"))}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-accent px-4 text-sm font-semibold text-accent-fg"><Award size={16} /> Unduh sertifikat</button>
            ) : done ? (
              <button onClick={claim} disabled={busy} className="inline-flex h-10 items-center gap-2 rounded-xl bg-accent px-4 text-sm font-semibold text-accent-fg">
                {busy ? <Loader2 size={16} className="animate-spin" /> : <Award size={16} />} Ambil sertifikat
              </button>
            ) : <p className="text-xs text-muted">Sertifikat terbuka setelah hadir di semua pertemuan. Berhalangan? Minta hadir susulan ke pengurus.</p>)}
          </div>
        )}
        {isPengurus && !member && user && <p className="mt-2 text-xs text-muted">Kamu pengurus: bisa melihat laporan & materi tanpa bergabung. <Link href={`${here}/laporan`} className="text-accent underline">Laporan kelas</Link></p>}
      </section>

      {materials.length > 0 && (
        <section className="mt-8" aria-labelledby="materi-kelas">
          <h2 id="materi-kelas" className="text-xl font-bold">Materi kelas</h2>
          <div className="mt-3"><MaterialList items={materials} canDownload={canPrivate} loginNext={here} /></div>
        </section>
      )}

      <section className="mt-10" aria-labelledby="karya">
        <div className="flex items-center justify-between gap-3">
          <h2 id="karya" className="text-xl font-bold">Karya peserta</h2>
          {member && <a href="#tambah-karya" className="inline-flex items-center gap-1 text-sm text-accent"><Plus size={15} /> Tambah karya</a>}
        </div>
        <div className="mt-3"><WorksGallery classId={classId} canAdd={member} /></div>
      </section>

      <section className="mt-10" aria-labelledby="ulasan">
        <h2 id="ulasan" className="text-xl font-bold">Ulasan akhir kelas</h2>
        <div className="mt-3">
          <ReviewThread classId={classId} sessionId={null} canReview={member} canReply={canPrivate} loginNext={here}
            reviewHint={user && !member ? "Hanya peserta terdaftar yang bisa memberi ulasan." : undefined} />
        </div>
      </section>
    </>
  );
}
