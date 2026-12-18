"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ExternalLink, FileUp, ImagePlus, KeyRound, Pencil, Plus, Trash2, Users, X } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { useToast } from "@/components/Toast";
import { formatDateId } from "@/lib/kegiatan";
import {
  ALLOWED_MATERIAL_TYPES, CLASS_ADMIN_COLS, MATERIAL_COLS, MATERIAL_KIND, SESSION_ADMIN_COLS, formatSize, safeFileName,
  type KelasClass, type KelasMaterial, type KelasSession,
} from "@/lib/kelas";
import { cn, friendlyError } from "@/lib/utils";
import { Field, Modal, Thumb, area, input, nul, slugify, useUpload } from "./ContentTabs";

/* ------------------------------------------------------------------ */
/* Daftar kelas                                                        */
/* ------------------------------------------------------------------ */

type ClassForm = {
  id?: string; slug: string; title: string; subtitle: string; description: string; organizer: string; location: string;
  start_date: string; end_date: string; cover_url: string | null; enrollment_open: boolean; cert_enabled: boolean;
  cert_signers: string; cert_template_url: string | null; is_published: boolean;
};
const emptyClass: ClassForm = {
  slug: "", title: "", subtitle: "", description: "", organizer: "Komunitas Akselerasi Kuliah", location: "",
  start_date: "", end_date: "", cover_url: null, enrollment_open: true, cert_enabled: true, cert_signers: "",
  cert_template_url: null, is_published: true,
};

