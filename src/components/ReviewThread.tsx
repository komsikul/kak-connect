"use client";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { CornerDownRight, EyeOff, Flag, MessageSquareReply, Pencil, Trash2 } from "lucide-react";
import { useAuth } from "./AuthProvider";
import { useToast } from "./Toast";
import { Avatar } from "./Avatar";
import { ReportDialog } from "./ReportDialog";
import { StarsInput, StarsView } from "./Stars";
import { useProfiles } from "./useProfiles";
import { cn, friendlyError, timeAgo } from "@/lib/utils";
import type { KelasComment } from "@/lib/kelas";

const COLS = "id, class_id, session_id, parent_id, user_id, stars, body, is_hidden, created_at, edited_at";

/**
 * Ulasan ⭐ + komentar berantai. Publik bisa membaca; peserta terdaftar menulis.
 * sessionId = null → ulasan akhir kelas.
 */
export function ReviewThread({ classId, sessionId, canReview, canReply, reviewHint, loginNext }: {
  classId: string;
  sessionId: string | null;
  canReview: boolean;      // boleh menulis ulasan utama (peserta; untuk pertemuan: sudah hadir)
  canReply: boolean;       // boleh membalas (peserta terdaftar / pengurus)
  reviewHint?: string;     // alasan bila belum boleh menulis
  loginNext: string;
}) {
  const { supabase, user, hasRole } = useAuth();
  const toast = useToast();
  const { profiles, ensure } = useProfiles(supabase);
  const [rows, setRows] = useState<KelasComment[] | null>(null);
  const [stars, setStars] = useState(0);
  const [body, setBody] = useState("");
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [replyBody, setReplyBody] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState<{ type: "class_comment"; id: string } | null>(null);
  const isMod = hasRole("moderator") || hasRole("pengurus") || hasRole("superadmin");

  const load = useCallback(async () => {
    if (!supabase) return;
    let q = supabase.from("class_comments").select(COLS).eq("class_id", classId).order("created_at", { ascending: true }).limit(500);
    q = sessionId ? q.eq("session_id", sessionId) : q.is("session_id", null);
    const { data, error } = await q;
    if (error) return toast(friendlyError(error), "error");
    const list = (data as KelasComment[]) ?? [];
    setRows(list);
    ensure(list.map((r) => r.user_id));
  }, [supabase, classId, sessionId, toast, ensure]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load(); }, [load]);

  const roots = useMemo(() => (rows ?? []).filter((r) => !r.parent_id), [rows]);
  const children = useMemo(() => {
    const m: Record<string, KelasComment[]> = {};
    for (const r of rows ?? []) if (r.parent_id) (m[r.parent_id] ??= []).push(r);
    return m;
  }, [rows]);
  const mine = roots.find((r) => r.user_id === user?.id);
  const visibleRoots = roots.filter((r) => !r.is_hidden || isMod || r.user_id === user?.id);
  const avg = useMemo(() => {
    const v = roots.filter((r) => !r.is_hidden && r.stars);
    return v.length ? v.reduce((n, r) => n + (r.stars ?? 0), 0) / v.length : 0;
  }, [roots]);

  const submitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || stars < 1 || body.trim().length < 3) return toast("Beri bintang dan tulis komentar minimal 3 huruf.", "error");
    setBusy(true);
    const { error } = editing
      ? await supabase.from("class_comments").update({ stars, body: body.trim() }).eq("id", editing)
      : await supabase.from("class_comments").insert({ class_id: classId, session_id: sessionId, stars, body: body.trim() });
    setBusy(false);
    if (error) return toast(friendlyError(error), "error");
    toast(editing ? "Ulasan diperbarui." : "Terima kasih atas ulasannya! ⭐", "success");
    setEditing(null); setBody(""); setStars(0);
    load();
  };

  const submitReply = async (parent: string) => {
    if (!supabase || replyBody.trim().length < 1) return;
    setBusy(true);
    const { error } = await supabase.from("class_comments").insert({ class_id: classId, parent_id: parent, body: replyBody.trim() });
    setBusy(false);
    if (error) return toast(friendlyError(error), "error");
    setReplyTo(null); setReplyBody("");
    load();
  };

  const remove = async (c: KelasComment) => {
    if (!supabase || !confirm("Hapus komentar ini?")) return;
    const { error } = await supabase.from("class_comments").delete().eq("id", c.id);
    if (error) return toast(friendlyError(error), "error");
    load();
  };

  const toggleHidden = async (c: KelasComment) => {
    if (!supabase) return;
    const { error } = await supabase.rpc("set_class_content_hidden", { p_type: "class_comment", p_id: c.id, p_hidden: !c.is_hidden });
    if (error) return toast(friendlyError(error), "error");
    toast(c.is_hidden ? "Komentar ditampilkan lagi." : "Komentar disembunyikan dari publik.", "success");
    load();
  };

  const renderItem = (c: KelasComment, child = false) => {
    const p = c.user_id ? profiles[c.user_id] : null;
    const own = c.user_id === user?.id;
    return (
      <div className={cn("flex gap-3", child && "mt-3")}>
        <Avatar name={p?.display_name ?? "?"} avatar={p?.avatar} mode={p?.avatar_mode} seed={c.user_id ?? c.id} size={child ? 28 : 36} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
            <span className="font-semibold">{p?.display_name ?? (c.user_id ? "…" : "Akun terhapus")}</span>
            {c.stars ? <StarsView value={c.stars} size={13} /> : null}
            <span className="text-xs text-muted">{timeAgo(c.created_at)}{c.edited_at ? " · diedit" : ""}</span>
            {c.is_hidden && <span className="rounded bg-danger/15 px-1.5 text-[11px] text-danger">disembunyikan</span>}
          </div>
          <p className="mt-1 whitespace-pre-line break-words text-[15px]">{c.body}</p>
          <div className="mt-1 flex flex-wrap gap-3 text-xs text-muted">
            {canReply && !child && <button onClick={() => { setReplyTo(c.id); setReplyBody(""); }} className="inline-flex items-center gap-1 hover:text-fg"><MessageSquareReply size={13} /> Balas</button>}
            {own && !child && c.stars && <button onClick={() => { setEditing(c.id); setStars(c.stars ?? 0); setBody(c.body); }} className="inline-flex items-center gap-1 hover:text-fg"><Pencil size={13} /> Ubah</button>}
            {(own || isMod) && <button onClick={() => remove(c)} className="inline-flex items-center gap-1 hover:text-danger"><Trash2 size={13} /> Hapus</button>}
            {user && !own && <button onClick={() => setReport({ type: "class_comment", id: c.id })} className="inline-flex items-center gap-1 hover:text-fg"><Flag size={13} /> Laporkan</button>}
            {isMod && <button onClick={() => toggleHidden(c)} className="inline-flex items-center gap-1 hover:text-fg"><EyeOff size={13} /> {c.is_hidden ? "Tampilkan" : "Sembunyikan"}</button>}
          </div>
          {!child && (children[c.id] ?? []).filter((r) => !r.is_hidden || isMod || r.user_id === user?.id).map((r) => (
            <div key={r.id} className="flex gap-1 border-l-2 border-line pl-3"><CornerDownRight size={14} className="mt-4 shrink-0 text-muted" />{renderItem(r, true)}</div>
          ))}
          {replyTo === c.id && (
            <form onSubmit={(e) => { e.preventDefault(); submitReply(c.id); }} className="mt-3 flex gap-2">
              <input autoFocus value={replyBody} onChange={(e) => setReplyBody(e.target.value.slice(0, 2000))} placeholder="Tulis balasan yang sopan…"
                className="h-10 flex-1 rounded-xl border border-line bg-bg px-3 text-sm outline-none focus:border-accent" />
              <button disabled={busy || !replyBody.trim()} className="h-10 rounded-xl bg-accent px-3 text-sm font-semibold text-accent-fg disabled:opacity-50">Kirim</button>
              <button type="button" onClick={() => setReplyTo(null)} className="h-10 rounded-xl px-2 text-sm text-muted">Batal</button>
            </form>
          )}
        </div>
      </div>
    );
  };

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3">
        <StarsView value={avg} size={18} />
        <span className="text-sm text-muted">{avg ? avg.toFixed(1).replace(".", ",") : "Belum ada"} · {roots.filter((r) => !r.is_hidden).length} ulasan</span>
      </div>

      {!user ? (
        <p className="mt-3 text-sm text-muted">Hanya peserta terdaftar yang bisa memberi ulasan. <Link href={`/masuk?next=${encodeURIComponent(loginNext)}`} className="text-accent underline">Masuk</Link></p>
      ) : (canReview && (!mine || editing)) ? (
        <form onSubmit={submitReview} className="mt-4 space-y-3 rounded-2xl border border-line bg-surface p-4">
          <p className="text-sm font-medium">{editing ? "Ubah ulasanmu" : "Bagaimana menurutmu?"}</p>
          <StarsInput value={stars} onChange={setStars} />
          <textarea value={body} onChange={(e) => setBody(e.target.value.slice(0, 2000))} rows={3}
            placeholder="Ceritakan pengalamanmu. Gunakan bahasa yang sopan ya."
            className="w-full rounded-xl border border-line bg-bg px-3 py-2 text-sm outline-none focus:border-accent" />
          <div className="flex gap-2">
            <button disabled={busy} className="h-10 rounded-xl bg-accent px-4 text-sm font-semibold text-accent-fg disabled:opacity-50">{editing ? "Simpan" : "Kirim ulasan"}</button>
            {editing && <button type="button" onClick={() => { setEditing(null); setBody(""); setStars(0); }} className="h-10 rounded-xl px-3 text-sm text-muted">Batal</button>}
          </div>
          <p className="text-xs text-muted">Ulasan tampil untuk publik bersama namamu. Kata kasar otomatis disamarkan.</p>
        </form>
      ) : !mine && reviewHint ? (
        <p className="mt-3 rounded-xl bg-surface-2 p-3 text-sm text-muted">{reviewHint}</p>
      ) : null}

      <div className="mt-5 space-y-5">
        {rows === null ? <div className="skeleton h-24" /> : visibleRoots.length === 0 ? (
          <p className="text-sm text-muted">Belum ada ulasan.</p>
        ) : visibleRoots.map((c) => <div key={c.id}>{renderItem(c)}</div>)}
      </div>
      <ReportDialog target={report} onClose={() => setReport(null)} />
    </div>
  );
}
