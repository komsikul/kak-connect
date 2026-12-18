"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Award, Loader2, ShieldCheck } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { useToast } from "@/components/Toast";
import { downloadCertificate } from "@/components/EventActions";
import { formatDateId } from "@/lib/kegiatan";
import { friendlyError } from "@/lib/utils";

type Row = { serial: string; name_on_cert: string; issued_at: string; events: { title: string; number: number | null; kind: string; event_date: string; slug: string } | null; classes: { title: string; slug: string; end_date: string | null } | null };

export function MyCertificates() {
  const { supabase, user, loading } = useAuth();
  const toast = useToast();
  const router = useRouter();
  const [rows, setRows] = useState<Row[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [serial, setSerial] = useState("");

  const load = useCallback(async () => {
    if (!supabase || !user) return;
    const { data, error } = await supabase.from("certificates")
      .select("serial, name_on_cert, issued_at, events(title, number, kind, event_date, slug), classes(title, slug, end_date)")
      .eq("user_id", user.id).order("issued_at", { ascending: false });
    if (error) return toast(friendlyError(error), "error");
    setRows((data as unknown as Row[]) ?? []);
  }, [supabase, user, toast]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load(); }, [load]);

  const download = async (s: string) => {
    if (!supabase) return;
    setBusy(s);
    try { await downloadCertificate(supabase, s); } catch (e) { toast(friendlyError(e), "error"); } finally { setBusy(null); }
  };

  const check = (e: React.FormEvent) => {
    e.preventDefault();
    const s = serial.trim().toUpperCase();
    if (/^[A-Z0-9-]{8,40}$/.test(s)) router.push(`/sertifikat/${encodeURIComponent(s)}`);
    else toast("Nomor sertifikat tidak valid.", "error");
  };

  return (
    <>
      <form onSubmit={check} className="mt-6 rounded-2xl border border-line bg-surface p-4">
        <label className="flex items-center gap-2 text-sm font-semibold"><ShieldCheck size={16} className="text-accent" /> Cek keaslian sertifikat</label>
        <div className="mt-2 flex gap-2">
          <input value={serial} onChange={(e) => setSerial(e.target.value)} placeholder="KAK-2026-W06-XXXXXXXX"
            className="h-11 flex-1 rounded-xl border border-line bg-bg px-3 font-mono text-sm uppercase outline-none focus:border-accent" />
          <button className="h-11 rounded-xl bg-accent px-4 text-sm font-semibold text-accent-fg">Cek</button>
        </div>
      </form>

      <section className="mt-8" aria-labelledby="punyaku">
        <h2 id="punyaku" className="font-bold">Sertifikat saya</h2>
        {loading ? <div className="skeleton mt-3 h-24" /> : !user ? (
          <p className="mt-2 text-sm text-muted"><Link href="/masuk?next=/sertifikat" className="text-accent underline">Masuk</Link> untuk melihat sertifikatmu.</p>
        ) : rows === null ? <div className="skeleton mt-3 h-24" /> : rows.length === 0 ? (
          <p className="mt-2 text-sm text-muted">Belum ada. Sertifikat bisa diambil di halaman kegiatan (dengan kode hadir) atau di halaman kelas setelah hadir di semua pertemuan.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {rows.map((r) => (
              <li key={r.serial} className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-surface p-4 text-sm">
                <Award size={20} className="shrink-0 text-accent" />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">{r.events ? (r.events.number ? `Webinar #${r.events.number}: ${r.events.title}` : r.events.title) : r.classes ? `Kelas: ${r.classes.title}` : "Kegiatan"}</p>
                  <p className="text-xs text-muted">{r.events ? formatDateId(r.events.event_date, false) : r.classes?.end_date ? formatDateId(r.classes.end_date, false) : ""} · {r.serial}</p>
                </div>
                <button onClick={() => download(r.serial)} disabled={busy === r.serial} className="inline-flex h-9 items-center gap-2 rounded-lg bg-accent px-3 font-semibold text-accent-fg">
                  {busy === r.serial && <Loader2 size={14} className="animate-spin" />} Unduh PDF
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