export function KelasTab() {
  const { supabase } = useAuth();
  const toast = useToast();
  const [rows, setRows] = useState<KelasClass[] | null>(null);
  const [form, setForm] = useState<ClassForm | null>(null);
  const [manage, setManage] = useState<KelasClass | null>(null);

  const load = useCallback(async () => {
    if (!supabase) return;
    const { data, error } = await supabase.from("classes").select(CLASS_ADMIN_COLS).order("start_date", { ascending: false, nullsFirst: true });
    if (error) return toast(friendlyError(error), "error");
    setRows((data as unknown as KelasClass[]) ?? []);
  }, [supabase, toast]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load(); }, [load]);

  const edit = (c: KelasClass) => setForm({
    id: c.id, slug: c.slug, title: c.title, subtitle: c.subtitle ?? "", description: c.description ?? "",
    organizer: c.organizer ?? "", location: c.location ?? "", start_date: c.start_date ?? "", end_date: c.end_date ?? "",
    cover_url: c.cover_url, enrollment_open: c.enrollment_open, cert_enabled: c.cert_enabled,
    cert_signers: (c.cert_signers ?? []).map((x) => [x.name, x.title].filter(Boolean).join(" | ")).join("\n"),
    cert_template_url: c.cert_template_url ?? null, is_published: c.is_published,
  });

  const remove = async (c: KelasClass) => {
    if (!supabase || !confirm(`Hapus kelas "${c.title}" beserta semua pertemuan, materi, kehadiran, dan ulasannya? Tidak bisa dibatalkan.`)) return;
    const { error } = await supabase.from("classes").delete().eq("id", c.id);
    if (error) return toast(friendlyError(error), "error");
    toast("Kelas dihapus.", "success"); load();
  };

  return (
    <div>
      <div className="flex flex-wrap items-center gap-3">
        <p className="flex-1 text-sm text-muted">Kelas berseri (mis. KKN 12× pertemuan): materi, kehadiran, ulasan, karya, sertifikat, dan laporan.</p>
        <button onClick={() => setForm({ ...emptyClass })} className="inline-flex h-10 items-center gap-2 rounded-xl bg-accent px-4 text-sm font-semibold text-accent-fg"><Plus size={16} /> Kelas baru</button>
      </div>
      {rows === null ? <div className="skeleton mt-4 h-32" /> : rows.length === 0 ? <p className="mt-6 text-muted">Belum ada kelas.</p> : (
        <ul className="mt-4 space-y-3">
          {rows.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-surface p-4">
              <Thumb url={c.cover_url} alt="" />
              <div className="min-w-0 flex-1">
                <p className="font-semibold">{c.title} {!c.is_published && <span className="ml-1 rounded-full bg-surface-2 px-2 text-xs text-muted">draf</span>}</p>
                <p className="text-xs text-muted">{c.location ?? "–"} · {c.start_date ? formatDateId(c.start_date, false) : "tanggal belum diisi"} · pendaftaran {c.enrollment_open ? "dibuka" : "ditutup"}</p>
              </div>
              <div className="flex flex-wrap gap-2 text-sm">
                <Link href={`/kelas/${c.slug}`} className="inline-flex h-9 items-center gap-1 rounded-lg border border-line px-3"><ExternalLink size={14} /> Lihat</Link>
                <button onClick={() => setManage(c)} className="inline-flex h-9 items-center gap-1 rounded-lg bg-accent px-3 font-semibold text-accent-fg"><Users size={14} /> Kelola</button>
                <button onClick={() => edit(c)} className="inline-flex h-9 items-center gap-1 rounded-lg border border-line px-3"><Pencil size={14} /> Ubah</button>
                <button onClick={() => remove(c)} aria-label="Hapus kelas" className="inline-flex h-9 items-center rounded-lg border border-danger/40 px-3 text-danger"><Trash2 size={14} /></button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {form && <ClassFormModal form={form} setForm={setForm} onSaved={() => { setForm(null); load(); }} />}
      {manage && <ClassManager k={manage} onClose={() => setManage(null)} />}
    </div>
  );
}

function ClassFormModal({ form, setForm, onSaved }: { form: ClassForm; setForm: (f: ClassForm | null) => void; onSaved: () => void }) {
  const { supabase } = useAuth();
  const toast = useToast();
  const upload = useUpload();
  const [busy, setBusy] = useState(false);
  const [joinCode, setJoinCode] = useState("");
  const set = <K extends keyof ClassForm>(k: K, v: ClassForm[K]) => setForm({ ...form, [k]: v });

  const onCover = async (f?: File) => {
    if (!f) return;
    setBusy(true);
    try { set("cover_url", await upload(f, "kelas")); } catch (e) { toast(friendlyError(e), "error"); } finally { setBusy(false); }
  };
  const onTemplate = async (f?: File) => {
    if (!f) return;
    setBusy(true);
    try { set("cert_template_url", await upload(f, "sertifikat")); toast("Templat diunggah.", "success"); }
    catch (e) { toast(friendlyError(e), "error"); } finally { setBusy(false); }
  };

  const save = async () => {
    if (!supabase) return;
    const slug = form.slug || slugify(form.title);
    if (form.title.trim().length < 3 || !slug) return toast("Judul kelas wajib diisi.", "error");
    if (joinCode && !/^[A-Za-z0-9]{4,32}$/.test(joinCode)) return toast("Kode kelas 4–32 huruf/angka.", "error");
    setBusy(true);
    const payload = {
      slug, title: form.title.trim(), subtitle: nul(form.subtitle), description: nul(form.description), organizer: nul(form.organizer),
      location: nul(form.location), start_date: form.start_date || null, end_date: form.end_date || null, cover_url: form.cover_url,
      enrollment_open: form.enrollment_open, cert_enabled: form.cert_enabled, cert_template_url: form.cert_template_url,
      cert_signers: form.cert_signers.split("\n").map((l) => l.split("|").map((x) => x.trim())).filter((x) => x[0]).slice(0, 3)
        .map(([name, title]) => ({ name, title: title ?? "" })),
      is_published: form.is_published,
    };
    const res = form.id
      ? await supabase.from("classes").update(payload).eq("id", form.id).select("id").single()
      : await supabase.from("classes").insert(payload).select("id").single();
    if (res.error) { setBusy(false); return toast(friendlyError(res.error), "error"); }
    if (joinCode) {
      const { error } = await supabase.rpc("set_class_join_code", { p_class: (res.data as { id: string }).id, p_code: joinCode });
      if (error) { setBusy(false); return toast(friendlyError(error), "error"); }
    }
    setBusy(false);
    toast(joinCode ? `Kelas disimpan. Kode kelas: ${joinCode.toUpperCase()} (catat, tidak bisa dilihat lagi).` : "Kelas disimpan.", "success");
    onSaved();
  };

  return (
    <Modal title={form.id ? "Ubah kelas" : "Kelas baru"} onClose={() => setForm(null)}>
      <div className="space-y-3">
        <Field label="Judul kelas"><input className={input} value={form.title} onChange={(e) => set("title", e.target.value)} placeholder="Kelas Literasi Digital – KKN SMKN 2 Halmahera Tengah" /></Field>
        <Field label="Alamat (slug)" hint="huruf kecil-strip"><input className={input} value={form.slug} onChange={(e) => set("slug", slugify(e.target.value))} placeholder={slugify(form.title) || "kkn-smkn2-halteng"} /></Field>
        <Field label="Subjudul"><input className={input} value={form.subtitle} onChange={(e) => set("subtitle", e.target.value)} /></Field>
        <Field label="Deskripsi" hint="tampil publik"><textarea rows={4} className={area} value={form.description} onChange={(e) => set("description", e.target.value)} /></Field>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Penyelenggara"><input className={input} value={form.organizer} onChange={(e) => set("organizer", e.target.value)} /></Field>
          <Field label="Lokasi"><input className={input} value={form.location} onChange={(e) => set("location", e.target.value)} placeholder="SMK Negeri 2 Halmahera Tengah" /></Field>
          <Field label="Mulai"><input type="date" className={input} value={form.start_date} onChange={(e) => set("start_date", e.target.value)} /></Field>
          <Field label="Selesai"><input type="date" className={input} value={form.end_date} onChange={(e) => set("end_date", e.target.value)} /></Field>
        </div>
        <div className="flex items-center gap-3">
          <Thumb url={form.cover_url} alt="Sampul" />
          <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-line px-3 text-sm">
            <ImagePlus size={16} /> {form.cover_url ? "Ganti sampul" : "Unggah sampul"}
            <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => onCover(e.target.files?.[0])} />
          </label>
        </div>
        <Field label={form.id ? "Kode kelas baru" : "Kode kelas"} hint={form.id ? "kosongkan bila tidak diganti" : "dibagikan ke peserta untuk bergabung"}>
          <input className={cn(input, "font-mono uppercase tracking-widest")} value={joinCode} onChange={(e) => setJoinCode(e.target.value.replace(/[^A-Za-z0-9]/g, "").slice(0, 32))} placeholder="SMKN2KKN" />
        </Field>
        <div className="flex flex-wrap gap-4 text-sm">
          <label className="inline-flex items-center gap-2"><input type="checkbox" checked={form.is_published} onChange={(e) => set("is_published", e.target.checked)} /> Tampilkan ke publik</label>
          <label className="inline-flex items-center gap-2"><input type="checkbox" checked={form.enrollment_open} onChange={(e) => set("enrollment_open", e.target.checked)} /> Pendaftaran dibuka</label>
          <label className="inline-flex items-center gap-2"><input type="checkbox" checked={form.cert_enabled} onChange={(e) => set("cert_enabled", e.target.checked)} /> Sertifikat (wajib hadir semua pertemuan)</label>
        </div>
        {form.cert_enabled && (
          <div className="space-y-3 rounded-xl border border-line p-3">
            <Field label="Penanda tangan" hint="maks 3, satu per baris: Nama | Jabatan">
              <textarea rows={2} className={area} value={form.cert_signers} onChange={(e) => set("cert_signers", e.target.value)} placeholder={"Ateng Sulaeman | Pengajar KKN Universitas Darunnajah"} />
            </Field>
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-line px-3 text-sm">
                <ImagePlus size={16} /> {form.cert_template_url ? "Ganti templat" : "Unggah templat (opsional)"}
                <input type="file" accept="image/png,image/jpeg" className="sr-only" onChange={(e) => onTemplate(e.target.files?.[0])} />
              </label>
              {form.cert_template_url && <button onClick={() => set("cert_template_url", null)} className="text-xs text-danger">Pakai desain bawaan</button>}
            </div>
          </div>
        )}
      </div>
      <div className="mt-5 flex justify-end gap-2">
        <button onClick={() => setForm(null)} className="h-10 rounded-xl border border-line px-4 text-sm">Batal</button>
        <button onClick={save} disabled={busy} className="h-10 rounded-xl bg-accent px-4 text-sm font-semibold text-accent-fg disabled:opacity-50">Simpan</button>
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Kelola satu kelas                                                   */
/* ------------------------------------------------------------------ */

type Sub = "pertemuan" | "materi" | "peserta" | "sertifikat";

function ClassManager({ k, onClose }: { k: KelasClass; onClose: () => void }) {
  const [sub, setSub] = useState<Sub>("pertemuan");
  return (
    <div role="dialog" aria-modal="true" aria-label={`Kelola ${k.title}`} className="fixed inset-0 z-50 overflow-y-auto bg-bg">
      <div className="mx-auto max-w-5xl px-4 py-5">
        <div className="flex items-center gap-3">
          <h2 className="flex-1 text-lg font-bold">Kelola · {k.title}</h2>
          <button onClick={onClose} aria-label="Tutup" className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-line"><X size={18} /></button>
        </div>
        <div role="tablist" className="mt-4 flex gap-1 overflow-x-auto border-b border-line">
          {(["pertemuan", "materi", "peserta", "sertifikat"] as const).map((s) => (
            <button key={s} role="tab" aria-selected={sub === s} onClick={() => setSub(s)}
              className={cn("shrink-0 border-b-2 px-4 py-2 text-sm font-medium capitalize", sub === s ? "border-accent" : "border-transparent text-muted")}>
              {s === "peserta" ? "Peserta & kehadiran" : s}
            </button>
          ))}
        </div>
        <div className="mt-5">
          {sub === "pertemuan" && <SessionsPane k={k} />}
          {sub === "materi" && <MaterialsPane k={k} />}
          {sub === "peserta" && <AttendancePane k={k} />}
          {sub === "sertifikat" && <CertsPane k={k} />}
        </div>
      </div>
    </div>
  );
}

function useSessions(classId: string) {
  const { supabase } = useAuth();
  const [rows, setRows] = useState<KelasSession[] | null>(null);
  const load = useCallback(async () => {
    if (!supabase) return;
    const { data } = await supabase.from("class_sessions").select(SESSION_ADMIN_COLS).eq("class_id", classId).order("number");
    setRows((data as unknown as KelasSession[]) ?? []);
  }, [supabase, classId]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load(); }, [load]);
  return { rows, load };
}

/* ---------- Pertemuan ---------- */
type SessForm = { id?: string; number: string; title: string; session_date: string; time_label: string; summary: string; report: string; photos: string[]; is_published: boolean };

function SessionsPane({ k }: { k: KelasClass }) {
  const { supabase } = useAuth();
  const toast = useToast();
  const upload = useUpload();
  const { rows, load } = useSessions(k.id);
  const [form, setForm] = useState<SessForm | null>(null);
  const [blurOk, setBlurOk] = useState(false);
  const [codeFor, setCodeFor] = useState<KelasSession | null>(null);
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof SessForm>(key: K, v: SessForm[K]) => form && setForm({ ...form, [key]: v });

  const add = () => setForm({ number: String((rows?.at(-1)?.number ?? 0) + 1), title: "", session_date: "", time_label: "", summary: "", report: "", photos: [], is_published: true });
  const edit = (s: KelasSession) => setForm({ id: s.id, number: String(s.number), title: s.title, session_date: s.session_date ?? "", time_label: s.time_label ?? "", summary: s.summary ?? "", report: s.report ?? "", photos: s.photos ?? [], is_published: s.is_published });

  const onPhotos = async (files: FileList | null) => {
    if (!files?.length || !form) return;
    if (!blurOk) return toast("Centang dulu konfirmasi wajah anak/siswa sudah disamarkan.", "error");
    setBusy(true);
    try {
      const urls: string[] = [];
      for (const f of Array.from(files).slice(0, 10)) urls.push(await upload(f, "kelas"));
      setForm({ ...form, photos: [...form.photos, ...urls].slice(0, 20) });
    } catch (e) { toast(friendlyError(e), "error"); } finally { setBusy(false); }
  };

  const save = async () => {
    if (!supabase || !form) return;
    const number = Number(form.number);
    if (!Number.isInteger(number) || number < 1 || number > 100) return toast("Nomor pertemuan 1–100.", "error");
    if (form.title.trim().length < 3) return toast("Judul pertemuan minimal 3 huruf.", "error");
    setBusy(true);
    const payload = { class_id: k.id, number, title: form.title.trim(), session_date: form.session_date || null, time_label: nul(form.time_label), summary: nul(form.summary), report: nul(form.report), photos: form.photos, is_published: form.is_published };
    const { error } = form.id ? await supabase.from("class_sessions").update(payload).eq("id", form.id) : await supabase.from("class_sessions").insert(payload);
    setBusy(false);
    if (error) return toast(friendlyError(error), "error");
    toast("Pertemuan disimpan.", "success"); setForm(null); load();
  };

  const remove = async (s: KelasSession) => {
    if (!supabase || !confirm(`Hapus pertemuan ${s.number}? Kehadiran & ulasannya ikut terhapus.`)) return;
    const { error } = await supabase.from("class_sessions").delete().eq("id", s.id);
    if (error) return toast(friendlyError(error), "error");
    load();
  };

  return (
    <div>
      <div className="flex justify-end"><button onClick={add} className="inline-flex h-10 items-center gap-2 rounded-xl bg-accent px-4 text-sm font-semibold text-accent-fg"><Plus size={16} /> Pertemuan</button></div>
      {rows === null ? <div className="skeleton mt-3 h-24" /> : rows.length === 0 ? <p className="mt-4 text-muted">Belum ada pertemuan.</p> : (
        <ul className="mt-3 space-y-2">
          {rows.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-surface p-3 text-sm">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-accent-soft font-bold text-accent">{s.number}</span>
              <div className="min-w-0 flex-1">
                <p className="font-medium">{s.title} {!s.is_published && <span className="text-xs text-muted">(draf)</span>}</p>
                <p className="text-xs text-muted">{s.session_date ? formatDateId(s.session_date, false) : "tanggal –"} · {s.photos?.length ?? 0} foto · laporan {s.report ? "✓" : "belum"}</p>
              </div>
              <button onClick={() => setCodeFor(s)} className="inline-flex h-9 items-center gap-1 rounded-lg border border-line px-3"><KeyRound size={14} /> Kode hadir</button>
              <Link href={`/kelas/${k.slug}/${s.number}/laporan`} className="inline-flex h-9 items-center rounded-lg border border-line px-3">Laporan</Link>
              <button onClick={() => edit(s)} className="inline-flex h-9 items-center gap-1 rounded-lg border border-line px-3"><Pencil size={14} /> Ubah</button>
              <button onClick={() => remove(s)} aria-label="Hapus" className="inline-flex h-9 items-center rounded-lg border border-danger/40 px-3 text-danger"><Trash2 size={14} /></button>
            </li>
          ))}
        </ul>
      )}
      {rows && rows.length > 0 && <p className="mt-3 text-sm"><Link href={`/kelas/${k.slug}/laporan`} className="text-accent underline">Laporan keseluruhan kelas</Link></p>}

      {form && (
        <Modal title={form.id ? `Ubah pertemuan ${form.number}` : "Pertemuan baru"} onClose={() => setForm(null)}>
          <div className="space-y-3">
            <div className="grid gap-3 sm:grid-cols-[6rem_1fr]">
              <Field label="No."><input className={input} inputMode="numeric" value={form.number} onChange={(e) => set("number", e.target.value.replace(/\D/g, "").slice(0, 3))} /></Field>
              <Field label="Judul"><input className={input} value={form.title} onChange={(e) => set("title", e.target.value)} placeholder="Mengenal Microsoft Word" /></Field>
              <Field label="Tanggal"><input type="date" className={input} value={form.session_date} onChange={(e) => set("session_date", e.target.value)} /></Field>
              <Field label="Waktu"><input className={input} value={form.time_label} onChange={(e) => set("time_label", e.target.value)} placeholder="08.00–10.00 WIT" /></Field>
            </div>
            <Field label="Ringkasan publik" hint="tampil untuk semua orang"><textarea rows={3} className={area} value={form.summary} onChange={(e) => set("summary", e.target.value)} /></Field>
            <Field label="Laporan lengkap" hint="hanya peserta & pengurus, masuk ke PDF laporan"><textarea rows={6} className={area} value={form.report} onChange={(e) => set("report", e.target.value)} placeholder="Tujuan, kegiatan, hasil, kendala, tindak lanjut…" /></Field>
            <div>
              <p className="text-sm font-medium">Dokumentasi ({form.photos.length}/20)</p>
              <label className="mt-2 flex items-start gap-2 rounded-lg bg-surface-2 p-2 text-xs">
                <input type="checkbox" checked={blurOk} onChange={(e) => setBlurOk(e.target.checked)} className="mt-0.5" />
                Wajah siswa/anak sudah disamarkan (blur) atau sudah ada izin sekolah & orang tua. Foto tampil untuk publik.
              </label>
              <div className="mt-2 flex flex-wrap gap-2">
                {form.photos.map((p) => (
                  <div key={p} className="relative">
                    <Thumb url={p} alt="" />
                    <button onClick={() => set("photos", form.photos.filter((x) => x !== p))} aria-label="Hapus foto" className="absolute -right-1 -top-1 rounded-full bg-danger p-0.5 text-white"><X size={12} /></button>
                  </div>
                ))}
                <label className={cn("inline-flex h-20 w-16 cursor-pointer items-center justify-center rounded-lg border border-dashed border-line", !blurOk && "opacity-40")}>
                  <ImagePlus size={18} />
                  <input type="file" multiple accept="image/png,image/jpeg,image/webp" className="sr-only" disabled={!blurOk} onChange={(e) => onPhotos(e.target.files)} />
                </label>
              </div>
            </div>
            <label className="inline-flex items-center gap-2 text-sm"><input type="checkbox" checked={form.is_published} onChange={(e) => set("is_published", e.target.checked)} /> Tampilkan (dihitung untuk syarat sertifikat)</label>
          </div>
          <div className="mt-5 flex justify-end gap-2">
            <button onClick={() => setForm(null)} className="h-10 rounded-xl border border-line px-4 text-sm">Batal</button>
            <button onClick={save} disabled={busy} className="h-10 rounded-xl bg-accent px-4 text-sm font-semibold text-accent-fg disabled:opacity-50">Simpan</button>
          </div>
        </Modal>
      )}
      {codeFor && <SessionCodeModal s={codeFor} onClose={() => setCodeFor(null)} />}
    </div>
  );
}

