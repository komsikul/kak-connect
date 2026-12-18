import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getServerSupabase } from "@/lib/supabase/server";
import { ReportView } from "@/components/ReportView";

export const metadata: Metadata = { title: "Laporan kelas", robots: { index: false } };

export default async function ClassReportPage(props: PageProps<"/kelas/[slug]/laporan">) {
  const { slug } = await props.params;
  const supabase = await getServerSupabase();
  if (!supabase || !/^[a-z0-9-]{1,80}$/.test(slug)) notFound();
  const { data } = await supabase.from("classes").select("id").eq("slug", slug).maybeSingle();
  if (!data) notFound();
  return <ReportView classId={(data as { id: string }).id} sessionId={null} backHref={`/kelas/${slug}`} />;
}
