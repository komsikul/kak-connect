import type { Metadata } from "next";
import Link from "next/link";
import { BadgeCheck, ShieldAlert } from "lucide-react";
import { getServerSupabase } from "@/lib/supabase/server";
import { formatDateId } from "@/lib/kegiatan";
import { SiteFooter } from "@/components/SiteFooter";

export const metadata: Metadata = { title: "Verifikasi Laporan", robots: { index: false } };

type V = { class_title: string; class_slug: string; session_number: number | null; session_title: string | null; session_date: string | null };

export default async function VerifyReport(props: PageProps<"/laporan/[kode]">) {
  const { kode } = await props.params;
  const code = decodeURIComponent(kode).toUpperCase();
  const supabase = await getServerSupabase();
  let row: V | null = null;
  if (supabase && /^[A-Z0-9]{6,20}$/.test(code)) {
    const { data } = await supabase.rpc("verify_report", { p_code: code });
    row = (data as V[] | null)?.[0] ?? null;
  }
  return (
    <main className="pb-safe">
      <div className="mx-auto max-w-xl px-4 py-10">
        {row ? (
          <div className="rounded-3xl border border-success/40 bg-surface p-6 text-center">
            <BadgeCheck size={48} className="mx-auto text-success" />
            <h1 className="mt-3 text-2xl font-extrabold">Laporan asli</h1>
            <p className="mt-1 text-sm text-muted">Diterbitkan oleh Komunitas Akselerasi Kuliah melalui KAK Connect.</p>
            <dl className="mt-6 space-y-3 text-left text-sm">
              <div><dt className="text-muted">Kelas</dt><dd className="font-semibold"><Link href={`/kelas/${row.class_slug}`} className="hover:underline">{row.class_title}</Link></dd></div>
              <div><dt className="text-muted">Jenis</dt><dd>{row.session_number ? `Laporan pertemuan ${row.session_number}: ${row.session_title}` : "Laporan keseluruhan kelas"}</dd></div>
              {row.session_date && <div><dt className="text-muted">Tanggal</dt><dd>{formatDateId(row.session_date)}</dd></div>}
              <div><dt className="text-muted">Nomor laporan</dt><dd className="font-mono">{code}</dd></div>
            </dl>
            <p className="mt-5 text-xs text-muted">Isi lengkap laporan hanya bisa dibuka peserta terdaftar dan pengurus.</p>
          </div>
        ) : (
          <div className="rounded-3xl border border-danger/40 bg-surface p-6 text-center">
            <ShieldAlert size={48} className="mx-auto text-danger" />
            <h1 className="mt-3 text-2xl font-extrabold">Laporan tidak ditemukan</h1>
            <p className="mt-2 text-sm text-muted">Nomor <span className="font-mono">{code}</span> tidak terdaftar di KAK Connect.</p>
          </div>
        )}
      </div>
      <SiteFooter />
    </main>
  );
}
