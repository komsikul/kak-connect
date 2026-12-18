"use client";
import { useCallback, useEffect, useState } from "react";
import { Pencil, Plus, Trash2, X } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { useToast } from "@/components/Toast";
import { cn, friendlyError, timeAgo } from "@/lib/utils";
import { MENTORING_CATEGORY, MENTORING_STATUS, type Announcement, type MentoringRequest, type Poll } from "@/lib/types";

export const AI_ROOMS = ["scholarship-discussion", "academic-support", "technology-and-ai", "career-and-growth"];

const input = "h-10 w-full rounded-lg border border-line bg-bg px-3 text-sm outline-none focus:border-accent";
const area = "w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm outline-none focus:border-accent";

function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div role="dialog" aria-modal="true" aria-label={title} className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 sm:items-center sm:p-4">
      <div className="max-h-[92dvh] w-full max-w-xl overflow-y-auto rounded-t-2xl border border-line bg-surface p-5 sm:rounded-2xl">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-bold">{title}</h2>
          <button onClick={onClose} aria-label="Tutup" className="inline-flex h-9 w-9 items-center justify-center rounded-lg hover:bg-surface-2"><X size={18} /></button>
        </div>
        <div className="mt-4">{children}</div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Pengaturan Asisten AI (ditampilkan di tab Kanal)                    */
