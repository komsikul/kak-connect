import Link from "next/link";
import { ExternalLink, Megaphone, Pin } from "lucide-react";
import { RichText } from "./RichText";
import type { Announcement } from "@/lib/types";
import { timeAgo } from "@/lib/utils";

export function AnnouncementCard({ a, compact = false }: { a: Announcement; compact?: boolean }) {
  const internal = a.link_url?.startsWith("/");
  const external = a.link_url && /^https?:\/\//.test(a.link_url);
  return (
    <article className="rounded-2xl border border-line bg-surface p-5">
      <p className="flex items-center gap-2 text-xs text-muted">
        {a.is_pinned ? <Pin size={13} className="text-accent" /> : <Megaphone size={13} className="text-accent" />}
        Pengumuman resmi · {timeAgo(a.created_at)}
      </p>
      <h3 className="mt-2 text-lg font-bold">{a.title}</h3>
      <div className={compact ? "mt-1 line-clamp-3 text-sm text-muted" : "mt-2 text-[15px] leading-relaxed"}>
        <RichText text={a.body} />
      </div>
      {a.link_url && (internal ? (
        <Link href={a.link_url} className="mt-3 inline-flex h-10 items-center rounded-xl bg-accent px-4 text-sm font-semibold text-accent-fg">{a.link_label || "Lihat"}</Link>
      ) : external ? (
        <a href={a.link_url} target="_blank" rel="noopener noreferrer nofollow" className="mt-3 inline-flex h-10 items-center gap-1.5 rounded-xl bg-accent px-4 text-sm font-semibold text-accent-fg">
          {a.link_label || "Buka tautan"} <ExternalLink size={14} />
        </a>
      ) : null)}
    </article>
  );
}
