import type { Metadata } from "next";
import Link from "next/link";
import { BadgeCheck, ShieldAlert } from "lucide-react";
import { getServerSupabase } from "@/lib/supabase/server";
import { formatDateId } from "@/lib/kegiatan";
import { SiteFooter } from "@/components/SiteFooter";

export const metadata: Metadata = { title: "Verifikasi Sertifikat", robots: { index: false } };

type V = { serial: string; name_on_cert: string; issued_at: string; event_title: string; event_kind: string; event_number: number | null; event_date: string | null; event_slug: string; source?: string };

export default async function VerifyPage(props: PageProps<"/sertifikat/[serial]">) {
  const { serial: raw } = await props.params;
  const serial = decodeURIComponent(raw).toUpperCase();
  const supabase = await getServerSupabase();
  let row: V | null = null;
  if (supabase && /^[A-Z0-9-]{8,40}$/.test(serial)) {
    const { data } = await supabase.rpc("verify_certificate", { p_serial: serial });
    row = (data as V[] | null)?.[0] ?? null;
  }
  const isKelas = row?.source === "kelas";
  const label = row ? (row.event_number ? `Webinar #${row.event_number}: ${row.event_title}` : row.event_title) : "";
  return (
    <main className="pb-safe">
      <div className="mx-auto max-w-xl px-4 py-10">
        {row ? (
          <div className="rounded-3xl border border-success/40 bg-surface p-6 text-center">
            <BadgeCheck size={48} className="mx-auto text-success" />
            <h1 className="mt-3 text-2xl font-extrabold">Sertifikat asli</h1>
            <p className="mt-1 text-sm text-muted">Diterbitkan oleh Komunitas Akselerasi Kuliah melalui KAK Connect.</p>
            <dl className="mt-6 space-y-3 text-left text-sm">
              <div><dt className="text-muted">Nama</dt><dd className="text-lg font-bold">{row.name_on_cert}</dd></div>
              <div><dt className="text-muted">{isKelas ? "Kelas" : "Kegiatan"}</dt><dd className="font-semibold"><Link href={`/${isKelas ? "kelas" : "kegiatan"}/${row.event_slug}`} className="hover:underline">{label}</Link></dd></div>
              {row.event_date && <div><dt className="text-muted">{isKelas ? "Tanggal selesai" : "Tanggal kegiatan"}</dt><dd>{formatDateId(row.event_date)}</dd></div>}
              <div><dt className="text-muted">Nomor sertifikat</dt><dd className="font-mono">{row.serial}</dd></div>
            </dl>
          </div>
        ) : (
          <div className="rounded-3xl border border-danger/40 bg-surface p-6 text-center">
            <ShieldAlert size={48} className="mx-auto text-danger" />
            <h1 className="mt-3 text-2xl font-extrabold">Sertifikat tidak ditemukan</h1>
            <p className="mt-2 text-sm text-muted">Nomor <span className="font-mono">{serial}</span> tidak terdaftar di KAK Connect. Periksa kembali penulisannya, atau hubungi pengurus KAK bila kamu menerima sertifikat ini dari pihak lain.</p>
          </div>
        )}
        <p className="mt-6 text-center text-sm"><Link href="/sertifikat" className="text-accent hover:underline">Cek sertifikat lain</Link></p>
      </div>
      <SiteFooter />
    </main>
  );
}
