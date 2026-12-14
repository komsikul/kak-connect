"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Award, CalendarCheck, ExternalLink, Loader2 } from "lucide-react";
import { useAuth } from "./AuthProvider";
import { useToast } from "./Toast";
import { friendlyError } from "@/lib/utils";
import { buildCertificatePdf, certFilename, downloadPdf } from "@/lib/certificate";
import type { CertificatePrint } from "@/lib/types";

/** Unduh PDF sertifikat dari nomor seri (dipakai di halaman kegiatan & "Sertifikat saya"). */
export async function downloadCertificate(supabase: NonNullable<ReturnType<typeof useAuth>["supabase"]>, serial: string) {
  const { data, error } = await supabase.rpc("certificate_print_data", { p_serial: serial });
  if (error) throw error;
  const row = (data as CertificatePrint[] | null)?.[0];
  if (!row) throw new Error("Sertifikat tidak ditemukan.");
  const bytes = await buildCertificatePdf(row, window.location.origin);
  downloadPdf(bytes, certFilename(row));
}

export function EventActions({ eventId, slug, upcoming, registrationUrl, certEnabled }: {
  eventId: string; slug: string; upcoming: boolean; registrationUrl: string | null; certEnabled: boolean;
}) {
  const { supabase, user, profile, loading } = useAuth();
  const toast = useToast();
  const [count, setCount] = useState<number | null>(null);
  const [going, setGoing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [mySerial, setMySerial] = useState<string | null>(null);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [claiming, setClaiming] = useState(false);

  const load = useCallback(async () => {
    if (!supabase) return;
    const { data } = await supabase.rpc("event_rsvp_count", { p_event: eventId });
    setCount(typeof data === "number" ? data : 0);
    if (user) {
      const [{ data: r }, { data: c }] = await Promise.all([
        supabase.from("event_rsvps").select("id").eq("event_id", eventId).eq("user_id", user.id).maybeSingle(),
        supabase.from("certificates").select("serial").eq("event_id", eventId).eq("user_id", user.id).maybeSingle(),
      ]);
      setGoing(Boolean(r));
      setMySerial((c as { serial: string } | null)?.serial ?? null);
    }
  }, [supabase, user, eventId]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load(); }, [load]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { if (profile?.display_name && !name) setName(profile.display_name); }, [profile?.display_name, name]);

  const toggleRsvp = async () => {
    if (!supabase || !user) return;
    setBusy(true);
    const { error } = going
      ? await supabase.from("event_rsvps").delete().eq("event_id", eventId).eq("user_id", user.id)
      : await supabase.from("event_rsvps").insert({ event_id: eventId });
    setBusy(false);
    if (error) return toast(friendlyError(error), "error");
    toast(going ? "Tanda ikut dibatalkan." : "Tercatat! Sampai jumpa di acara 🙌", "success");
    load();
  };

  const claim = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setClaiming(true);
    try {
      const { data, error } = await supabase.rpc("claim_certificate", { p_event: eventId, p_code: code.trim(), p_name: name });
      if (error) throw error;
      const out = data as { ok: boolean; serial?: string; error?: string; already?: boolean };
      if (!out.ok || !out.serial) { toast(out.error ?? "Gagal mengambil sertifikat.", "error"); return; }
      setMySerial(out.serial);
      await downloadCertificate(supabase, out.serial);
      toast(out.already ? "Sertifikatmu sudah ada, diunduh ulang." : "Sertifikat berhasil dibuat dan diunduh 🎉", "success");
    } catch (err) {
      toast(friendlyError(err), "error");
    } finally {
      setClaiming(false);
    }
  };

  const redownload = async () => {
    if (!supabase || !mySerial) return;
    setClaiming(true);
    try { await downloadCertificate(supabase, mySerial); } catch (err) { toast(friendlyError(err), "error"); } finally { setClaiming(false); }
  };

  if (!upcoming && !certEnabled) return null;
  const loginHref = `/masuk?next=${encodeURIComponent(`/kegiatan/${slug}`)}`;

  return (
    <div className="mt-6 space-y-4">
      {upcoming && (
        <section className="rounded-2xl border border-accent/40 bg-accent-soft p-4" aria-labelledby="ikut">
          <h2 id="ikut" className="flex items-center gap-2 font-bold"><CalendarCheck size={18} className="text-accent" /> Akan datang</h2>
          <p className="mt-1 text-sm text-muted">
            {count === null ? "…" : count === 0 ? "Jadilah yang pertama menandai ikut." : `${count} orang menandai akan ikut.`}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {loading ? null : user ? (
              <button onClick={toggleRsvp} disabled={busy} className={going ? "h-10 rounded-xl border border-line bg-surface px-4 text-sm font-semibold" : "h-10 rounded-xl bg-accent px-4 text-sm font-semibold text-accent-fg"}>
                {going ? "✓ Saya ikut (batalkan)" : "Saya ikut"}
              </button>
            ) : (
              <Link href={loginHref} className="inline-flex h-10 items-center rounded-xl bg-accent px-4 text-sm font-semibold text-accent-fg">Masuk untuk menandai ikut</Link>
            )}
            {registrationUrl && (
              <a href={registrationUrl} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-line bg-surface px-4 text-sm font-semibold">
                Pendaftaran resmi <ExternalLink size={14} />
              </a>
            )}
          </div>
          <p className="mt-2 text-xs text-muted">Menandai ikut tidak membagikan nomor HP atau emailmu.</p>
        </section>
      )}

      {certEnabled && (
        <section className="rounded-2xl border border-line bg-surface p-4" aria-labelledby="sertifikat">
          <h2 id="sertifikat" className="flex items-center gap-2 font-bold"><Award size={18} className="text-accent" /> Sertifikat peserta</h2>
          {loading ? <div className="skeleton mt-3 h-10" /> : !user ? (
            <>
              <p className="mt-1 text-sm text-muted">Masuk dulu, lalu masukkan kode hadir yang disebutkan saat acara.</p>
              <Link href={loginHref} className="mt-3 inline-flex h-10 items-center rounded-xl bg-accent px-4 text-sm font-semibold text-accent-fg">Masuk</Link>
            </>
          ) : mySerial ? (
            <>
              <p className="mt-1 text-sm text-muted">Sertifikatmu sudah terbit dengan nomor <strong className="text-fg">{mySerial}</strong>.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button onClick={redownload} disabled={claiming} className="inline-flex h-10 items-center gap-2 rounded-xl bg-accent px-4 text-sm font-semibold text-accent-fg">
                  {claiming && <Loader2 size={16} className="animate-spin" />} Unduh PDF
                </button>
                <Link href={`/sertifikat/${mySerial}`} className="inline-flex h-10 items-center rounded-xl border border-line px-4 text-sm">Halaman verifikasi</Link>
              </div>
            </>
          ) : (
            <form onSubmit={claim} className="mt-2 space-y-3">
              <p className="text-sm text-muted">Masukkan <strong className="text-fg">kode hadir</strong> yang disebutkan moderator di akhir acara. Cek ejaan namamu karena nama tidak bisa diubah sendiri setelah sertifikat terbit.</p>
              <label className="block text-sm">Kode hadir
                <input value={code} onChange={(e) => setCode(e.target.value.replace(/[^A-Za-z0-9]/g, "").slice(0, 32))} autoCapitalize="characters" autoComplete="off"
                  className="mt-1 h-11 w-full rounded-xl border border-line bg-bg px-3 font-mono tracking-widest outline-none focus:border-accent" placeholder="Mis. SKRIPSI6" />
              </label>
              <label className="block text-sm">Nama di sertifikat (lengkap dengan gelar bila ada)
                <input value={name} onChange={(e) => setName(e.target.value.slice(0, 100))}
                  className="mt-1 h-11 w-full rounded-xl border border-line bg-bg px-3 outline-none focus:border-accent" />
              </label>
              <button disabled={claiming || code.length < 4 || name.trim().length < 3} className="inline-flex h-11 items-center gap-2 rounded-xl bg-accent px-5 text-sm font-semibold text-accent-fg disabled:opacity-50">
                {claiming && <Loader2 size={16} className="animate-spin" />} Ambil Sertifikat
              </button>
            </form>
          )}
        </section>
      )}
    </div>
  );
}
