"use client";
import Link from "next/link";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  ArrowDown, ArrowLeft, Bot, CornerUpLeft, Flag, Globe, HelpCircle, Lock, Pencil, RotateCcw, Search, SendHorizontal, SmilePlus, Sparkles, Trash2, Users, WifiOff, X,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { Avatar } from "@/components/Avatar";
import { AiConsentDialog } from "@/components/AiConsentDialog";
import { ReportDialog } from "@/components/ReportDialog";
import { RichText } from "@/components/RichText";
import { useToast } from "@/components/Toast";
import { useProfiles } from "@/components/useProfiles";
import { clockTime, cn, dayLabel, friendlyError, looksSensitive } from "@/lib/utils";
import { REACTIONS, type Message, type Reaction, type Room } from "@/lib/types";

const PAGE = 50;
const EDIT_WINDOW_MS = 15 * 60 * 1000;
const MAX_LEN = 4000;

function sortAsc(list: Message[]) {
  return [...list].sort((a, b) => a.created_at.localeCompare(b.created_at));
}

export function ChatRoom({ room }: { room: Room }) {
  const { supabase, user, profile, hasRole } = useAuth();
  const toast = useToast();
  const { profiles, ensure } = useProfiles(supabase);

  const [messages, setMessages] = useState<Message[]>([]);
  const [reactions, setReactions] = useState<Record<string, Reaction>>({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [conn, setConn] = useState<"connecting" | "live" | "offline">("connecting");

  const [text, setText] = useState("");
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [editing, setEditing] = useState<Message | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [pickerFor, setPickerFor] = useState<string | null>(null);
  const [reportTarget, setReportTarget] = useState<{ type: "message"; id: string } | null>(null);
  const [unseen, setUnseen] = useState(0);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Message[] | null>(null);
  const [now, setNow] = useState(() => Date.now());
  // Asisten AI (hanya lewat tombol "Ajukan Pertanyaan")
  const [aiGlobal, setAiGlobal] = useState(false);
  const [askMode, setAskMode] = useState(false);
  const [hasConsent, setHasConsent] = useState<boolean | null>(null);
  const [consentOpen, setConsentOpen] = useState(false);
  const [asking, setAsking] = useState<Record<string, boolean>>({});
  useEffect(() => {
    if (!supabase || !user || !room.ai_enabled) return;
    let alive = true;
    (async () => {
      const [{ data: s }, { data: c }] = await Promise.all([
        supabase.from("app_settings").select("value").eq("key", "ai").maybeSingle(),
        supabase.from("ai_consents").select("user_id").eq("user_id", user.id).maybeSingle(),
      ]);
      if (!alive) return;
      setAiGlobal(Boolean((s?.value as { enabled?: boolean } | null)?.enabled));
      setHasConsent(Boolean(c));
    })();
    return () => { alive = false; };
  }, [supabase, user, room.ai_enabled]);
  const aiAvailable = room.ai_enabled && aiGlobal && Boolean(user) && !profile?.is_suspended;
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);

  const scroller = useRef<HTMLDivElement>(null);
  const atBottom = useRef(true);
  const wasOffline = useRef(false);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const isMod = hasRole("moderator");
  const canWrite = Boolean(user) && !profile?.is_suspended;

  const scrollToBottom = useCallback((smooth = false) => {
    const el = scroller.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: smooth ? "smooth" : "auto" });
    setUnseen(0);
  }, []);

  const upsert = useCallback(
    (incoming: Message[], opts: { fromRealtime?: boolean } = {}) => {
      setMessages((prev) => {
        const map = new Map(prev.map((m) => [m.id, m]));
        let added = 0;
        for (const m of incoming) {
          if (!map.has(m.id)) added++;
          map.set(m.id, { ...m, _status: undefined });
        }
        if (opts.fromRealtime && added > 0 && !atBottom.current) setUnseen((u) => u + added);
        return sortAsc(Array.from(map.values()));
      });
      ensure(incoming.map((m) => m.user_id));
    },
    [ensure],
  );

  const loadReactions = useCallback(
    async (ids: string[]) => {
      if (!supabase || ids.length === 0) return;
      const { data } = await supabase.from("message_reactions").select("id, message_id, user_id, emoji").in("message_id", ids);
      if (data) setReactions((prev) => ({ ...prev, ...Object.fromEntries((data as Reaction[]).map((r) => [r.id, r])) }));
    },
    [supabase],
  );

  const loadLatest = useCallback(async () => {
    if (!supabase) return;
    const { data, error } = await supabase
      .from("messages")
      .select("*")
      .eq("room_id", room.id)
      .order("created_at", { ascending: false })
      .limit(PAGE);
    if (error) {
      setLoadError(friendlyError(error));
      setLoading(false);
      return;
    }
    const list = (data as Message[]) ?? [];
    setHasMore(list.length === PAGE);
    upsert(list);
    loadReactions(list.map((m) => m.id));
    setLoading(false);
  }, [supabase, room.id, upsert, loadReactions]);

  const loadOlder = async () => {
    if (!supabase || loadingMore) return;
    const oldest = messages.find((m) => !m.id.startsWith("tmp-"));
    if (!oldest) return;
    setLoadingMore(true);
    const el = scroller.current;
    const prevHeight = el?.scrollHeight ?? 0;
    const { data, error } = await supabase
      .from("messages")
      .select("*")
      .eq("room_id", room.id)
      .lt("created_at", oldest.created_at)
      .order("created_at", { ascending: false })
      .limit(PAGE);
    setLoadingMore(false);
    if (error) return toast(friendlyError(error), "error");
    const list = (data as Message[]) ?? [];
    setHasMore(list.length === PAGE);
    upsert(list);
    loadReactions(list.map((m) => m.id));
    // Pertahankan posisi baca setelah pesan lama ditambahkan di atas.
    requestAnimationFrame(() => {
      if (el) el.scrollTop = el.scrollHeight - prevHeight + el.scrollTop;
    });
  };

  // Muat awal + langganan realtime
  useEffect(() => {
    if (!supabase) return;
    // Pengambilan data awal saat kanal dibuka (setState terjadi setelah await).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadLatest();
    const channel = supabase
      .channel(`room-${room.id}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: `room_id=eq.${room.id}` },
        (p) => upsert([p.new as Message], { fromRealtime: true }))
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "messages", filter: `room_id=eq.${room.id}` },
        (p) => upsert([p.new as Message]))
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "message_reactions" }, (p) => {
        const r = p.new as Reaction;
        setReactions((prev) => ({ ...prev, [r.id]: r }));
      })
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "message_reactions" }, (p) => {
        const id = (p.old as { id?: string }).id;
        if (id) setReactions((prev) => { const n = { ...prev }; delete n[id]; return n; });
      })
      .subscribe((status) => {
        if (status === "SUBSCRIBED") {
          setConn("live");
          if (wasOffline.current) {
            wasOffline.current = false;
            loadLatest(); // isi celah pesan selama terputus
          }
        } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
          setConn("offline");
          wasOffline.current = true;
        }
      });
    return () => {
      supabase.removeChannel(channel);
    };
  }, [supabase, room.id, loadLatest, upsert]);

  // Gulir otomatis bila pengguna sedang di bawah
  const lastId = messages[messages.length - 1]?.id;
  useLayoutEffect(() => {
    if (atBottom.current) scrollToBottom();
  }, [lastId, loading, scrollToBottom]);

  const onScroll = () => {
    const el = scroller.current;
    if (!el) return;
    atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    if (atBottom.current && unseen) setUnseen(0);
  };

  const byId = useMemo(() => new Map(messages.map((m) => [m.id, m])), [messages]);
  const reactionsByMsg = useMemo(() => {
    const out: Record<string, Record<string, Reaction[]>> = {};
    for (const r of Object.values(reactions)) {
      ((out[r.message_id] ??= {})[r.emoji] ??= []).push(r);
    }
    return out;
  }, [reactions]);

  // ---------- Aksi ----------
  const requestAi = async (messageId: string) => {
    setAsking((a) => ({ ...a, [messageId]: true }));
    try {
      const res = await fetch("/api/ai/jawab", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messageId }),
      });
      const out = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) toast(out.error ?? "AI belum bisa menjawab. Mentor tetap bisa membantu.", "error");
    } catch {
      toast("Koneksi terputus saat meminta jawaban AI.", "error");
    } finally {
      setAsking((a) => ({ ...a, [messageId]: false }));
    }
  };

  const send = async (content: string, replyId: string | null, tempId?: string, isQuestion = false) => {
    if (!supabase || !user) return;
    const id = tempId ?? `tmp-${crypto.randomUUID()}`;
    const temp: Message = {
      id, room_id: room.id, user_id: user.id, content, reply_to_id: replyId,
      created_at: new Date().toISOString(), edited_at: null, deleted_at: null, _status: "sending",
      is_question: isQuestion, ai_state: isQuestion ? "pending" : "none",
    };
    setMessages((prev) => sortAsc([...prev.filter((m) => m.id !== id), temp]));
    atBottom.current = true;
    const { data, error } = await supabase
      .from("messages")
      .insert(isQuestion ? { room_id: room.id, content, reply_to_id: replyId, is_question: true } : { room_id: room.id, content, reply_to_id: replyId })
      .select()
      .single();
    if (error) {
      setMessages((prev) => prev.map((m) => (m.id === id ? { ...m, _status: "failed" } : m)));
      toast(friendlyError(error), "error");
      return;
    }
    setMessages((prev) => prev.filter((m) => m.id !== id));
    upsert([data as Message]);
    if (isQuestion) await requestAi((data as Message).id);
  };

  const submit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const content = text.trim();
    if (!content || !supabase) return;
    if (content.length > MAX_LEN) return toast(`Pesan maksimal ${MAX_LEN} karakter.`, "error");
    if (looksSensitive(content) && !confirm("Pesanmu tampak berisi data pribadi (NIK, nomor HP, atau password). Ini ruang publik. Tetap kirim?")) return;

    if (editing) {
      const { data, error } = await supabase.from("messages").update({ content }).eq("id", editing.id).select();
      if (error) return toast(friendlyError(error), "error");
      if (!data || data.length === 0) return toast("Pesan hanya bisa diedit dalam 15 menit setelah dikirim.", "error");
      upsert(data as Message[]);
      setEditing(null);
      setText("");
      return;
    }
    const isQuestion = askMode && aiAvailable;
    if (isQuestion) {
      if (content.length < 15) return toast("Tulis pertanyaan minimal 15 karakter agar bisa dijawab.", "error");
      if (!hasConsent) { setConsentOpen(true); return; }
    }
    setText("");
    const replyId = replyTo?.id ?? null;
    setReplyTo(null);
    if (isQuestion) setAskMode(false);
    await send(content, replyId, undefined, isQuestion);
    inputRef.current?.focus();
  };

  const remove = async (m: Message) => {
    if (!supabase) return;
    const own = m.user_id === user?.id;
    const reason = own ? null : prompt("Alasan penghapusan (dicatat di log audit):");
    if (!own && reason === null) return;
    if (own && !confirm("Hapus pesan ini?")) return;
    const { error } = await supabase.rpc("delete_message", { p_message: m.id, p_reason: reason });
    if (error) toast(friendlyError(error), "error");
    else toast("Pesan dihapus.", "success");
  };

  const toggleReaction = async (m: Message, emoji: string) => {
    if (!supabase || !user) return;
    setPickerFor(null);
    const mine = reactionsByMsg[m.id]?.[emoji]?.find((r) => r.user_id === user.id);
    if (mine) {
      setReactions((prev) => { const n = { ...prev }; delete n[mine.id]; return n; });
      const { error } = await supabase.from("message_reactions").delete().eq("id", mine.id);
      if (error) toast(friendlyError(error), "error");
    } else {
      const { data, error } = await supabase.from("message_reactions").insert({ message_id: m.id, emoji }).select("id, message_id, user_id, emoji").single();
      if (error) toast(friendlyError(error), "error");
      else setReactions((prev) => ({ ...prev, [(data as Reaction).id]: data as Reaction }));
    }
  };

  const runSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const q = query.trim().replace(/[%_\\]/g, "");
    if (!supabase || q.length < 2) return;
    const { data, error } = await supabase
      .from("messages")
      .select("*")
      .eq("room_id", room.id)
      .is("deleted_at", null)
      .ilike("content", `%${q}%`)
      .order("created_at", { ascending: false })
      .limit(30);
    if (error) return toast(friendlyError(error), "error");
    setResults((data as Message[]) ?? []);
    ensure(((data as Message[]) ?? []).map((m) => m.user_id));
  };

  const jumpTo = (id: string) => {
    const el = document.getElementById(`msg-${id}`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
      el.classList.add("ring-2", "ring-accent");
      setTimeout(() => el.classList.remove("ring-2", "ring-accent"), 1600);
    } else {
      toast("Pesan ini lebih lama. Muat pesan sebelumnya untuk melihatnya.");
    }
  };

  const AccessIcon = room.access === "public" ? Globe : room.access === "member" ? Users : Lock;
  const nameOf = (uid: string | null) => (uid ? profiles[uid]?.display_name ?? "…" : "Pengguna terhapus");
  const authorOf = (m: Message) => (m.is_ai ? "Asisten AI KAK" : nameOf(m.user_id));

  // ---------- Render ----------
  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="flex h-14 shrink-0 items-center gap-2 border-b border-line px-3">
        <Link href="/chat" className="inline-flex h-10 w-10 items-center justify-center rounded-lg hover:bg-surface-2 md:hidden" aria-label="Kembali ke daftar kanal">
          <ArrowLeft size={20} />
        </Link>
        <AccessIcon size={16} className="shrink-0 text-muted" aria-hidden />
        <div className="min-w-0">
          <h1 className="truncate font-semibold">#{room.name}</h1>
          {room.description && <p className="hidden truncate text-xs text-muted sm:block">{room.description}</p>}
        </div>
        <span className="ml-auto flex items-center gap-1.5 text-xs text-muted" aria-live="polite">
          <span className={cn("h-2 w-2 rounded-full", conn === "live" ? "bg-success" : conn === "connecting" ? "bg-accent" : "bg-danger")} />
          <span className="hidden sm:inline">{conn === "live" ? "Langsung" : conn === "connecting" ? "Menyambung…" : "Terputus"}</span>
        </span>
        <button type="button" onClick={() => { setSearchOpen((s) => !s); setResults(null); }} aria-label="Cari pesan di kanal ini"
          className="inline-flex h-10 w-10 items-center justify-center rounded-lg text-muted hover:bg-surface-2 hover:text-fg">
          {searchOpen ? <X size={18} /> : <Search size={18} />}
        </button>
      </header>

      {searchOpen && (
        <div className="border-b border-line bg-surface p-3">
          <form onSubmit={runSearch} className="flex gap-2">
            <input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} placeholder={`Cari di #${room.name}…`}
              className="h-10 flex-1 rounded-xl border border-line bg-surface-2 px-3 text-sm outline-none focus:border-accent" />
            <button className="h-10 rounded-xl bg-accent px-4 text-sm font-semibold text-accent-fg">Cari</button>
          </form>
          {results && (
            <ul className="mt-2 max-h-60 space-y-1 overflow-y-auto">
              {results.length === 0 && <li className="p-2 text-sm text-muted">Tidak ada hasil.</li>}
              {results.map((m) => (
                <li key={m.id}>
                  <button type="button" onClick={() => jumpTo(m.id)} className="w-full rounded-lg p-2 text-left text-sm hover:bg-surface-2">
                    <span className="font-medium">{authorOf(m)}</span>{" "}
                    <span className="text-xs text-muted">{dayLabel(m.created_at)} {clockTime(m.created_at)}</span>
                    <p className="line-clamp-2 text-muted">{m.content}</p>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {conn === "offline" && (
        <p role="status" className="flex items-center gap-2 bg-danger/10 px-4 py-2 text-xs text-danger">
          <WifiOff size={14} /> Koneksi realtime terputus. Mencoba menyambung ulang…
        </p>
      )}

      <div ref={scroller} onScroll={onScroll} className="relative min-h-0 flex-1 overflow-y-auto px-2 py-3 sm:px-4" role="log" aria-label={`Pesan di #${room.name}`}>
        {loading ? (
          <div className="space-y-4 p-2">{Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="flex gap-3"><div className="skeleton h-9 w-9 rounded-full" /><div className="flex-1 space-y-2"><div className="skeleton h-3 w-32" /><div className="skeleton h-4 w-3/4" /></div></div>
          ))}</div>
        ) : loadError ? (
          <div className="m-auto max-w-sm p-6 text-center">
            <p className="text-danger">{loadError}</p>
            <button onClick={() => { setLoading(true); setLoadError(null); loadLatest(); }} className="mt-3 inline-flex items-center gap-2 text-accent"><RotateCcw size={16} /> Coba lagi</button>
          </div>
        ) : (
          <>
            {hasMore && (
              <div className="flex justify-center pb-3">
                <button onClick={loadOlder} disabled={loadingMore} className="rounded-full border border-line bg-surface px-4 py-1.5 text-xs text-muted hover:text-fg">
                  {loadingMore ? "Memuat…" : "Muat pesan sebelumnya"}
                </button>
              </div>
            )}
            {messages.length === 0 && (
              <div className="mx-auto mt-16 max-w-sm text-center text-muted">
                <p className="text-4xl">👋</p>
                <p className="mt-2 font-medium text-fg">Belum ada pesan di #{room.name}</p>
                <p className="mt-1 text-sm">{canWrite ? "Mulai percakapan dengan menyapa atau bertanya." : "Masuk untuk memulai percakapan."}</p>
              </div>
            )}
            <ol className="space-y-0.5">
              {messages.map((m, i) => {
                const prev = messages[i - 1];
                const newDay = !prev || new Date(prev.created_at).toDateString() !== new Date(m.created_at).toDateString();
                const compact = !newDay && prev && prev.user_id === m.user_id && !m.reply_to_id && !prev.deleted_at && !m.is_ai && !prev.is_ai && !m.is_question &&
                  new Date(m.created_at).getTime() - new Date(prev.created_at).getTime() < 5 * 60 * 1000;
                const own = Boolean(user && m.user_id === user.id);
                const p = m.user_id ? profiles[m.user_id] : undefined;
                const replied = m.reply_to_id ? byId.get(m.reply_to_id) : null;
                const grouped = reactionsByMsg[m.id] ?? {};
                const deleted = Boolean(m.deleted_at);
                const canEdit = own && !deleted && !m._status && now - new Date(m.created_at).getTime() < EDIT_WINDOW_MS;
                const showActions = activeId === m.id;
                return (
                  <li key={m.id}>
                    {newDay && (
                      <div className="my-4 flex items-center gap-3 text-[11px] font-medium text-muted" role="separator">
                        <span className="h-px flex-1 bg-line" />{dayLabel(m.created_at)}<span className="h-px flex-1 bg-line" />
                      </div>
                    )}
                    <div
                      id={`msg-${m.id}`}
                      onClick={() => setActiveId((a) => (a === m.id ? null : m.id))}
                      className={cn("group relative flex gap-3 rounded-xl px-2 transition-colors hover:bg-surface/70", compact ? "py-0.5" : "mt-2 py-1.5", showActions && "bg-surface/70")}
                    >
                      <div className="w-9 shrink-0">
                        {!compact && (m.is_ai
                          ? <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-accent-soft text-accent" aria-hidden><Bot size={20} /></span>
                          : <Avatar name={p?.display_name ?? (m.user_id ? "" : "?")} avatar={p?.avatar} mode={p?.avatar_mode} seed={m.user_id ?? m.id} size={36} />)}
                      </div>
                      <div className="min-w-0 flex-1">
                        {!compact && (
                          <p className="flex flex-wrap items-baseline gap-x-2">
                            <span className={cn("font-semibold", !m.user_id && !m.is_ai && "italic text-muted")}>{authorOf(m)}</span>
                            {m.is_ai && <span className="rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-semibold text-accent">AI</span>}
                            {m.is_question && <span className="inline-flex items-center gap-1 rounded-full border border-line px-2 py-0.5 text-[11px] text-muted"><HelpCircle size={11} /> Pertanyaan</span>}
                            <time dateTime={m.created_at} className="text-[11px] text-muted">{clockTime(m.created_at)}</time>
                          </p>
                        )}
                        {replied && (
                          <button type="button" onClick={(e) => { e.stopPropagation(); jumpTo(replied.id); }}
                            className="mb-1 flex max-w-full items-center gap-1.5 rounded-lg border-l-2 border-accent bg-surface-2 px-2 py-1 text-left text-xs text-muted">
                            <CornerUpLeft size={12} className="shrink-0" />
                            <span className="font-medium text-fg">{authorOf(replied)}</span>
                            <span className="truncate">{replied.deleted_at ? "Pesan dihapus" : replied.content}</span>
                          </button>
                        )}
                        {m.reply_to_id && !replied && <p className="mb-1 text-xs text-muted">↪ membalas pesan sebelumnya</p>}
                        <div className={cn("text-[15px] leading-relaxed", m._status === "sending" && "opacity-60")}>
                          {deleted ? <span className="italic text-muted">Pesan ini telah dihapus.</span> : <RichText text={m.content ?? ""} />}
                          {m.edited_at && !deleted && <span className="ml-1 text-[11px] text-muted">(diedit)</span>}
                        </div>
                        {m.is_ai && !deleted && (
                          <p className="mt-1 text-[11px] text-muted">
                            Jawaban awal dari AI, bisa keliru dan belum diperiksa mentor. Cek ulang ke sumber resmi, dan silakan mentor/anggota menambahkan.
                          </p>
                        )}
                        {m.is_question && !deleted && !m._status && (
                          <p className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-muted">
                            {m.ai_state === "answered" && <><Sparkles size={12} /> Sudah mendapat jawaban awal AI. Jawaban manusia tetap ditunggu.</>}
                            {(m.ai_state === "processing" || asking[m.id]) && m.ai_state !== "answered" && <><Sparkles size={12} className="animate-pulse" /> AI sedang menyiapkan jawaban…</>}
                            {m.ai_state === "pending" && !asking[m.id] && <>Menunggu jawaban.</>}
                            {m.ai_state === "failed" && !asking[m.id] && <>AI belum bisa menjawab. Mentor dan anggota tetap bisa membantu.</>}
                            {own && (m.ai_state === "pending" || m.ai_state === "failed") && !asking[m.id] && aiAvailable && (
                              <button type="button" className="font-semibold text-accent underline" onClick={(e) => { e.stopPropagation(); requestAi(m.id); }}>
                                Minta jawaban AI
                              </button>
                            )}
                          </p>
                        )}
                        {m._status === "failed" && (
                          <p className="mt-1 flex items-center gap-2 text-xs text-danger">
                            Gagal terkirim.
                            <button type="button" className="font-semibold underline" onClick={(e) => { e.stopPropagation(); send(m.content ?? "", m.reply_to_id, m.id, Boolean(m.is_question)); }}>Coba lagi</button>
                            <button type="button" className="underline" onClick={(e) => { e.stopPropagation(); setMessages((prev) => prev.filter((x) => x.id !== m.id)); }}>Buang</button>
                          </p>
                        )}
                        {Object.keys(grouped).length > 0 && (
                          <div className="mt-1 flex flex-wrap gap-1">
                            {Object.entries(grouped).map(([emoji, list]) => {
                              const mine = list.some((r) => r.user_id === user?.id);
                              return (
                                <button key={emoji} type="button" disabled={!canWrite}
                                  onClick={(e) => { e.stopPropagation(); toggleReaction(m, emoji); }}
                                  aria-label={`${emoji} ${list.length}${mine ? ", termasuk kamu" : ""}`}
                                  className={cn("inline-flex h-7 items-center gap-1 rounded-full border px-2 text-xs", mine ? "border-accent bg-accent-soft" : "border-line bg-surface")}>
                                  {emoji} <span>{list.length}</span>
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {!deleted && !m._status && (
                        <div className={cn("absolute -top-3 right-2 z-10 items-center gap-0.5 rounded-xl border border-line bg-surface p-0.5 shadow-lg",
                          showActions ? "flex" : "hidden md:group-hover:flex md:group-focus-within:flex")}
                          onClick={(e) => e.stopPropagation()}>
                          {canWrite && (
                            <>
                              <IconBtn label="Balas" onClick={() => { setReplyTo(m); setEditing(null); inputRef.current?.focus(); }}><CornerUpLeft size={16} /></IconBtn>
                              <IconBtn label="Beri reaksi" onClick={() => setPickerFor((x) => (x === m.id ? null : m.id))}><SmilePlus size={16} /></IconBtn>
                            </>
                          )}
                          {canEdit && <IconBtn label="Edit" onClick={() => { setEditing(m); setReplyTo(null); setText(m.content ?? ""); inputRef.current?.focus(); }}><Pencil size={16} /></IconBtn>}
                          {(own || isMod) && <IconBtn label="Hapus" danger onClick={() => remove(m)}><Trash2 size={16} /></IconBtn>}
                          {user && !own && <IconBtn label="Laporkan" onClick={() => setReportTarget({ type: "message", id: m.id })}><Flag size={16} /></IconBtn>}
                          {pickerFor === m.id && (
                            <div className="absolute right-0 top-10 flex gap-1 rounded-xl border border-line bg-surface p-1 shadow-xl">
                              {REACTIONS.map((e) => (
                                <button key={e} type="button" onClick={() => toggleReaction(m, e)} className="h-9 w-9 rounded-lg text-lg hover:bg-surface-2" aria-label={`Reaksi ${e}`}>{e}</button>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          </>
        )}
        {unseen > 0 && (
          <button type="button" onClick={() => scrollToBottom(true)}
            className="sticky bottom-2 left-1/2 mx-auto flex -translate-x-0 items-center gap-1.5 rounded-full bg-accent px-4 py-2 text-sm font-semibold text-accent-fg shadow-lg">
            <ArrowDown size={16} /> {unseen} pesan baru
          </button>
        )}
      </div>

      <div className="shrink-0 border-t border-line bg-bg p-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] sm:p-3">
        {!user ? (
          <div className="flex flex-col items-center justify-between gap-2 rounded-xl border border-line bg-surface p-3 text-sm sm:flex-row">
            <span className="text-muted">Kamu membaca sebagai tamu. Masuk untuk ikut berdiskusi.</span>
            <Link href={`/masuk?next=/chat/${room.slug}`} className="inline-flex h-10 items-center rounded-xl bg-accent px-4 font-semibold text-accent-fg">Masuk</Link>
          </div>
        ) : profile?.is_suspended ? (
          <p className="rounded-xl bg-danger/10 p-3 text-sm text-danger">Akunmu sedang ditangguhkan sehingga tidak dapat menulis. Ajukan banding lewat email KAK.</p>
        ) : (
          <form onSubmit={submit}>
            {(replyTo || editing) && (
              <div className="mb-2 flex items-center gap-2 rounded-lg bg-surface-2 px-3 py-1.5 text-xs">
                {editing ? <Pencil size={14} /> : <CornerUpLeft size={14} />}
                <span className="truncate text-muted">
                  {editing ? "Mengedit pesan" : <>Membalas <strong className="text-fg">{authorOf(replyTo!)}</strong>: {replyTo!.content}</>}
                </span>
                <button type="button" onClick={() => { setReplyTo(null); if (editing) { setEditing(null); setText(""); } }} className="ml-auto" aria-label="Batal">
                  <X size={14} />
                </button>
              </div>
            )}
            {askMode && aiAvailable && !editing && (
              <div className="mb-2 flex items-start gap-2 rounded-lg border border-accent/40 bg-accent-soft px-3 py-2 text-xs">
                <Sparkles size={14} className="mt-0.5 shrink-0 text-accent" />
                <span className="text-fg">
                  Mode <strong>Ajukan Pertanyaan</strong>: pesanmu ditandai sebagai pertanyaan dan Asisten AI memberi <strong>satu jawaban awal</strong>.
                  Hanya teks pertanyaan yang dikirim ke AI, tanpa nama atau data akunmu. Jangan tulis data pribadi.
                </span>
                <button type="button" onClick={() => setAskMode(false)} className="ml-auto" aria-label="Keluar dari mode pertanyaan"><X size={14} /></button>
              </div>
            )}
            <div className="flex items-end gap-2">
              {aiAvailable && !editing && (
                <button type="button" onClick={() => setAskMode((a) => !a)} aria-pressed={askMode}
                  aria-label="Ajukan Pertanyaan ke Asisten AI" title="Ajukan Pertanyaan"
                  className={cn("inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl border px-3 text-sm font-medium",
                    askMode ? "border-accent bg-accent-soft text-accent" : "border-line text-muted hover:text-fg")}>
                  <Sparkles size={16} /><span className="hidden sm:inline">Ajukan Pertanyaan</span>
                </button>
              )}
              <label htmlFor="composer" className="sr-only">Tulis pesan</label>
              <textarea
                id="composer"
                ref={inputRef}
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && window.matchMedia("(min-width: 768px)").matches) {
                    e.preventDefault();
                    submit();
                  }
                  if (e.key === "Escape") { setReplyTo(null); setEditing(null); }
                }}
                rows={1}
                maxLength={MAX_LEN}
                placeholder={askMode && aiAvailable ? "Tulis pertanyaanmu dengan jelas (min. 15 karakter)…" : `Tulis pesan di #${room.name}`}
                className="max-h-40 min-h-11 flex-1 resize-none rounded-xl border border-line bg-surface px-3 py-2.5 text-[15px] outline-none focus:border-accent"
                style={{ height: Math.min(160, 44 + Math.max(0, text.split("\n").length - 1) * 22) }}
              />
              <button type="submit" disabled={!text.trim()} aria-label={editing ? "Simpan perubahan" : "Kirim"}
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-fg disabled:opacity-40">
                <SendHorizontal size={18} />
              </button>
            </div>
            <p className="mt-1 hidden text-[11px] text-muted sm:block">Enter untuk kirim · Shift+Enter baris baru · Jangan bagikan data pribadi atau dokumen di ruang publik.</p>
          </form>
        )}
      </div>

      <ReportDialog target={reportTarget} onClose={() => setReportTarget(null)} />
      {consentOpen && (
        <AiConsentDialog
          onClose={() => setConsentOpen(false)}
          onAccepted={() => { setHasConsent(true); setConsentOpen(false); toast("Terima kasih. Sekarang tekan Kirim untuk mengajukan pertanyaan.", "success"); }}
        />
      )}
    </div>
  );
}

function IconBtn({ label, onClick, children, danger }: { label: string; onClick: () => void; children: React.ReactNode; danger?: boolean }) {
  return (
    <button type="button" onClick={onClick} aria-label={label} title={label}
      className={cn("inline-flex h-9 w-9 items-center justify-center rounded-lg text-muted hover:bg-surface-2", danger ? "hover:text-danger" : "hover:text-fg")}>
      {children}
    </button>
  );
}
