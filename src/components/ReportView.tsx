"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, Printer } from "lucide-react";
import { useAuth } from "./AuthProvider";
import { SUPABASE_URL } from "@/lib/config";
import { formatDateId, safeImageUrl } from "@/lib/kegiatan";
import { friendlyError } from "@/lib/utils";
import { fmtStars } from "@/lib/kelas";

type Common = { report_code: string; members: number; class: { title: string; subtitle: string | null; organizer: string | null; location: string | null; start_date?: string | null; end_date?: string | null; description?: string | null } };
type SessionReport = Common & {
  kind: "session";
  session: { number: number; title: string; date: string | null; time: string | null; summary: string | null; report: string | null; photos: string[] };
  attendance: Array<{ name: string; kind: "hadir" | "susulan" }>;
  rating: { avg: number | null; count: number };
  comments: Array<{ name: string; stars: number; body: string }>;
  materials: Array<{ title: string; kind: string }>;
};
type ClassReport = Common & {
  kind: "class";
  sessions: Array<{ number: number; title: string; date: string | null; present: number; avg: number | null; reviews: number }>;
  final_rating: { avg: number | null; count: number };
  final_comments: Array<{ name: string; stars: number; body: string }>;
  works: number; certificates: number;
};

function Stars({ v }: { v: number | null }) {
  return <>{v ? `${"★".repeat(Math.round(v))}${"☆".repeat(5 - Math.round(v))} ${fmtStars(v)}` : "–"}</>;
}