function SessionCodeModal({ s, onClose }: { s: KelasSession; onClose: () => void }) {
  const { supabase } = useAuth();
  const toast = useToast();
  const [until, setUntil] = useState<string | null | undefined>(undefined);
  const [code, setCode] = useState("");
  const [hours, setHours] = useState(3);
  const load = useCallback(async () => {
    if (!supabase) return;
    const { data } = await supabase.from("class_session_codes").select("valid_until").eq("session_id", s.id).maybeSingle();
    setUntil((data as { valid_until: string } | null)?.valid_until ?? null);
  }, [supabase, s.id]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load(); }, [load]);
  const save = async () => {
    if (!supabase) return;
    const { error } = await supabase.rpc("set_session_code", { p_session: s.id, p_code: code, p_hours: hours });
    if (error) return toast(friendlyError(error), "error");
    toast(`Kode ${code.toUpperCase()} aktif ${hours} jam. Tulis di papan tulis.`, "success");
    setCode(""); load();
  };
  const active = until && new Date(until) > new Date();
  return (
    <Modal title={`Kode hadir · Pertemuan ${s.number}`} onClose={onClose}>
      <p className="text-sm">Status: {until === undefined ? "…" : active
        ? <strong className="text-success">aktif sampai {new Date(until!).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" })}</strong>
        : <strong className="text-muted">tidak aktif</strong>}</p>
      <p className="mt-1 text-xs text-muted">Kode disimpan acak (hash). Catat sendiri sebelum menyimpan. Siswa yang terlambat/tidak bisa hadir ditandai “susulan” di tab Peserta.</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_8rem]">
        <Field label="Kode baru"><input className={cn(input, "font-mono uppercase tracking-widest")} value={code} onChange={(e) => setCode(e.target.value.replace(/[^A-Za-z0-9]/g, "").slice(0, 32))} placeholder="WORD01" /></Field>
        <Field label="Berlaku (jam)"><input className={input} inputMode="numeric" value={hours} onChange={(e) => setHours(Math.min(72, Math.max(1, Number(e.target.value.replace(/\D/g, "") || 1))))} /></Field>
      </div>
      <div className="mt-4 flex justify-end"><button onClick={save} disabled={code.length < 4} className="h-10 rounded-xl bg-accent px-4 text-sm font-semibold text-accent-fg disabled:opacity-50">Aktifkan kode</button></div>
    </Modal>
  );
}

