import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getServerSupabase } from "@/lib/supabase/server";
import { ReportView } from "@/components/ReportView";

export const metadata: Metadata = { title: "Laporan pertemuan", robots: { index: false } };

export default async function SessionReportPage(props: PageProps<"/kelas/[slug]/[n]/laporan">) {
  const { slug, n } = await props.params;
  const num = Number(n);
  const supabase = await getServerSupabase();
  if (!supabase || !/^[a-z0-9-]{1,80}$/.test(slug) || !Number.isInteger(num)) notFound();
  const { data: c } = await supabase.from("classes").select("id").eq("slug", slug).maybeSingle();
  if (!c) notFound();
  const { data: s } = await supabase.from("class_sessions").select("id").eq("class_id", (c as { id: string }).id).eq("number", num).maybeSingle();
  if (!s) notFound();
  return <ReportView classId={(c as { id: string }).id} sessionId={(s as { id: string }).id} backHref={`/kelas/${slug}/${num}`} />;
}
