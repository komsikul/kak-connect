import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { getServerSupabase } from "@/lib/supabase/server";
import { NotConfigured } from "@/components/NotConfigured";
import { SiteFooter } from "@/components/SiteFooter";
import type { ForumCategory, ForumReply, ForumTopic, PublicProfile } from "@/lib/types";
import { TopicView } from "./TopicView";

const UUID = /^[0-9a-f-]{36}$/i;

async function loadTopic(id: string) {
  const supabase = await getServerSupabase();
  if (!supabase || !UUID.test(id)) return { supabase, topic: null };
  const { data } = await supabase.from("forum_topics").select("*").eq("id", id).maybeSingle();
  return { supabase, topic: data as ForumTopic | null };
}

export async function generateMetadata(props: PageProps<"/forum/t/[id]">): Promise<Metadata> {
  const { id } = await props.params;
  const { topic } = await loadTopic(id);
  if (!topic) return { title: "Topik" };
  return { title: topic.title, description: topic.body.slice(0, 160) };
}

export default async function TopicPage(props: PageProps<"/forum/t/[id]">) {
  const { id } = await props.params;
  const { supabase, topic } = await loadTopic(id);
  if (!supabase) return <main className="px-4 py-10"><NotConfigured feature="Forum" /></main>;
  if (!topic) notFound();

  const [{ data: replies }, { data: cat }] = await Promise.all([
    supabase.from("forum_replies").select("*").eq("topic_id", topic.id).order("created_at").limit(500),
    supabase.from("forum_categories").select("*").eq("id", topic.category_id).maybeSingle(),
  ]);
  const list = (replies as ForumReply[]) ?? [];
  const ids = Array.from(new Set([topic.user_id, ...list.map((r) => r.user_id)].filter(Boolean))) as string[];
  const { data: profs } = ids.length ? await supabase.from("profile_public").select("*").in("id", ids) : { data: [] };

  return (
    <main className="pb-safe">
      <TopicView
        topic={topic}
        replies={list}
        category={cat as ForumCategory | null}
        profiles={Object.fromEntries(((profs as PublicProfile[]) ?? []).map((p) => [p.id, p]))}
      />
      <SiteFooter />
    </main>
  );
}