/* ---------- Materi ---------- */
function MaterialsPane({ k }: { k: KelasClass }) {
  const { supabase } = useAuth();
  const toast = useToast();
  const { rows: sessions } = useSessions(k.id);
  const [rows, setRows] = useState<KelasMaterial[] | null>(null);
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<KelasMaterial["kind"]>("materi");
  const [sessionId, setSessionId] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!supabase) return;
    const { data } = await supabase.from("class_materials").select(MATERIAL_COLS).eq("class_id", k.id).order("created_at");
    setRows((data as KelasMaterial[]) ?? []);
  }, [supabase, k.id]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load(); }, [load]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !file) return toast("Pilih berkas dulu.", "error");
    if (file.size > 10 * 1024 * 1024) return toast("Berkas maks 10 MB.", "error");
    if (file.type && !ALLOWED_MATERIAL_TYPES.includes(file.type)) return toast("Jenis berkas tidak didukung (PDF, Word, PowerPoint, Excel, gambar, ZIP, TXT).", "error");
    const t = title.trim() || file.name.replace(/\.[^.]+$/, "");
    setBusy(true);
    try {
      const path = `${k.id}/${Date.now()}-${safeFileName(file.name)}`;
      const up = await supabase.storage.from("kelas-materi").upload(path, file, { contentType: file.type || "application/octet-stream", upsert: false });
      if (up.error) throw up.error;
      const { error } = await supabase.from("class_materials").insert({ class_id: k.id, session_id: sessionId || null, title: t.slice(0, 160), kind, file_path: path, file_name: file.name.slice(0, 200), file_size: file.size });
      if (error) { await supabase.storage.from("kelas-materi").remove([path]); throw error; }
      toast("Materi diunggah.", "success");
      setTitle(""); setFile(null); load();
    } catch (err) { toast(friendlyError(err), "error"); } finally { setBusy(false); }
  };

  const remove = async (m: KelasMaterial) => {
    if (!supabase || !confirm(`Hapus "${m.title}"?`)) return;
    const { data } = await supabase.from("class_materials").select("file_path").eq("id", m.id).single();
    const { error } = await supabase.from("class_materials").delete().eq("id", m.id);
    if (error) return toast(friendlyError(error), "error");
    if (data) await supabase.storage.from("kelas-materi").remove([(data as { file_path: string }).file_path]);
    load();
  };

  const sessName = (id: string | null) => (id ? `Pertemuan ${sessions?.find((s) => s.id === id)?.number ?? "?"}` : "Seluruh kelas");
  return (
    <div>
      <form onSubmit={submit} className="space-y-3 rounded-2xl border border-line bg-surface p-4">
        <p className="text-sm text-muted">Berkas hanya bisa diunduh peserta terdaftar (tautan sementara 2 menit). Maks 10 MB per berkas. Jangan unggah data pribadi siswa.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Judul"><input className={input} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Modul 1 – Pengenalan Word" /></Field>
          <Field label="Jenis">
            <select className={input} value={kind} onChange={(e) => setKind(e.target.value as KelasMaterial["kind"])}>
              {Object.entries(MATERIAL_KIND).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          </Field>
          <Field label="Untuk">
            <select className={input} value={sessionId} onChange={(e) => setSessionId(e.target.value)}>
              <option value="">Seluruh kelas</option>
              {(sessions ?? []).map((s) => <option key={s.id} value={s.id}>Pertemuan {s.number}: {s.title}</option>)}
            </select>
          </Field>
          <Field label="Berkas">
            <label className="flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-line px-3 text-sm">
              <FileUp size={16} /> <span className="truncate">{file ? `${file.name} (${formatSize(file.size)})` : "Pilih berkas"}</span>
              <input type="file" className="sr-only" accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.png,.jpg,.jpeg,.zip,.txt" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
            </label>
          </Field>
        </div>
        <div className="flex justify-end"><button disabled={busy || !file} className="h-10 rounded-xl bg-accent px-4 text-sm font-semibold text-accent-fg disabled:opacity-50">{busy ? "Mengunggah…" : "Unggah"}</button></div>
      </form>
      {rows === null ? <div className="skeleton mt-4 h-24" /> : rows.length === 0 ? <p className="mt-4 text-muted">Belum ada materi.</p> : (
        <ul className="mt-4 space-y-2">
          {rows.map((m) => (
            <li key={m.id} className="flex items-center gap-3 rounded-xl border border-line bg-surface p-3 text-sm">
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{m.title}</p>
                <p className="text-xs text-muted">{MATERIAL_KIND[m.kind]} · {sessName(m.session_id)} · {m.file_name} · {formatSize(m.file_size)}</p>
              </div>
              <button onClick={() => remove(m)} aria-label="Hapus" className="inline-flex h-9 items-center rounded-lg border border-danger/40 px-3 text-danger"><Trash2 size={14} /></button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ---------- Peserta & kehadiran ---------- */
type Att = { session_id: string; user_id: string; kind: "hadir" | "susulan" };

function AttendancePane({ k }: { k: KelasClass }) {
  const { supabase } = useAuth();
  const toast = useToast();
  const { rows: sessions } = useSessions(k.id);
  const [members, setMembers] = useState<Array<{ user_id: string; name: string }> | null>(null);
  const [att, setAtt] = useState<Att[]>([]);

  const load = useCallback(async () => {
    if (!supabase) return;
    const { data: en } = await supabase.from("class_enrollments").select("user_id").eq("class_id", k.id);
    const ids = ((en as { user_id: string }[]) ?? []).map((x) => x.user_id);
    let names: Record<string, string> = {};
    if (ids.length) {
      const { data: p } = await supabase.from("profile_public").select("id, display_name").in("id", ids);
      names = Object.fromEntries(((p as { id: string; display_name: string }[]) ?? []).map((x) => [x.id, x.display_name]));
    }
    setMembers(ids.map((id) => ({ user_id: id, name: names[id] ?? "(tanpa nama)" })).sort((a, b) => a.name.localeCompare(b.name, "id")));
    const { data: s } = await supabase.from("class_sessions").select("id").eq("class_id", k.id);
    const sids = ((s as { id: string }[]) ?? []).map((x) => x.id);
    if (sids.length) {
      const { data: a } = await supabase.from("class_attendance").select("session_id, user_id, kind").in("session_id", sids);
      setAtt((a as Att[]) ?? []);
    } else setAtt([]);
  }, [supabase, k.id]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load(); }, [load]);

  const toggle = async (sid: string, uid: string, present: boolean) => {
    if (!supabase) return;
    if (!present && !confirm("Hapus kehadiran peserta ini di pertemuan ini?")) return;
    const { error } = await supabase.rpc("set_attendance", { p_session: sid, p_user: uid, p_present: present });
    if (error) return toast(friendlyError(error), "error");
    load();
  };
  const kick = async (uid: string, name: string) => {
    if (!supabase || !confirm(`Keluarkan ${name} dari kelas? Kehadirannya ikut terhapus.`)) return;
    const { error } = await supabase.rpc("remove_class_member", { p_class: k.id, p_user: uid });
    if (error) return toast(friendlyError(error), "error");
    load();
  };

  const pub = (sessions ?? []).filter((s) => s.is_published);
  if (members === null || sessions === null) return <div className="skeleton h-32" />;
  if (members.length === 0) return <p className="text-muted">Belum ada peserta. Bagikan alamat kelas dan kode kelas ke siswa.</p>;
  return (
    <div>
      <p className="text-sm text-muted">{members.length} peserta. Klik kotak kosong untuk menandai <strong>hadir susulan</strong>; ✓ = hadir dengan kode, S = susulan.</p>
      <div className="mt-3 overflow-x-auto rounded-xl border border-line">
        <table className="w-full text-sm">
          <thead className="bg-surface-2">
            <tr>
              <th className="sticky left-0 bg-surface-2 px-3 py-2 text-left">Nama</th>
              {pub.map((s) => <th key={s.id} className="px-2 py-2 text-center" title={s.title}>{s.number}</th>)}
              <th className="px-2 py-2">Total</th><th className="px-2 py-2" />
            </tr>
          </thead>
          <tbody>
            {members.map((m) => {
              const mine = att.filter((a) => a.user_id === m.user_id);
              const count = pub.filter((s) => mine.some((a) => a.session_id === s.id)).length;
              return (
                <tr key={m.user_id} className="border-t border-line">
                  <td className="sticky left-0 bg-bg px-3 py-1.5 font-medium">{m.name}</td>
                  {pub.map((s) => {
                    const a = mine.find((x) => x.session_id === s.id);
                    return (
                      <td key={s.id} className="px-1 py-1 text-center">
                        <button onClick={() => toggle(s.id, m.user_id, !a)} aria-label={`Pertemuan ${s.number}: ${a ? a.kind : "belum hadir"}`}
                          className={cn("h-8 w-8 rounded-md border text-xs font-bold", a?.kind === "hadir" ? "border-success/40 bg-success/15 text-success" : a ? "border-accent/40 bg-accent-soft text-accent" : "border-line text-muted")}>
                          {a?.kind === "hadir" ? "✓" : a ? "S" : ""}
                        </button>
                      </td>
                    );
                  })}
                  <td className={cn("px-2 text-center font-semibold", count === pub.length && pub.length > 0 && "text-success")}>{count}/{pub.length}</td>
                  <td className="px-2"><button onClick={() => kick(m.user_id, m.name)} className="text-xs text-danger">Keluarkan</button></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ---------- Sertifikat ---------- */
type CertRow = { id: string; serial: string; name_on_cert: string; issued_at: string };

function CertsPane({ k }: { k: KelasClass }) {
  const { supabase } = useAuth();
  const toast = useToast();
  const [rows, setRows] = useState<CertRow[] | null>(null);
  const load = useCallback(async () => {
    if (!supabase) return;
    const { data } = await supabase.from("certificates").select("id, serial, name_on_cert, issued_at").eq("class_id", k.id).order("issued_at");
    setRows((data as CertRow[]) ?? []);
  }, [supabase, k.id]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load(); }, [load]);

  const rename = async (c: CertRow) => {
    const name = prompt("Perbaiki nama di sertifikat:", c.name_on_cert);
    if (name === null || !supabase) return;
    if (name.trim().length < 3) return toast("Nama minimal 3 huruf.", "error");
    const { error } = await supabase.from("certificates").update({ name_on_cert: name.trim().slice(0, 100) }).eq("id", c.id);
    if (error) return toast(friendlyError(error), "error");
    toast("Nama diperbaiki.", "success"); load();
  };

  return (
    <div>
      {!k.cert_enabled && <p className="mb-3 rounded-lg bg-danger/10 p-2 text-sm text-danger">Sertifikat kelas ini dimatikan (Ubah kelas → centang Sertifikat).</p>}
      <p className="text-sm text-muted">Peserta mengambil sendiri sertifikatnya setelah hadir di semua pertemuan (termasuk susulan). Nama memakai nama akun; pengurus bisa memperbaikinya di sini.</p>
      {rows === null ? <div className="skeleton mt-3 h-24" /> : rows.length === 0 ? <p className="mt-4 text-muted">Belum ada sertifikat terbit.</p> : (
        <ul className="mt-3 space-y-2">
          {rows.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-line bg-surface p-3 text-sm">
              <div className="min-w-0 flex-1"><p className="font-medium">{c.name_on_cert}</p><p className="font-mono text-xs text-muted">{c.serial}</p></div>
              <Link href={`/sertifikat/${c.serial}`} className="inline-flex h-9 items-center rounded-lg border border-line px-3">Verifikasi</Link>
              <button onClick={() => rename(c)} className="inline-flex h-9 items-center gap-1 rounded-lg border border-line px-3"><Pencil size={14} /> Nama</button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
