"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { NotConfigured } from "@/components/NotConfigured";
import { useToast } from "@/components/Toast";
import { ROLE_LABELS, cn, friendlyError, timeAgo } from "@/lib/utils";
import { REPORT_REASONS } from "@/lib/types";
import { EventsTab, ProgramsTab, ScholarshipsTab } from "./ContentTabs";
import { KelasTab } from "./KelasTab";
import { AI_ROOMS, AiPanel, AnnouncementsTab, MentoringTab, PollsTab } from "./CommunityTabs";

type Tab = "laporan" | "keanggotaan" | "pengumuman" | "kelas" | "kegiatan" | "mentoring" | "polling" | "program" | "beasiswa" | "pengguna" | "kanal" | "audit";

export function AdminDashboard() {
  const { supabase, user, hasRole, loading } = useAuth();
  const isMod = hasRole("moderator");
  const isPengurus = hasRole("pengurus");
  const isTech = hasRole("admin_it");
  const isSuper = hasRole("superadmin");

  const tabs: Array<{ id: Tab; label: string; show: boolean }> = [
    { id: "laporan", label: "Laporan", show: isMod },
    { id: "keanggotaan", label: "Keanggotaan", show: isPengurus },
    { id: "pengumuman", label: "Pengumuman", show: isPengurus },
    { id: "kelas", label: "Kelas", show: isPengurus },
    { id: "kegiatan", label: "Kegiatan & Sertifikat", show: isPengurus },
    { id: "mentoring", label: "Mentoring", show: isPengurus },
    { id: "polling", label: "Polling", show: isPengurus },
    { id: "program", label: "Program", show: isPengurus },
    { id: "beasiswa", label: "Info beasiswa", show: isPengurus },
    { id: "pengguna", label: "Pengguna & Role", show: isPengurus || isMod || isTech },
    { id: "kanal", label: "Kanal & AI", show: isTech || isPengurus },
    { id: "audit", label: "Log audit", show: isTech },
  ];
  const visible = tabs.filter((t) => t.show);
  const [tab, setTab] = useState<Tab | null>(null);
  const current = tab ?? visible[0]?.id ?? null;

  if (!supabase) return <NotConfigured feature="Dashboard" />;
  if (loading) return <div className="skeleton h-96" />;
  if (!user || visible.length === 0) {
    return (
      <div className="rounded-2xl border border-line bg-surface p-6 text-center">
        <p className="font-semibold">Halaman ini khusus pengurus, moderator, dan admin.</p>
        <Link href="/" className="mt-3 inline-block text-accent">Kembali ke beranda</Link>
      </div>
    );
  }

  return (
    <div>
      <h1 className="text-2xl font-bold">Dashboard pengurus</h1>
      <p className="mt-1 text-sm text-muted">Semua tindakan sensitif tercatat di log audit. Hak akses diperiksa ulang oleh database.</p>
      <div role="tablist" className="mt-6 flex gap-1 overflow-x-auto border-b border-line">
        {visible.map((t) => (
          <button key={t.id} role="tab" aria-selected={current === t.id} onClick={() => setTab(t.id)}
            className={cn("shrink-0 border-b-2 px-4 py-2.5 text-sm font-medium", current === t.id ? "border-accent text-fg" : "border-transparent text-muted hover:text-fg")}>
            {t.label}
          </button>
        ))}
      </div>
      <div className="mt-6">
        {current === "laporan" && <ReportsTab />}
        {current === "keanggotaan" && <MembershipTab />}
        {current === "pengumuman" && <AnnouncementsTab />}
        {current === "kelas" && <KelasTab />}
        {current === "kegiatan" && <EventsTab />}
        {current === "mentoring" && <MentoringTab />}
        {current === "polling" && <PollsTab />}
        {current === "program" && <ProgramsTab />}
        {current === "beasiswa" && <ScholarshipsTab />}
        {current === "pengguna" && <UsersTab canAssign={isSuper} canApproveMember={isPengurus} canSuspend={isMod} />}
        {current === "kanal" && <RoomsTab canToggle={isTech} />}
        {current === "audit" && <AuditTab />}
      </div>
    </div>
  );
}

// ---------- Laporan ----------
type Report = { id: string; target_type: string; target_id: string; reason: string; details: string | null; status: string; created_at: string };