/** Laporan siap cetak (Cetak → Simpan sebagai PDF). Hanya untuk peserta terdaftar & pengurus. */
export function ReportView({ classId, sessionId, backHref }: { classId: string; sessionId: string | null; backHref: string }) {
  const { supabase, user, profile, loading } = useAuth();
  const [data, setData] = useState<SessionReport | ClassReport | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [qr, setQr] = useState<string | null>(null);

  useEffect(() => {
    if (!supabase || !user) return;
    (async () => {
      const { data: d, error } = await supabase.rpc("class_report_data", { p_class: classId, p_session: sessionId });
      if (error) { setErr(friendlyError(error)); return; }
      const rep = d as SessionReport | ClassReport;
      setData(rep);
      const QR = await import("qrcode");
      setQr(await QR.toDataURL(`${window.location.origin}/laporan/${rep.report_code}`, { margin: 1, width: 220 }));
    })();
  }, [supabase, user, classId, sessionId]);

  if (loading) return <div className="skeleton mx-auto mt-10 h-64 max-w-3xl" />;
  if (!user) return <p className="mx-auto mt-10 max-w-3xl px-4 text-sm">Laporan hanya untuk peserta terdaftar. <Link href={`/masuk?next=${encodeURIComponent(backHref + "/laporan")}`} className="text-accent underline">Masuk</Link></p>;
  if (err) return <p className="mx-auto mt-10 max-w-3xl px-4 text-sm text-danger">{err}</p>;
  if (!data) return <div className="skeleton mx-auto mt-10 h-64 max-w-3xl" />;

  const printed = `${profile?.display_name ?? "Peserta"} · ${new Date().toLocaleString("id-ID", { dateStyle: "long", timeStyle: "short", timeZone: "Asia/Jakarta" })} WIB`;

  return (
    <main className="pb-safe px-4 py-6">
      <div className="no-print mx-auto mb-4 flex max-w-3xl flex-wrap items-center gap-2">
        <Link href={backHref} className="inline-flex items-center gap-1 text-sm text-muted hover:text-fg"><ArrowLeft size={16} /> Kembali</Link>
        <button onClick={() => window.print()} className="ml-auto inline-flex h-10 items-center gap-2 rounded-xl bg-accent px-4 text-sm font-semibold text-accent-fg">
          <Printer size={16} /> Cetak / Simpan PDF
        </button>
        <p className="w-full text-xs text-muted">Di jendela cetak, pilih <strong>“Simpan sebagai PDF”</strong> untuk mengunduh.</p>
      </div>

      <article className="print-sheet mx-auto max-w-3xl rounded-2xl border border-line bg-white p-8 text-[13.5px] leading-relaxed text-neutral-900 shadow-sm">
        <div className="flex items-center gap-4 border-b-2 border-neutral-800 pb-3" style={{ display: "flex" }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo-kak-800.png" alt="" className="h-14 w-14" />
          <div className="flex-1">
            <p className="text-lg font-extrabold tracking-wide">KOMUNITAS AKSELERASI KULIAH</p>
            <p className="text-xs">Instagram @komsikul · komsikul.netlify.app · komunitasakselerasikuliah@gmail.com</p>
          </div>
        </div>

        <h1 className="mt-5 text-center text-xl font-extrabold uppercase">
          {data.kind === "session" ? `Laporan Pertemuan ${data.session.number}` : "Laporan Kegiatan Kelas"}
        </h1>
        <p className="text-center text-xs">No. Laporan: <strong className="font-mono">{data.report_code}</strong></p>

        <table className="mt-5 w-full text-left text-[13px]">
          <tbody>
            <tr><td className="w-40 py-0.5 align-top">Kelas</td><td className="py-0.5">: {data.class.title}</td></tr>
            {data.class.organizer && <tr><td className="py-0.5">Penyelenggara</td><td>: {data.class.organizer}</td></tr>}
            {data.class.location && <tr><td className="py-0.5">Lokasi</td><td>: {data.class.location}</td></tr>}
            {data.kind === "session" ? (
              <>
                <tr><td className="py-0.5 align-top">Pertemuan</td><td>: {data.session.number}. {data.session.title}</td></tr>
                <tr><td className="py-0.5">Tanggal</td><td>: {data.session.date ? formatDateId(data.session.date) : "–"}{data.session.time ? `, ${data.session.time}` : ""}</td></tr>
                <tr><td className="py-0.5">Kehadiran</td><td>: {data.attendance.length} dari {data.members} peserta terdaftar</td></tr>
                <tr><td className="py-0.5">Penilaian peserta</td><td>: <Stars v={data.rating.avg} /> ({data.rating.count} ulasan)</td></tr>
              </>
            ) : (
              <>
                <tr><td className="py-0.5">Periode</td><td>: {data.class.start_date ? formatDateId(data.class.start_date, false) : "–"} – {data.class.end_date ? formatDateId(data.class.end_date, false) : "–"}</td></tr>
                <tr><td className="py-0.5">Peserta terdaftar</td><td>: {data.members} orang</td></tr>
                <tr><td className="py-0.5">Jumlah pertemuan</td><td>: {data.sessions.length}</td></tr>
                <tr><td className="py-0.5">Penilaian akhir</td><td>: <Stars v={data.final_rating.avg} /> ({data.final_rating.count} ulasan)</td></tr>
                <tr><td className="py-0.5">Karya / sertifikat</td><td>: {data.works} karya · {data.certificates} sertifikat terbit</td></tr>
              </>
            )}
          </tbody>
        </table>

        {data.kind === "session" ? (
          <>
            {(data.session.report || data.session.summary) && (
              <section className="print-break mt-5"><h2 className="font-bold">A. Uraian Kegiatan</h2>
                <p className="mt-1 whitespace-pre-line">{data.session.report || data.session.summary}</p></section>
            )}
            {data.materials.length > 0 && (
              <section className="print-break mt-4"><h2 className="font-bold">B. Materi yang Digunakan</h2>
                <ol className="ml-5 mt-1 list-decimal">{data.materials.map((m, i) => <li key={i}>{m.title} ({m.kind})</li>)}</ol></section>
            )}
            <section className="print-break mt-4"><h2 className="font-bold">C. Daftar Hadir</h2>
              {data.attendance.length === 0 ? <p>–</p> : (
                <table className="mt-1 w-full border-collapse text-[12.5px]">
                  <thead><tr><th className="border border-neutral-400 px-2 py-1 text-left">No</th><th className="border border-neutral-400 px-2 py-1 text-left">Nama</th><th className="border border-neutral-400 px-2 py-1 text-left">Keterangan</th></tr></thead>
                  <tbody>{data.attendance.map((a, i) => (
                    <tr key={i}><td className="border border-neutral-400 px-2 py-0.5">{i + 1}</td><td className="border border-neutral-400 px-2 py-0.5">{a.name}</td><td className="border border-neutral-400 px-2 py-0.5">{a.kind === "susulan" ? "Hadir (susulan)" : "Hadir"}</td></tr>
                  ))}</tbody>
                </table>
              )}
            </section>
            {data.comments.length > 0 && (
              <section className="print-break mt-4"><h2 className="font-bold">D. Ulasan Peserta</h2>
                <ul className="mt-1 space-y-1">{data.comments.map((c, i) => <li key={i}><strong>{c.name}</strong> ({"★".repeat(c.stars)}): {c.body}</li>)}</ul></section>
            )}
            {(data.session.photos ?? []).length > 0 && (
              <section className="print-break mt-4"><h2 className="font-bold">E. Dokumentasi</h2>
                <div className="mt-2 grid grid-cols-3 gap-2">
                  {data.session.photos.map((p) => safeImageUrl(p, SUPABASE_URL)).filter(Boolean).slice(0, 9).map((p) => (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img key={p} src={p!} alt="" className="aspect-[4/3] w-full rounded object-cover" />
                  ))}
                </div></section>
            )}
          </>
        ) : (
          <>
            {data.class.description && <section className="print-break mt-5"><h2 className="font-bold">A. Gambaran Kelas</h2><p className="mt-1 whitespace-pre-line">{data.class.description}</p></section>}
            <section className="print-break mt-4"><h2 className="font-bold">B. Rekap Pertemuan</h2>
              <table className="mt-1 w-full border-collapse text-[12.5px]">
                <thead><tr>{["No", "Pertemuan", "Tanggal", "Hadir", "Rating"].map((h) => <th key={h} className="border border-neutral-400 px-2 py-1 text-left">{h}</th>)}</tr></thead>
                <tbody>{data.sessions.map((s) => (
                  <tr key={s.number}>
                    <td className="border border-neutral-400 px-2 py-0.5">{s.number}</td>
                    <td className="border border-neutral-400 px-2 py-0.5">{s.title}</td>
                    <td className="border border-neutral-400 px-2 py-0.5">{s.date ? formatDateId(s.date, false) : "–"}</td>
                    <td className="border border-neutral-400 px-2 py-0.5">{s.present}/{data.members}</td>
                    <td className="border border-neutral-400 px-2 py-0.5">{s.avg ? `${fmtStars(s.avg)} (${s.reviews})` : "–"}</td>
                  </tr>
                ))}</tbody>
              </table></section>
            {data.final_comments.length > 0 && (
              <section className="print-break mt-4"><h2 className="font-bold">C. Ulasan Akhir Peserta</h2>
                <ul className="mt-1 space-y-1">{data.final_comments.map((c, i) => <li key={i}><strong>{c.name}</strong> ({"★".repeat(c.stars)}): {c.body}</li>)}</ul></section>
            )}
          </>
        )}

        <div className="print-break mt-8 flex items-end justify-between gap-4 border-t border-neutral-300 pt-3 text-[11px]" style={{ display: "flex" }}>
          <div>
            <p>Dicetak oleh: <strong>{printed}</strong></p>
            <p>Laporan dibuat otomatis oleh KAK Connect dari data kehadiran dan ulasan peserta.</p>
            <p>Periksa keaslian: {typeof window !== "undefined" ? window.location.host : ""}/laporan/{data.report_code}</p>
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {qr && <img src={qr} alt="QR verifikasi laporan" className="h-20 w-20" />}
        </div>
      </article>
    </main>
  );
}