/* ------------------------------------------------------------------ */
export function AiPanel() {
  const { supabase } = useAuth();
  const toast = useToast();
  const [enabled, setEnabled] = useState(false);
  const [daily, setDaily] = useState(0);
  const [perUser, setPerUser] = useState(0);
  const [usage, setUsage] = useState<{ answered: number; failed: number; total_answered: number } | null>(null);
  const [loaded, setLoaded] = useState(false);

  const load = useCallback(async () => {
    if (!supabase) return;
    const [{ data: s }, { data: u }] = await Promise.all([
      supabase.from("app_settings").select("value").eq("key", "ai").maybeSingle(),
      supabase.rpc("ai_usage_today"),
    ]);
    const v = (s?.value ?? {}) as { enabled?: boolean; daily_quota?: number; per_user_daily?: number };
    setEnabled(Boolean(v.enabled));
    setDaily(v.daily_quota ?? 0);
    setPerUser(v.per_user_daily ?? 0);
    setUsage(u as typeof usage);
    setLoaded(true);
  }, [supabase]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load(); }, [load]);

  const save = async (nextEnabled = enabled) => {
    if (!supabase) return;
    if (nextEnabled && (daily < 1 || perUser < 1)) return toast("Isi kuota harian dan jatah per orang minimal 1 sebelum menyalakan AI.", "error");
    const { error } = await supabase.rpc("set_ai_settings", { p_enabled: nextEnabled, p_daily_quota: daily, p_per_user_daily: perUser });
    if (error) return toast(friendlyError(error), "error");
    toast(nextEnabled ? "Asisten AI aktif sesuai kuota." : "Pengaturan AI disimpan.", "success");
    load();
  };

  if (!loaded) return <div className="skeleton mb-4 h-32" />;
  return (
    <section className="mb-5 rounded-2xl border border-line bg-surface p-4">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="font-semibold">Asisten AI</h2>
        <span className={cn("rounded-full px-2 py-0.5 text-xs", enabled ? "bg-success/15 text-success" : "bg-surface-3 text-muted")}>{enabled ? "Menyala" : "Mati"}</span>
        <button onClick={() => save(!enabled)} className="ml-auto h-9 rounded-lg border border-line px-3 text-sm">{enabled ? "Matikan semua" : "Nyalakan"}</button>
      </div>
      <p className="mt-1 text-xs text-muted">
        AI hanya menjawab pertanyaan yang dikirim lewat tombol <strong>Ajukan Pertanyaan</strong>, satu jawaban awal per pertanyaan.
        Selain menyala di sini, AI juga harus dinyalakan per kanal di bawah dan kunci Gemini harus terpasang di Netlify. Biaya tetap Rp0: bila kuota habis, AI berhenti sampai besok.
      </p>
      <p className="mt-2 rounded-lg bg-danger/10 p-2 text-xs text-danger">
        Jangan nyalakan AI selama situs dipakai siswa di bawah 18 tahun (mis. kelas KKN SMK). Ketentuan Gemini API melarang layanan yang ditujukan atau kemungkinan besar diakses pengguna di bawah 18 tahun.
      </p>
      <div className="mt-3 grid gap-3 sm:grid-cols-3">
        <label className="text-sm">Kuota semua orang / hari
          <input className={input} inputMode="numeric" value={daily} onChange={(e) => setDaily(Math.min(500, Number(e.target.value.replace(/\D/g, "") || 0)))} />
        </label>
        <label className="text-sm">Jatah per orang / hari
          <input className={input} inputMode="numeric" value={perUser} onChange={(e) => setPerUser(Math.min(20, Number(e.target.value.replace(/\D/g, "") || 0)))} />
        </label>
        <div className="flex items-end"><button onClick={() => save()} className="h-10 w-full rounded-lg bg-accent px-4 text-sm font-semibold text-accent-fg">Simpan kuota</button></div>
      </div>
      {usage && <p className="mt-3 text-xs text-muted">Hari ini: {usage.answered} dijawab, {usage.failed} gagal · Total sejak awal: {usage.total_answered} jawaban.</p>}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Pengumuman                                                          */
/* ------------------------------------------------------------------ */
type AForm = { id?: string; title: string; body: string; link_url: string; link_label: string; is_pinned: boolean; is_published: boolean };
const emptyA: AForm = { title: "", body: "", link_url: "", link_label: "", is_pinned: false, is_published: true };

export function AnnouncementsTab() {
  const { supabase } = useAuth();
  const toast = useToast();
  const [rows, setRows] = useState<Announcement[] | null>(null);
  const [form, setForm] = useState<AForm | null>(null);

  const load = useCallback(async () => {
    if (!supabase) return;
    const { data, error } = await supabase.from("announcements").select("*").order("is_pinned", { ascending: false }).order("created_at", { ascending: false });
    if (error) return toast(friendlyError(error), "error");
    setRows((data as Announcement[]) ?? []);
  }, [supabase, toast]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load(); }, [load]);

  const save = async () => {
    if (!supabase || !form) return;
    const link = form.link_url.trim();
    if (link && !/^(https?:\/\/|\/)/.test(link)) return toast("Tautan harus diawali https:// atau / (halaman situs).", "error");
    const payload = {
      title: form.title.trim(), body: form.body.trim(), link_url: link || null,
      link_label: form.link_label.trim() || null, is_pinned: form.is_pinned, is_published: form.is_published,
    };
    if (payload.title.length < 3 || payload.body.length < 3) return toast("Judul dan isi wajib diisi.", "error");
    const { error } = form.id ? await supabase.from("announcements").update(payload).eq("id", form.id) : await supabase.from("announcements").insert(payload);
    if (error) return toast(friendlyError(error), "error");
    toast("Pengumuman disimpan.", "success"); setForm(null); load();
  };
  const remove = async (a: Announcement) => {
    if (!supabase || !confirm(`Hapus pengumuman "${a.title}"?`)) return;
    const { error } = await supabase.from("announcements").delete().eq("id", a.id);
    if (error) return toast(friendlyError(error), "error");
    load();
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">Pengumuman tampil di beranda dan halaman Komunitas. Yang disematkan selalu di atas.</p>
        <button onClick={() => setForm({ ...emptyA })} className="inline-flex h-10 items-center gap-2 rounded-xl bg-accent px-4 text-sm font-semibold text-accent-fg"><Plus size={16} /> Buat pengumuman</button>
      </div>
      {rows === null ? <div className="skeleton mt-4 h-32" /> : rows.length === 0 ? <p className="mt-4 text-sm text-muted">Belum ada pengumuman.</p> : (
        <ul className="mt-4 space-y-2">
          {rows.map((a) => (
            <li key={a.id} className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-3">
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{a.is_pinned && "📌 "}{a.title}</p>
                <p className="text-xs text-muted">{timeAgo(a.created_at)}{a.is_published ? "" : " · disembunyikan"}</p>
              </div>
              <button onClick={() => setForm({ id: a.id, title: a.title, body: a.body, link_url: a.link_url ?? "", link_label: a.link_label ?? "", is_pinned: a.is_pinned, is_published: a.is_published })} aria-label="Ubah" className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-line"><Pencil size={15} /></button>
              <button onClick={() => remove(a)} aria-label="Hapus" className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-danger/40 text-danger"><Trash2 size={15} /></button>
            </li>
          ))}
        </ul>
      )}
      {form && (
        <Modal title={form.id ? "Ubah pengumuman" : "Buat pengumuman"} onClose={() => setForm(null)}>
          <div className="space-y-3">
            <label className="block text-sm">Judul<input className={input} maxLength={160} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></label>
            <label className="block text-sm">Isi<textarea rows={5} maxLength={4000} className={area} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} /></label>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-sm">Tautan (opsional)<input className={input} placeholder="https:// atau /kegiatan/..." value={form.link_url} onChange={(e) => setForm({ ...form, link_url: e.target.value })} /></label>
              <label className="block text-sm">Teks tombol<input className={input} maxLength={60} placeholder="Daftar sekarang" value={form.link_label} onChange={(e) => setForm({ ...form, link_label: e.target.value })} /></label>
            </div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.is_pinned} onChange={(e) => setForm({ ...form, is_pinned: e.target.checked })} /> Sematkan di atas</label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.is_published} onChange={(e) => setForm({ ...form, is_published: e.target.checked })} /> Tampilkan di situs</label>
          </div>
          <div className="mt-5 flex justify-end gap-2">
            <button onClick={() => setForm(null)} className="h-10 rounded-xl border border-line px-4 text-sm">Batal</button>
            <button onClick={save} className="h-10 rounded-xl bg-accent px-4 text-sm font-semibold text-accent-fg">Simpan</button>
          </div>
        </Modal>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Permintaan mentoring                                                */
/* ------------------------------------------------------------------ */
export function MentoringTab() {
  const { supabase } = useAuth();
  const toast = useToast();
  const [rows, setRows] = useState<MentoringRequest[] | null>(null);
  const [names, setNames] = useState<Record<string, string>>({});
  const [filter, setFilter] = useState<"berjalan" | "semua">("berjalan");
  const [edit, setEdit] = useState<{ id: string; status: string; mentor: string; note: string } | null>(null);

  const load = useCallback(async () => {
    if (!supabase) return;
    let q = supabase.from("mentoring_requests").select("*").order("created_at", { ascending: false }).limit(200);
    if (filter === "berjalan") q = q.in("status", ["baru", "diproses", "terhubung"]);
    const { data, error } = await q;
    if (error) return toast(friendlyError(error), "error");
    const list = (data as MentoringRequest[]) ?? [];
    setRows(list);
    const ids = Array.from(new Set(list.map((r) => r.user_id).filter(Boolean))) as string[];
    if (ids.length) {
      const { data: p } = await supabase.from("profile_public").select("id, display_name").in("id", ids);
      setNames(Object.fromEntries(((p as { id: string; display_name: string }[]) ?? []).map((x) => [x.id, x.display_name])));
    }
  }, [supabase, toast, filter]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load(); }, [load]);

  const save = async () => {
    if (!supabase || !edit) return;
    const { error } = await supabase.rpc("set_mentoring_status", { p_id: edit.id, p_status: edit.status, p_mentor_name: edit.mentor, p_note: edit.note });
    if (error) return toast(friendlyError(error), "error");
    toast("Status diperbarui. Pemohon mendapat notifikasi.", "success"); setEdit(null); load();
  };

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <p className="mr-auto text-sm text-muted">Hanya pengurus yang melihat daftar ini. Kontak pemohon otomatis dihapus saat status Selesai/Dibatalkan.</p>
        {(["berjalan", "semua"] as const).map((f) => (
          <button key={f} onClick={() => setFilter(f)} className={cn("h-9 rounded-lg border px-3 text-sm", filter === f ? "border-accent text-accent" : "border-line")}>{f === "berjalan" ? "Berjalan" : "Semua"}</button>
        ))}
      </div>
      {rows === null ? <div className="skeleton mt-4 h-32" /> : rows.length === 0 ? <p className="mt-4 text-sm text-muted">Belum ada permintaan.</p> : (
        <ul className="mt-4 space-y-2">
          {rows.map((r) => (
            <li key={r.id} className="rounded-2xl border border-line bg-surface p-4 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-surface-2 px-2 py-0.5 text-xs">{MENTORING_CATEGORY[r.category]}</span>
                <span className="rounded-full bg-accent-soft px-2 py-0.5 text-xs text-accent">{MENTORING_STATUS[r.status]}</span>
                <span className="ml-auto text-xs text-muted">{timeAgo(r.created_at)}</span>
              </div>
              <p className="mt-2 font-semibold">{r.topic}</p>
              <p className="mt-1 whitespace-pre-line text-muted">{r.details}</p>
              <p className="mt-2 text-xs text-muted">
                Dari: <strong className="text-fg">{r.user_id ? names[r.user_id] ?? "…" : "Akun terhapus"}</strong>
                {r.contact && <> · Kontak: <strong className="text-fg">{r.contact}</strong></>}
                {r.mentor_name && <> · Mentor: {r.mentor_name}</>}
              </p>
              <button onClick={() => setEdit({ id: r.id, status: r.status, mentor: r.mentor_name ?? "", note: r.pengurus_note ?? "" })} className="mt-3 h-9 rounded-lg border border-line px-3">Ubah status</button>
            </li>
          ))}
        </ul>
      )}
      {edit && (
        <Modal title="Ubah status mentoring" onClose={() => setEdit(null)}>
          <div className="space-y-3">
            <label className="block text-sm">Status
              <select className={input} value={edit.status} onChange={(e) => setEdit({ ...edit, status: e.target.value })}>
                {Object.entries(MENTORING_STATUS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </label>
            <label className="block text-sm">Nama mentor (opsional)<input className={input} maxLength={120} value={edit.mentor} onChange={(e) => setEdit({ ...edit, mentor: e.target.value })} /></label>
            <label className="block text-sm">Catatan untuk pemohon (opsional)
              <textarea rows={3} maxLength={1000} className={area} value={edit.note} onChange={(e) => setEdit({ ...edit, note: e.target.value })} placeholder="Mis. mentor akan menghubungi lewat kontak yang kamu berikan." />
            </label>
          </div>
          <div className="mt-5 flex justify-end gap-2">
            <button onClick={() => setEdit(null)} className="h-10 rounded-xl border border-line px-4 text-sm">Batal</button>
            <button onClick={save} className="h-10 rounded-xl bg-accent px-4 text-sm font-semibold text-accent-fg">Simpan</button>
          </div>
        </Modal>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Polling                                                             */
/* ------------------------------------------------------------------ */
export function PollsTab() {
  const { supabase } = useAuth();
  const toast = useToast();
  const [rows, setRows] = useState<Poll[] | null>(null);
  const [form, setForm] = useState<{ question: string; description: string; options: string; closes: string } | null>(null);

  const load = useCallback(async () => {
    if (!supabase) return;
    const { data, error } = await supabase.from("polls").select("*").order("created_at", { ascending: false });
    if (error) return toast(friendlyError(error), "error");
    setRows((data as Poll[]) ?? []);
  }, [supabase, toast]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load(); }, [load]);

  const create = async () => {
    if (!supabase || !form) return;
    const options = form.options.split("\n").map((o) => o.trim()).filter(Boolean);
    if (form.question.trim().length < 5) return toast("Pertanyaan minimal 5 karakter.", "error");
    if (options.length < 2 || options.length > 8) return toast("Isi 2–8 pilihan, satu per baris.", "error");
    const { data, error } = await supabase.from("polls").insert({
      question: form.question.trim(), description: form.description.trim() || null,
      closes_at: form.closes ? new Date(`${form.closes}T23:59:00+07:00`).toISOString() : null,
    }).select("id").single();
    if (error) return toast(friendlyError(error), "error");
    const { error: e2 } = await supabase.from("poll_options").insert(options.map((label, i) => ({ poll_id: (data as { id: string }).id, label, sort_order: i })));
    if (e2) return toast(friendlyError(e2), "error");
    toast("Polling dibuat.", "success"); setForm(null); load();
  };
  const setOpen = async (p: Poll, open: boolean) => {
    if (!supabase) return;
    const { error } = await supabase.from("polls").update({ is_open: open }).eq("id", p.id);
    if (error) return toast(friendlyError(error), "error");
    load();
  };
  const remove = async (p: Poll) => {
    if (!supabase || !confirm(`Hapus polling "${p.question}" beserta suaranya?`)) return;
    const { error } = await supabase.from("polls").delete().eq("id", p.id);
    if (error) return toast(friendlyError(error), "error");
    load();
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">Polling tampil di halaman Komunitas. Hanya jumlah suara yang terlihat, bukan siapa memilih apa.</p>
        <button onClick={() => setForm({ question: "", description: "", options: "", closes: "" })} className="inline-flex h-10 items-center gap-2 rounded-xl bg-accent px-4 text-sm font-semibold text-accent-fg"><Plus size={16} /> Buat polling</button>
      </div>
      {rows === null ? <div className="skeleton mt-4 h-32" /> : rows.length === 0 ? <p className="mt-4 text-sm text-muted">Belum ada polling.</p> : (
        <ul className="mt-4 space-y-2">
          {rows.map((p) => (
            <li key={p.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-surface p-3">
              <div className="min-w-0 flex-1">
                <p className="font-medium">{p.question}</p>
                <p className="text-xs text-muted">{p.is_open ? "Dibuka" : "Ditutup"}{p.closes_at ? ` · tutup otomatis ${new Date(p.closes_at).toLocaleDateString("id-ID")}` : ""}</p>
              </div>
              <button onClick={() => setOpen(p, !p.is_open)} className="h-9 rounded-lg border border-line px-3 text-sm">{p.is_open ? "Tutup" : "Buka lagi"}</button>
              <button onClick={() => remove(p)} aria-label="Hapus" className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-danger/40 text-danger"><Trash2 size={15} /></button>
            </li>
          ))}
        </ul>
      )}
      {form && (
        <Modal title="Buat polling" onClose={() => setForm(null)}>
          <div className="space-y-3">
            <label className="block text-sm">Pertanyaan<input className={input} maxLength={200} value={form.question} onChange={(e) => setForm({ ...form, question: e.target.value })} placeholder="Tema webinar #6 yang kamu mau?" /></label>
            <label className="block text-sm">Keterangan (opsional)<textarea rows={2} maxLength={500} className={area} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></label>
            <label className="block text-sm">Pilihan (satu per baris, 2–8)<textarea rows={5} className={area} value={form.options} onChange={(e) => setForm({ ...form, options: e.target.value })} placeholder={"Beasiswa luar negeri\nStatistik SPSS\nPublikasi jurnal"} /></label>
            <label className="block text-sm">Tutup otomatis (opsional)<input type="date" className={input} value={form.closes} onChange={(e) => setForm({ ...form, closes: e.target.value })} /></label>
          </div>
          <div className="mt-5 flex justify-end gap-2">
            <button onClick={() => setForm(null)} className="h-10 rounded-xl border border-line px-4 text-sm">Batal</button>
            <button onClick={create} className="h-10 rounded-xl bg-accent px-4 text-sm font-semibold text-accent-fg">Buat</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