function ReportsTab() {
  const { supabase } = useAuth();
  const toast = useToast();
  const [status, setStatus] = useState<"open" | "resolved" | "dismissed">("open");
  const [rows, setRows] = useState<Report[] | null>(null);
  const [previews, setPreviews] = useState<Record<string, { text: string; author: string | null; link?: string } | null>>({});

  const load = useCallback(async () => {
    if (!supabase) return;
    const { data, error } = await supabase.from("moderation_reports").select("*").eq("status", status).order("created_at", { ascending: false }).limit(100);
    if (error) return toast(friendlyError(error), "error");
    const list = (data as Report[]) ?? [];
    setRows(list);
    const out: typeof previews = {};
    for (const r of list) {
      if (r.target_type === "message") {
        const { data: m } = await supabase.from("messages").select("content, user_id, deleted_at, room_id").eq("id", r.target_id).maybeSingle();
        out[r.id] = m ? { text: m.deleted_at ? "[sudah dihapus]" : m.content, author: m.user_id } : null;
      } else if (r.target_type === "forum_topic") {
        const { data: t } = await supabase.from("forum_topics").select("title, user_id, deleted_at").eq("id", r.target_id).maybeSingle();
        out[r.id] = t ? { text: t.deleted_at ? "[sudah dihapus]" : t.title, author: t.user_id, link: `/forum/t/${r.target_id}` } : null;
      } else if (r.target_type === "forum_reply") {
        const { data: t } = await supabase.from("forum_replies").select("body, user_id, deleted_at, topic_id").eq("id", r.target_id).maybeSingle();
        out[r.id] = t ? { text: t.deleted_at ? "[sudah dihapus]" : t.body, author: t.user_id, link: `/forum/t/${t.topic_id}#r-${r.target_id}` } : null;
      } else if (r.target_type === "class_comment") {
        const { data: t } = await supabase.from("class_comments").select("body, user_id, is_hidden, session_id, classes(slug), class_sessions(number)").eq("id", r.target_id).maybeSingle();
        const row = t as unknown as { body: string; user_id: string | null; is_hidden: boolean; classes: { slug: string } | null; class_sessions: { number: number } | null } | null;
        out[r.id] = row ? { text: row.is_hidden ? "[sudah dihapus]" : row.body, author: row.user_id,
          link: row.classes ? `/kelas/${row.classes.slug}${row.class_sessions ? `/${row.class_sessions.number}` : ""}` : undefined } : null;
      } else if (r.target_type === "class_work") {
        const { data: t } = await supabase.from("class_works").select("title, description, user_id, is_hidden, classes(slug)").eq("id", r.target_id).maybeSingle();
        const row = t as unknown as { title: string; description: string | null; user_id: string | null; is_hidden: boolean; classes: { slug: string } | null } | null;
        out[r.id] = row ? { text: row.is_hidden ? "[sudah dihapus]" : `Karya: ${row.title}${row.description ? ` — ${row.description}` : ""}`, author: row.user_id,
          link: row.classes ? `/kelas/${row.classes.slug}#karya` : undefined } : null;
      }
    }
    setPreviews(out);
  }, [supabase, status, toast]);

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load(); }, [load]);

  const act = async (fn: () => PromiseLike<{ error: unknown }>, ok: string) => {
    const { error } = await fn();
    if (error) return toast(friendlyError(error), "error");
    toast(ok, "success");
    load();
  };

  const removeContent = (r: Report) => {
    const reason = prompt("Alasan penghapusan:");
    if (reason === null || !supabase) return;
    const rpc = r.target_type === "class_comment" || r.target_type === "class_work"
      ? supabase.rpc("set_class_content_hidden", { p_type: r.target_type, p_id: r.target_id, p_hidden: true })
      : r.target_type === "message" ? supabase.rpc("delete_message", { p_message: r.target_id, p_reason: reason })
      : r.target_type === "forum_topic" ? supabase.rpc("forum_delete_topic", { p_topic: r.target_id, p_reason: reason })
      : supabase.rpc("forum_delete_reply", { p_reply: r.target_id, p_reason: reason });
    act(() => rpc, "Konten dihapus.");
  };

  const resolve = (r: Report, s: "resolved" | "dismissed") => {
    const note = prompt(s === "resolved" ? "Catatan penyelesaian:" : "Alasan laporan diabaikan:");
    if (note === null || !supabase) return;
    act(() => supabase.rpc("resolve_report", { p_report: r.id, p_status: s, p_note: note }), "Laporan diperbarui.");
  };

  const reason = (v: string) => REPORT_REASONS.find((x) => x.value === v)?.label ?? v;

  return (
    <div>
      <div className="flex gap-2">
        {(["open", "resolved", "dismissed"] as const).map((s) => (
          <button key={s} onClick={() => setStatus(s)} className={cn("h-9 rounded-full px-3 text-sm", status === s ? "bg-accent text-accent-fg" : "border border-line text-muted")}>
            {s === "open" ? "Terbuka" : s === "resolved" ? "Selesai" : "Diabaikan"}
          </button>
        ))}
      </div>
      <p className="mt-3 text-xs text-muted">Kritik yang sopan dan rating rendah tidak boleh dihapus hanya karena bernada negatif. Hapus hanya pelanggaran aturan.</p>
      {rows === null ? <div className="skeleton mt-4 h-40" /> : rows.length === 0 ? (
        <p className="mt-6 text-muted">Tidak ada laporan.</p>
      ) : (
        <ul className="mt-4 space-y-3">
          {rows.map((r) => {
            const pv = previews[r.id];
            return (
              <li key={r.id} className="rounded-2xl border border-line bg-surface p-4 text-sm">
                <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
                  <span className="rounded-full bg-danger/15 px-2 py-0.5 text-danger">{reason(r.reason)}</span>
                  <span>{r.target_type}</span><span>· {timeAgo(r.created_at)}</span>
                </div>
                <blockquote className="mt-2 line-clamp-4 rounded-lg bg-surface-2 p-3">
                  {pv === undefined ? "Memuat…" : pv === null ? <em className="text-muted">Konten tidak dapat diakses (mungkin di ruang yang bukan wewenangmu).</em> : pv.text}
                </blockquote>
                {r.details && <p className="mt-2 text-muted">Keterangan pelapor: {r.details}</p>}
                {r.status === "open" && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {pv?.link && <Link href={pv.link} className="h-9 rounded-lg border border-line px-3 leading-9">Lihat</Link>}
                    {pv && pv.text !== "[sudah dihapus]" && <button onClick={() => removeContent(r)} className="h-9 rounded-lg bg-danger px-3 font-semibold text-white">Hapus konten</button>}
                    {pv?.author && <button onClick={() => { const why = prompt("Alasan penangguhan akun:"); if (why !== null && supabase) act(() => supabase.rpc("set_user_suspended", { p_user: pv.author, p_suspended: true, p_reason: why }), "Akun ditangguhkan."); }} className="h-9 rounded-lg border border-danger/50 px-3 text-danger">Tangguhkan penulis</button>}
                    <button onClick={() => resolve(r, "resolved")} className="h-9 rounded-lg border border-line px-3">Tandai selesai</button>
                    <button onClick={() => resolve(r, "dismissed")} className="h-9 rounded-lg border border-line px-3 text-muted">Abaikan</button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

// ---------- Keanggotaan ----------
type MReq = { id: string; user_id: string; message: string | null; created_at: string };

function MembershipTab() {
  const { supabase } = useAuth();
  const toast = useToast();
  const [rows, setRows] = useState<MReq[] | null>(null);
  const [names, setNames] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    if (!supabase) return;
    const { data } = await supabase.from("membership_requests").select("id, user_id, message, created_at").eq("status", "pending").order("created_at");
    const list = (data as MReq[]) ?? [];
    setRows(list);
    if (list.length) {
      const { data: p } = await supabase.from("profile_public").select("id, display_name").in("id", list.map((r) => r.user_id));
      setNames(Object.fromEntries(((p as { id: string; display_name: string }[]) ?? []).map((x) => [x.id, x.display_name])));
    }
  }, [supabase]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load(); }, [load]);

  const decide = async (r: MReq, approve: boolean) => {
    const note = prompt(approve ? "Catatan (mis. 'Terverifikasi di grup WA'):" : "Alasan penolakan:");
    if (note === null || !supabase) return;
    const { error } = await supabase.rpc("decide_membership", { p_request: r.id, p_approve: approve, p_note: note });
    if (error) return toast(friendlyError(error), "error");
    toast(approve ? "Disetujui sebagai anggota resmi." : "Permohonan ditolak.", "success");
    load();
  };

  return rows === null ? <div className="skeleton h-40" /> : rows.length === 0 ? (
    <p className="text-muted">Tidak ada permohonan yang menunggu.</p>
  ) : (
    <ul className="space-y-3">
      {rows.map((r) => (
        <li key={r.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-surface p-4 text-sm">
          <div className="min-w-0 flex-1">
            <p className="font-semibold">{names[r.user_id] ?? "…"}</p>
            <p className="text-muted">Nama di grup WA: {r.message ?? "-"} · {timeAgo(r.created_at)}</p>
          </div>
          <button onClick={() => decide(r, true)} className="h-9 rounded-lg bg-success px-3 font-semibold text-white">Setujui</button>
          <button onClick={() => decide(r, false)} className="h-9 rounded-lg border border-line px-3">Tolak</button>
        </li>
      ))}
    </ul>
  );
}

// ---------- Pengguna & role ----------
type URow = { id: string; display_name: string; is_suspended: boolean; roles: string[]; created_at: string };
const ALL_ROLES = ["member", "mentor", "moderator", "pengurus", "admin_it", "superadmin"];

function UsersTab({ canAssign, canApproveMember, canSuspend }: { canAssign: boolean; canApproveMember: boolean; canSuspend: boolean }) {
  const { supabase, user } = useAuth();
  const toast = useToast();
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<URow[] | null>(null);

  const load = useCallback(async (search?: string) => {
    if (!supabase) return;
    const { data, error } = await supabase.rpc("admin_list_users", { p_search: search || null });
    if (error) return toast(friendlyError(error), "error");
    setRows((data as URow[]) ?? []);
  }, [supabase, toast]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load(); }, [load]);

  const toggleRole = async (u: URow, role: string) => {
    if (!supabase) return;
    const has = u.roles.includes(role);
    const note = prompt(has ? `Alasan mencabut ${ROLE_LABELS[role]}:` : `Catatan penetapan ${ROLE_LABELS[role]} (mis. divisi/jabatan):`);
    if (note === null) return;
    const { error } = has
      ? await supabase.rpc("revoke_role", { p_user: u.id, p_role: role, p_note: note })
      : await supabase.rpc("assign_role", { p_user: u.id, p_role: role, p_division: null, p_note: note });
    if (error) return toast(friendlyError(error), "error");
    toast("Role diperbarui.", "success");
    load(q);
  };

  const suspend = async (u: URow) => {
    if (!supabase) return;
    const why = prompt(u.is_suspended ? "Alasan mencabut penangguhan:" : "Alasan penangguhan:");
    if (why === null) return;
    const { error } = await supabase.rpc("set_user_suspended", { p_user: u.id, p_suspended: !u.is_suspended, p_reason: why });
    if (error) return toast(friendlyError(error), "error");
    load(q);
  };

  return (
    <div>
      <form onSubmit={(e) => { e.preventDefault(); load(q); }} className="flex gap-2">
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari nama…" className="h-10 flex-1 rounded-xl border border-line bg-surface px-3 outline-none focus:border-accent" />
        <button className="h-10 rounded-xl border border-line px-4 text-sm">Cari</button>
      </form>
      {!canAssign && <p className="mt-2 text-xs text-muted">Hanya superadmin yang dapat menetapkan role selain Anggota Resmi.</p>}
      {rows === null ? <div className="skeleton mt-4 h-40" /> : (
        <ul className="mt-4 divide-y divide-line rounded-2xl border border-line bg-surface">
          {rows.map((u) => (
            <li key={u.id} className="flex flex-col gap-2 p-4 text-sm sm:flex-row sm:items-center">
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{u.display_name} {u.id === user?.id && <span className="text-xs text-muted">(kamu)</span>}</p>
                <p className="text-xs text-muted">Bergabung {timeAgo(u.created_at)}{u.is_suspended && <span className="ml-2 text-danger">· Ditangguhkan</span>}</p>
              </div>
              <div className="flex flex-wrap gap-1">
                {ALL_ROLES.map((r) => {
                  const has = u.roles.includes(r);
                  const allowed = canAssign || (r === "member" && canApproveMember);
                  return (
                    <button key={r} disabled={!allowed} onClick={() => toggleRole(u, r)} title={allowed ? (has ? "Klik untuk mencabut" : "Klik untuk menetapkan") : "Tidak berwenang"}
                      className={cn("h-7 rounded-full px-2.5 text-xs", has ? "bg-accent text-accent-fg" : "border border-line text-muted", !allowed && "cursor-not-allowed opacity-50")}>
                      {ROLE_LABELS[r]}
                    </button>
                  );
                })}
                {canSuspend && u.id !== user?.id && (
                  <button onClick={() => suspend(u)} className="h-7 rounded-full border border-danger/50 px-2.5 text-xs text-danger">
                    {u.is_suspended ? "Pulihkan" : "Tangguhkan"}
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

// ---------- Kanal ----------
type RRow = { id: string; slug: string; name: string; access: string; guest_readable: boolean; is_active: boolean; ai_enabled: boolean };

function RoomsTab({ canToggle }: { canToggle: boolean }) {
  const { supabase } = useAuth();
  const toast = useToast();
  const [rows, setRows] = useState<RRow[] | null>(null);
  const load = useCallback(async () => {
    if (!supabase) return;
    const { data, error } = await supabase.rpc("admin_list_rooms");
    if (error) return toast(friendlyError(error), "error");
    setRows((data as RRow[]) ?? []);
  }, [supabase, toast]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load(); }, [load]);

  const toggle = async (r: RRow) => {
    if (!supabase) return;
    const { error } = await supabase.rpc("set_room_active", { p_room: r.id, p_active: !r.is_active });
    if (error) return toast(friendlyError(error), "error");
    toast(r.is_active ? "Kanal dinonaktifkan." : "Kanal diaktifkan.", "success");
    load();
  };

  const toggleAi = async (r: RRow) => {
    if (!supabase) return;
    const { error } = await supabase.rpc("set_room_ai", { p_room: r.id, p_enabled: !r.ai_enabled });
    if (error) return toast(friendlyError(error), "error");
    toast(r.ai_enabled ? `AI dimatikan di #${r.name}.` : `AI dinyalakan di #${r.name}.`, "success");
    load();
  };

  const accessLabel: Record<string, string> = { public: "Publik", member: "Anggota", pengurus: "Pengurus" };
  return rows === null ? <div className="skeleton h-40" /> : (
    <div>
      <AiPanel />
      <p className="mb-3 text-xs text-muted">AI hanya bisa dinyalakan di #scholarship-discussion, #academic-support, #technology-and-ai, dan #career-and-growth (sesuai kesepakatan pengurus).</p>
      <ul className="divide-y divide-line rounded-2xl border border-line bg-surface">
        {rows.map((r) => (
          <li key={r.id} className="flex items-center gap-3 p-4 text-sm">
            <div className="min-w-0 flex-1">
              <p className="font-semibold">#{r.name}</p>
              <p className="text-xs text-muted">{accessLabel[r.access]}{r.guest_readable ? " · bisa dibaca tamu" : ""} · AI {r.ai_enabled ? "aktif" : "mati"}</p>
            </div>
            <span className={cn("rounded-full px-2 py-0.5 text-xs", r.is_active ? "bg-success/15 text-success" : "bg-surface-3 text-muted")}>{r.is_active ? "Aktif" : "Nonaktif"}</span>
            {AI_ROOMS.includes(r.slug) && (
              <button onClick={() => toggleAi(r)} className={cn("h-9 rounded-lg border px-3", r.ai_enabled ? "border-accent text-accent" : "border-line")}>
                {r.ai_enabled ? "Matikan AI" : "Nyalakan AI"}
              </button>
            )}
            {canToggle && <button onClick={() => toggle(r)} className="h-9 rounded-lg border border-line px-3">{r.is_active ? "Nonaktifkan" : "Aktifkan"}</button>}
          </li>
        ))}
      </ul>
    </div>
  );
}

// ---------- Audit ----------
type ARow = { id: number; actor_id: string | null; action: string; target_type: string | null; target_id: string | null; details: Record<string, unknown>; created_at: string };

function AuditTab() {
  const { supabase } = useAuth();
  const [rows, setRows] = useState<ARow[] | null>(null);
  const [names, setNames] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!supabase) return;
    supabase.from("audit_logs").select("*").order("created_at", { ascending: false }).limit(200).then(async ({ data }) => {
      const list = (data as ARow[]) ?? [];
      setRows(list);
      const ids = Array.from(new Set(list.map((r) => r.actor_id).filter(Boolean))) as string[];
      if (ids.length) {
        const { data: p } = await supabase.from("profile_public").select("id, display_name").in("id", ids);
        setNames(Object.fromEntries(((p as { id: string; display_name: string }[]) ?? []).map((x) => [x.id, x.display_name])));
      }
    });
  }, [supabase]);
  return rows === null ? <div className="skeleton h-40" /> : rows.length === 0 ? <p className="text-muted">Belum ada catatan.</p> : (
    <div className="overflow-x-auto rounded-2xl border border-line">
      <table className="w-full text-left text-sm">
        <thead className="bg-surface-2 text-xs text-muted"><tr><th className="p-3">Waktu</th><th className="p-3">Pelaku</th><th className="p-3">Aksi</th><th className="p-3">Detail</th></tr></thead>
        <tbody className="divide-y divide-line">
          {rows.map((r) => (
            <tr key={r.id} className="align-top">
              <td className="whitespace-nowrap p-3 text-muted">{new Date(r.created_at).toLocaleString("id-ID")}</td>
              <td className="p-3">{r.actor_id ? names[r.actor_id] ?? "…" : "-"}</td>
              <td className="p-3 font-mono text-xs">{r.action}</td>
              <td className="p-3 font-mono text-xs text-muted">{JSON.stringify(r.details)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
