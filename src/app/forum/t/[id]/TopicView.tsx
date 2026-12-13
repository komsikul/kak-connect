"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { ArrowLeft, CheckCircle2, CornerDownRight, Flag, Lock, Pencil, Pin, Trash2, Unlock } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { Avatar } from "@/components/Avatar";
import { ReportDialog } from "@/components/ReportDialog";
import { RichText } from "@/components/RichText";
import { useToast } from "@/components/Toast";
import { cn, friendlyError, looksSensitive, timeAgo } from "@/lib/utils";
import type { ForumCategory, ForumReply, ForumTopic, PublicProfile } from "@/lib/types";

type Props = { topic: ForumTopic; replies: ForumReply[]; category: ForumCategory | null; profiles: Record<string, PublicProfile> };

export function TopicView({ topic, replies, category, profiles }: Props) {
  const { supabase, user, profile, hasRole } = useAuth();
  const router = useRouter();
  const toast = useToast();
  const isMod = hasRole("moderator");
  const isAuthor = Boolean(user && topic.user_id === user.id);
  const canWrite = Boolean(user) && !profile?.is_suspended && !topic.is_locked && !topic.deleted_at;

  const [replyText, setReplyText] = useState("");
  const [replyParent, setReplyParent] = useState<ForumReply | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const [editTitle, setEditTitle] = useState("");
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState<{ type: "forum_topic" | "forum_reply"; id: string } | null>(null);

  const children = useMemo(() => {
    const map = new Map<string | null, ForumReply[]>();
    for (const r of replies) {
      const key = r.parent_reply_id && replies.some((x) => x.id === r.parent_reply_id) ? r.parent_reply_id : null;
      map.set(key, [...(map.get(key) ?? []), r]);
    }
    return map;
  }, [replies]);

  const name = (uid: string | null) => (uid ? profiles[uid]?.display_name ?? "Anggota" : "Pengguna terhapus");
  const run = async (fn: () => PromiseLike<{ error: unknown }>, ok?: string) => {
    if (!supabase) return false;
    setBusy(true);
    const { error } = await fn();
    setBusy(false);
    if (error) { toast(friendlyError(error), "error"); return false; }
    if (ok) toast(ok, "success");
    router.refresh();
    return true;
  };

  const postReply = async (e: React.FormEvent) => {
    e.preventDefault();
    const body = replyText.trim();
    if (!body || !supabase) return;
    if (looksSensitive(body) && !confirm("Balasanmu tampak berisi data pribadi. Forum ini publik. Tetap kirim?")) return;
    const ok = await run(() => supabase.from("forum_replies").insert({ topic_id: topic.id, body, parent_reply_id: replyParent?.id ?? null }), "Balasan terkirim.");
    if (ok) { setReplyText(""); setReplyParent(null); }
  };

  const saveEdit = async (kind: "topic" | "reply", id: string) => {
    if (!supabase) return;
    const ok = kind === "topic"
      ? await run(() => supabase.from("forum_topics").update({ title: editTitle.trim(), body: editText.trim() }).eq("id", id), "Topik diperbarui.")
      : await run(() => supabase.from("forum_replies").update({ body: editText.trim() }).eq("id", id), "Balasan diperbarui.");
    if (ok) setEditingId(null);
  };

  const askReason = (own: boolean) => (own ? (confirm("Hapus tulisan ini?") ? "" : null) : prompt("Alasan penghapusan (dicatat di log audit):"));

  const renderReply = (r: ForumReply, depth: number) => {
    const own = Boolean(user && r.user_id === user.id);
    const p = r.user_id ? profiles[r.user_id] : undefined;
    const isSolution = topic.solution_reply_id === r.id;
    const deleted = Boolean(r.deleted_at);
    return (
      <li key={r.id}>
        <article id={`r-${r.id}`} className={cn("rounded-2xl border bg-surface p-4", isSolution ? "border-success/60" : "border-line")}>
          {isSolution && <p className="mb-2 inline-flex items-center gap-1 text-xs font-semibold text-success"><CheckCircle2 size={14} /> Ditandai sebagai solusi</p>}
          <header className="flex items-center gap-2 text-sm">
            <Avatar name={p?.display_name} avatar={p?.avatar} mode={p?.avatar_mode} seed={r.user_id ?? r.id} size={28} />
            <span className="font-semibold">{name(r.user_id)}</span>
            <span className="text-xs text-muted">{timeAgo(r.created_at)}{r.edited_at && !deleted ? " · diedit" : ""}</span>
          </header>
          {editingId === r.id ? (
            <div className="mt-2 space-y-2">
              <textarea value={editText} onChange={(e) => setEditText(e.target.value)} rows={4} maxLength={10000}
                className="w-full rounded-xl border border-line bg-surface-2 p-3 outline-none focus:border-accent" />
              <div className="flex justify-end gap-2 text-sm">
                <button onClick={() => setEditingId(null)} className="h-9 rounded-lg px-3 hover:bg-surface-2">Batal</button>
                <button onClick={() => saveEdit("reply", r.id)} disabled={busy} className="h-9 rounded-lg bg-accent px-3 font-semibold text-accent-fg">Simpan</button>
              </div>
            </div>
          ) : (
            <div className={cn("mt-2 text-[15px] leading-relaxed", deleted && "italic text-muted")}>
              {deleted ? "Balasan ini telah dihapus." : <RichText text={r.body} />}
            </div>
          )}
          {!deleted && editingId !== r.id && (
            <div className="mt-3 flex flex-wrap gap-1 text-xs">
              {canWrite && depth < 3 && <ActBtn onClick={() => { setReplyParent(r); document.getElementById("reply-box")?.focus(); }}><CornerDownRight size={14} /> Balas</ActBtn>}
              {(isAuthor || isMod) && !topic.deleted_at && (
                <ActBtn onClick={() => run(() => supabase!.rpc("forum_mark_solution", { p_topic: topic.id, p_reply: isSolution ? null : r.id }), isSolution ? "Tanda solusi dilepas." : "Ditandai sebagai solusi.")}>
                  <CheckCircle2 size={14} /> {isSolution ? "Lepas solusi" : "Tandai solusi"}
                </ActBtn>
              )}
              {own && !topic.is_locked && <ActBtn onClick={() => { setEditingId(r.id); setEditText(r.body); }}><Pencil size={14} /> Edit</ActBtn>}
              {(own || isMod) && (
                <ActBtn danger onClick={() => { const reason = askReason(own); if (reason !== null) run(() => supabase!.rpc("forum_delete_reply", { p_reply: r.id, p_reason: reason || null }), "Balasan dihapus."); }}>
                  <Trash2 size={14} /> Hapus
                </ActBtn>
              )}
              {user && !own && <ActBtn onClick={() => setReport({ type: "forum_reply", id: r.id })}><Flag size={14} /> Laporkan</ActBtn>}
            </div>
          )}
        </article>
        {(children.get(r.id) ?? []).length > 0 && (
          <ul className="ml-3 mt-2 space-y-2 border-l-2 border-line pl-3 sm:ml-6 sm:pl-4">
            {(children.get(r.id) ?? []).map((c) => renderReply(c, depth + 1))}
          </ul>
        )}
      </li>
    );
  };

  const authorP = topic.user_id ? profiles[topic.user_id] : undefined;

  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <Link href={category ? `/forum?k=${category.slug}` : "/forum"} className="inline-flex items-center gap-1 text-sm text-muted hover:text-fg">
        <ArrowLeft size={16} /> {category?.name ?? "Forum"}
      </Link>

      <article className="mt-4 rounded-3xl border border-line bg-surface p-5 sm:p-7">
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
          {topic.is_pinned && <span className="inline-flex items-center gap-1 text-accent"><Pin size={12} /> Disematkan</span>}
          {topic.is_locked && <span className="inline-flex items-center gap-1"><Lock size={12} /> Dikunci</span>}
          {topic.deleted_at && <span className="text-danger">Dihapus (hanya terlihat moderator)</span>}
        </div>
        {editingId === topic.id ? (
          <div className="mt-2 space-y-2">
            <input value={editTitle} onChange={(e) => setEditTitle(e.target.value)} maxLength={160}
              className="h-11 w-full rounded-xl border border-line bg-surface-2 px-3 font-semibold outline-none focus:border-accent" />
            <textarea value={editText} onChange={(e) => setEditText(e.target.value)} rows={8} maxLength={10000}
              className="w-full rounded-xl border border-line bg-surface-2 p-3 outline-none focus:border-accent" />
            <div className="flex justify-end gap-2 text-sm">
              <button onClick={() => setEditingId(null)} className="h-9 rounded-lg px-3 hover:bg-surface-2">Batal</button>
              <button onClick={() => saveEdit("topic", topic.id)} disabled={busy} className="h-9 rounded-lg bg-accent px-3 font-semibold text-accent-fg">Simpan</button>
            </div>
          </div>
        ) : (
          <>
            <h1 className="mt-2 text-2xl font-bold leading-snug">{topic.title}</h1>
            <div className="mt-3 flex items-center gap-2 text-sm">
              <Avatar name={authorP?.display_name} avatar={authorP?.avatar} mode={authorP?.avatar_mode} seed={topic.user_id ?? topic.id} size={30} />
              <span className="font-semibold">{name(topic.user_id)}</span>
              <span className="text-xs text-muted">{timeAgo(topic.created_at)}{topic.edited_at ? " · diedit" : ""}</span>
            </div>
            <div className="mt-4 text-[15px] leading-relaxed"><RichText text={topic.body} /></div>
          </>
        )}
        {editingId !== topic.id && !topic.deleted_at && (
          <div className="mt-5 flex flex-wrap gap-1 border-t border-line pt-3 text-xs">
            {isAuthor && !topic.is_locked && <ActBtn onClick={() => { setEditingId(topic.id); setEditTitle(topic.title); setEditText(topic.body); }}><Pencil size={14} /> Edit</ActBtn>}
            {isMod && (
              <>
                <ActBtn onClick={() => run(() => supabase!.rpc("forum_set_flags", { p_topic: topic.id, p_pinned: !topic.is_pinned, p_locked: topic.is_locked }))}><Pin size={14} /> {topic.is_pinned ? "Lepas sematan" : "Sematkan"}</ActBtn>
                <ActBtn onClick={() => run(() => supabase!.rpc("forum_set_flags", { p_topic: topic.id, p_pinned: topic.is_pinned, p_locked: !topic.is_locked }))}>{topic.is_locked ? <Unlock size={14} /> : <Lock size={14} />} {topic.is_locked ? "Buka kunci" : "Kunci"}</ActBtn>
              </>
            )}
            {(isAuthor || isMod) && (
              <ActBtn danger onClick={async () => { const reason = askReason(isAuthor); if (reason === null) return; if (await run(() => supabase!.rpc("forum_delete_topic", { p_topic: topic.id, p_reason: reason || null }), "Topik dihapus.")) router.push("/forum"); }}>
                <Trash2 size={14} /> Hapus
              </ActBtn>
            )}
            {user && !isAuthor && <ActBtn onClick={() => setReport({ type: "forum_topic", id: topic.id })}><Flag size={14} /> Laporkan</ActBtn>}
          </div>
        )}
      </article>

      <section className="mt-8" aria-labelledby="balasan">
        <h2 id="balasan" className="text-lg font-semibold">{replies.length} balasan</h2>
        <ul className="mt-3 space-y-3">
          {(children.get(null) ?? []).map((r) => renderReply(r, 1))}
        </ul>
      </section>

      <section className="mt-8">
        {!user ? (
          <div className="rounded-2xl border border-line bg-surface p-5 text-center text-sm">
            <p className="text-muted">Masuk untuk ikut menjawab.</p>
            <Link href={`/masuk?next=/forum/t/${topic.id}`} className="mt-3 inline-flex h-10 items-center rounded-xl bg-accent px-4 font-semibold text-accent-fg">Masuk</Link>
          </div>
        ) : topic.is_locked ? (
          <p className="rounded-2xl border border-line bg-surface p-4 text-sm text-muted"><Lock size={14} className="mr-1 inline" /> Topik ini dikunci moderator. Balasan baru tidak dapat ditambahkan.</p>
        ) : profile?.is_suspended ? (
          <p className="rounded-xl bg-danger/10 p-4 text-sm text-danger">Akunmu sedang ditangguhkan.</p>
        ) : (
          <form onSubmit={postReply} className="rounded-2xl border border-line bg-surface p-4">
            {replyParent && (
              <p className="mb-2 flex items-center gap-2 text-xs text-muted">
                <CornerDownRight size={14} /> Membalas {name(replyParent.user_id)}
                <button type="button" onClick={() => setReplyParent(null)} className="ml-auto underline">batal</button>
              </p>
            )}
            <label htmlFor="reply-box" className="sr-only">Tulis balasan</label>
            <textarea id="reply-box" value={replyText} onChange={(e) => setReplyText(e.target.value)} rows={4} maxLength={10000} required
              placeholder="Tulis jawaban atau pengalamanmu…" className="w-full rounded-xl border border-line bg-surface-2 p-3 outline-none focus:border-accent" />
            <div className="mt-2 flex justify-end">
              <button disabled={busy || !replyText.trim()} className="h-10 rounded-xl bg-accent px-5 font-semibold text-accent-fg disabled:opacity-50">Kirim balasan</button>
            </div>
          </form>
        )}
      </section>
      <ReportDialog target={report} onClose={() => setReport(null)} />
    </div>
  );
}

function ActBtn({ onClick, children, danger }: { onClick: () => void; children: React.ReactNode; danger?: boolean }) {
  return (
    <button type="button" onClick={onClick}
      className={cn("inline-flex h-9 items-center gap-1 rounded-lg px-2.5 text-muted hover:bg-surface-2", danger ? "hover:text-danger" : "hover:text-fg")}>
      {children}
    </button>
  );
}
