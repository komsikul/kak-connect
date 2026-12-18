"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Award, ImagePlus, Pencil, Plus, Trash2, X } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { useToast } from "@/components/Toast";
import { EvidenceBadge } from "@/components/EvidenceBadge";
import { SUPABASE_URL } from "@/lib/config";
import { EVIDENCE, eventTitle, formatDateId, safeImageUrl } from "@/lib/kegiatan";
import type { KakEvent, Program, Scholarship, Speaker } from "@/lib/types";
import { cn, friendlyError } from "@/lib/utils";

/* ------------------------------------------------------------------ */
/* Utilitas                                                            */
/* ------------------------------------------------------------------ */

export const input = "h-10 w-full rounded-lg border border-line bg-bg px-3 text-sm outline-none focus:border-accent";
export const area = "w-full rounded-lg border border-line bg-bg px-3 py-2 text-sm outline-none focus:border-accent";

/** Perkecil gambar ke maks 1600 px dan ubah ke WebP agar hemat kuota Storage. */
async function toWebp(file: File, max = 1600): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const w = Math.round(bmp.width * scale), h = Math.round(bmp.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, w, h);
  return await new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("Gagal memproses gambar"))), "image/webp", 0.85));
}

export function useUpload() {
  const { supabase } = useAuth();
  return useCallback(async (file: File, folder: string): Promise<string> => {
    if (!supabase) throw new Error("Belum terhubung");
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) throw new Error("Hanya gambar PNG, JPG, atau WebP.");
    const blob = await toWebp(file);
    if (blob.size > 2 * 1024 * 1024) throw new Error("Gambar terlalu besar setelah diperkecil (maks 2 MB).");
    const path = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.webp`;
    const { error } = await supabase.storage.from("media").upload(path, blob, { contentType: "image/webp", upsert: false });
    if (error) throw error;
    return supabase.storage.from("media").getPublicUrl(path).data.publicUrl;
  }, [supabase]);
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="font-medium">{label}</span>
      {hint && <span className="ml-1 text-xs text-muted">{hint}</span>}
      <div className="mt-1">{children}</div>
    </label>
  );
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div role="dialog" aria-modal="true" aria-label={title} className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4">
      <div className="max-h-[92dvh] w-full max-w-2xl overflow-y-auto rounded-t-2xl border border-line bg-surface p-5 sm:rounded-2xl">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-bold">{title}</h2>
          <button onClick={onClose} aria-label="Tutup" className="inline-flex h-9 w-9 items-center justify-center rounded-lg hover:bg-surface-2"><X size={18} /></button>
        </div>
        <div className="mt-4">{children}</div>
      </div>
    </div>
  );
}

export function Thumb({ url, alt }: { url: string | null; alt: string }) {
  const safe = safeImageUrl(url, SUPABASE_URL);
  // eslint-disable-next-line @next/next/no-img-element
  return safe ? <img src={safe} alt={alt} className="h-20 w-16 shrink-0 rounded-lg border border-line object-cover" /> : <div className="h-20 w-16 shrink-0 rounded-lg border border-dashed border-line" />;
}

export const nul = (v: string) => (v.trim() === "" ? null : v.trim());

/* ------------------------------------------------------------------ */
/* Kegiatan                                                            */
/* ------------------------------------------------------------------ */

type EventForm = {
  id?: string; slug: string; kind: KakEvent["kind"]; number: string; title: string; subtitle: string;
  event_date: string; time_label: string; mode: KakEvent["mode"]; description: string; speakers: string;
  evidence: KakEvent["evidence"]; evidence_note: string; flyer_url: string | null; gallery: string[]; is_published: boolean;
  registration_url: string; cert_enabled: boolean; cert_template_url: string | null; cert_signers: string;
};

const emptyEvent: EventForm = {
  slug: "", kind: "webinar", number: "", title: "", subtitle: "", event_date: "", time_label: "19.40–22.00", mode: "online",
  description: "", speakers: "", evidence: "belum_terdokumentasi", evidence_note: "", flyer_url: null, gallery: [], is_published: true,
  registration_url: "", cert_enabled: false, cert_template_url: null, cert_signers: "",
};

const speakersToText = (s: Speaker[]) => s.map((x) => [x.name, x.role ?? "", x.affiliation ?? ""].join(" | ").replace(/( \| )+$/, "")).join("\n");
function textToSpeakers(t: string): Speaker[] {
  return t.split("\n").map((l) => l.split("|").map((p) => p.trim())).filter((p) => p[0])
    .map(([name, role, affiliation]) => ({ name, ...(role ? { role } : {}), ...(affiliation ? { affiliation } : {}) }));
}
export const slugify = (s: string) => s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80);

export function EventsTab() {
  const { supabase } = useAuth();
  const toast = useToast();
  const upload = useUpload();
  const [rows, setRows] = useState<KakEvent[] | null>(null);
  const [form, setForm] = useState<EventForm | null>(null);
  const [busy, setBusy] = useState(false);
  const [privacyOk, setPrivacyOk] = useState(false);
  const [certFor, setCertFor] = useState<KakEvent | null>(null);

  const load = useCallback(async () => {
    if (!supabase) return;
    const { data, error } = await supabase.from("events").select("*").order("event_date", { ascending: false });
    if (error) return toast(friendlyError(error), "error");
    setRows((data as KakEvent[]) ?? []);
  }, [supabase, toast]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load(); }, [load]);

  const edit = (e?: KakEvent) => {
    setPrivacyOk(false);
    setForm(e ? {
      id: e.id, slug: e.slug, kind: e.kind, number: e.number?.toString() ?? "", title: e.title, subtitle: e.subtitle ?? "",
      event_date: e.event_date, time_label: e.time_label ?? "", mode: e.mode, description: e.description ?? "",
      speakers: speakersToText(e.speakers), evidence: e.evidence, evidence_note: e.evidence_note ?? "",
      flyer_url: e.flyer_url, gallery: e.gallery, is_published: e.is_published,
      registration_url: e.registration_url ?? "", cert_enabled: Boolean(e.cert_enabled), cert_template_url: e.cert_template_url ?? null,
      cert_signers: (e.cert_signers ?? []).map((x) => [x.name, x.title].filter(Boolean).join(" | ")).join("\n"),
    } : { ...emptyEvent });
  };

  const set = <K extends keyof EventForm>(k: K, v: EventForm[K]) => setForm((f) => (f ? { ...f, [k]: v } : f));

  const onFlyer = async (file?: File) => {
    if (!file) return;
    setBusy(true);
    try { set("flyer_url", await upload(file, "kegiatan")); toast("Flyer diunggah.", "success"); }
    catch (e) { toast(friendlyError(e), "error"); } finally { setBusy(false); }
  };
  const onTemplate = async (file?: File) => {
    if (!file || !supabase) return;
    setBusy(true);
    try {
      const bmp = await createImageBitmap(file);
      const scale = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(bmp.width * scale); canvas.height = Math.round(bmp.height * scale);
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(bmp, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("Gagal memproses gambar"))), "image/jpeg", 0.9));
      if (blob.size > 2 * 1024 * 1024) throw new Error("Templat terlalu besar (maks 2 MB).");
      const path = `sertifikat/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.jpg`;
      const { error } = await supabase.storage.from("media").upload(path, blob, { contentType: "image/jpeg", upsert: false });
      if (error) throw error;
      set("cert_template_url", supabase.storage.from("media").getPublicUrl(path).data.publicUrl);
      toast("Templat sertifikat diunggah.", "success");
    } catch (e) { toast(friendlyError(e), "error"); } finally { setBusy(false); }
  };

  const onGallery = async (files: FileList | null) => {
    if (!files?.length || !form) return;
    setBusy(true);
    try {
      const urls: string[] = [];
      for (const f of Array.from(files).slice(0, 8)) urls.push(await upload(f, "kegiatan"));
      set("gallery", [...form.gallery, ...urls].slice(0, 12));
      toast("Dokumentasi diunggah.", "success");
    } catch (e) { toast(friendlyError(e), "error"); } finally { setBusy(false); }
  };

  const save = async () => {
    if (!supabase || !form) return;
    const payload = {
      slug: form.slug || slugify(`${form.kind}-${form.number}-${form.title}`),
      kind: form.kind, number: form.number ? Number(form.number) : null, title: form.title.trim(), subtitle: nul(form.subtitle),
      event_date: form.event_date, time_label: nul(form.time_label), mode: form.mode, description: nul(form.description),
      speakers: textToSpeakers(form.speakers), evidence: form.evidence, evidence_note: nul(form.evidence_note),
      flyer_url: form.flyer_url, gallery: form.gallery, is_published: form.is_published,
      registration_url: nul(form.registration_url), cert_enabled: form.cert_enabled, cert_template_url: form.cert_template_url,
      cert_signers: form.cert_signers.split("\n").map((l) => l.split("|").map((x) => x.trim())).filter((x) => x[0])
        .slice(0, 3).map(([name, title]) => ({ name: name.slice(0, 80), title: (title ?? "").slice(0, 80) })),
    };
    if (payload.registration_url && !/^https?:\/\//.test(payload.registration_url)) return toast("Tautan pendaftaran harus diawali https://", "error");
    if (!payload.title || !payload.event_date) return toast("Judul dan tanggal wajib diisi.", "error");
    setBusy(true);
    const { error } = form.id ? await supabase.from("events").update(payload).eq("id", form.id) : await supabase.from("events").insert(payload);
    setBusy(false);
    if (error) return toast(friendlyError(error), "error");
    toast("Kegiatan disimpan.", "success");
    setForm(null); load();
  };

  const remove = async (e: KakEvent) => {
    if (!supabase || !confirm(`Hapus "${eventTitle(e)}" dari arsip? Tindakan ini tercatat di log audit.`)) return;
    const { error } = await supabase.from("events").delete().eq("id", e.id);
    if (error) return toast(friendlyError(error), "error");
    toast("Kegiatan dihapus.", "success"); load();
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">Arsip tampil di halaman <Link href="/kegiatan" className="text-accent">/kegiatan</Link>, dikelompokkan per tahun.</p>
        <button onClick={() => edit()} className="inline-flex h-10 items-center gap-2 rounded-xl bg-accent px-4 text-sm font-semibold text-accent-fg"><Plus size={16} /> Tambah kegiatan</button>
      </div>
      {rows === null ? <div className="skeleton mt-4 h-40" /> : (
        <ul className="mt-4 space-y-2">
          {rows.map((e) => (
            <li key={e.id} className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-3">
              <Thumb url={e.flyer_url} alt="" />
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{eventTitle(e)}</p>
                <p className="text-xs text-muted">{formatDateId(e.event_date)} · {e.gallery.length} dokumentasi {e.is_published ? "" : "· disembunyikan"}</p>
                <EvidenceBadge level={e.evidence} className="mt-1" />
              </div>
              <button onClick={() => setCertFor(e)} aria-label="Sertifikat & kode hadir" title="Sertifikat & kode hadir" className={cn("inline-flex h-9 w-9 items-center justify-center rounded-lg border", e.cert_enabled ? "border-accent text-accent" : "border-line")}><Award size={15} /></button>
              <button onClick={() => edit(e)} aria-label="Ubah" className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-line"><Pencil size={15} /></button>
              <button onClick={() => remove(e)} aria-label="Hapus" className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-danger/40 text-danger"><Trash2 size={15} /></button>
            </li>
          ))}
        </ul>
      )}

      {form && (
        <Modal title={form.id ? "Ubah kegiatan" : "Tambah kegiatan"} onClose={() => setForm(null)}>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Jenis"><select className={input} value={form.kind} onChange={(e) => set("kind", e.target.value as EventForm["kind"])}>
              <option value="webinar">Webinar</option><option value="meeting">Pertemuan</option><option value="bootcamp">Bootcamp</option><option value="kelas">Kelas</option><option value="lainnya">Lainnya</option>
            </select></Field>
            <Field label="Nomor" hint="(opsional, mis. 6)"><input className={input} inputMode="numeric" value={form.number} onChange={(e) => set("number", e.target.value.replace(/\D/g, "").slice(0, 3))} /></Field>
            <div className="sm:col-span-2"><Field label="Judul"><input className={input} maxLength={160} value={form.title} onChange={(e) => set("title", e.target.value)} /></Field></div>
            <div className="sm:col-span-2"><Field label="Subjudul"><input className={input} maxLength={200} value={form.subtitle} onChange={(e) => set("subtitle", e.target.value)} /></Field></div>
            <Field label="Tanggal"><input type="date" className={input} value={form.event_date} onChange={(e) => set("event_date", e.target.value)} /></Field>
            <Field label="Waktu" hint="(WIB)"><input className={input} maxLength={40} value={form.time_label} onChange={(e) => set("time_label", e.target.value)} /></Field>
            <Field label="Bentuk"><select className={input} value={form.mode} onChange={(e) => set("mode", e.target.value as EventForm["mode"])}>
              <option value="online">Daring</option><option value="offline">Luring</option><option value="hybrid">Hybrid</option>
            </select></Field>
            <Field label="Tingkat bukti"><select className={input} value={form.evidence} onChange={(e) => set("evidence", e.target.value as EventForm["evidence"])}>
              {(Object.keys(EVIDENCE) as Array<keyof typeof EVIDENCE>).map((k) => <option key={k} value={k}>{EVIDENCE[k].label}</option>)}
            </select></Field>
            <div className="sm:col-span-2"><Field label="Pengisi acara" hint="satu orang per baris: Nama | Peran | Afiliasi">
              <textarea rows={3} className={area} value={form.speakers} onChange={(e) => set("speakers", e.target.value)} placeholder={"Dr. Contoh, M.Si. | Narasumber | Dosen Universitas X\nNama Moderator | Moderator"} />
            </Field></div>
            <div className="sm:col-span-2"><Field label="Deskripsi" hint="(opsional)"><textarea rows={3} maxLength={4000} className={area} value={form.description} onChange={(e) => set("description", e.target.value)} /></Field></div>
            <div className="sm:col-span-2"><Field label="Catatan bukti" hint="(opsional)"><input className={input} maxLength={300} value={form.evidence_note} onChange={(e) => set("evidence_note", e.target.value)} /></Field></div>
          </div>

          <div className="mt-4 flex items-center gap-3">
            <Thumb url={form.flyer_url} alt="Flyer" />
            <label className={cn("inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-line px-3 text-sm", busy && "opacity-50")}>
              <ImagePlus size={16} /> {form.flyer_url ? "Ganti flyer" : "Unggah flyer"}
              <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" disabled={busy} onChange={(e) => onFlyer(e.target.files?.[0])} />
            </label>
          </div>

          <div className="mt-4 rounded-xl border border-line p-3">
            <p className="text-sm font-medium">Dokumentasi (tangkapan Zoom/foto)</p>
            <label className="mt-2 flex items-start gap-2 text-xs text-muted">
              <input type="checkbox" checked={privacyOk} onChange={(e) => setPrivacyOk(e.target.checked)} className="mt-0.5" />
              Saya sudah menyamarkan mata dan nama peserta. Narasumber dan moderator boleh tetap terlihat. Tidak ada data pribadi (nomor HP, email) di gambar.
            </label>
            <label className={cn("mt-2 inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-line px-3 text-sm", (!privacyOk || busy) && "pointer-events-none opacity-50")}>
              <ImagePlus size={16} /> Tambah gambar
              <input type="file" multiple accept="image/png,image/jpeg,image/webp" className="sr-only" disabled={!privacyOk || busy} onChange={(e) => onGallery(e.target.files)} />
            </label>
            {form.gallery.length > 0 && (
              <ul className="mt-3 flex flex-wrap gap-2">
                {form.gallery.map((g) => (
                  <li key={g} className="relative">
                    <Thumb url={g} alt="" />
                    <button onClick={() => set("gallery", form.gallery.filter((x) => x !== g))} aria-label="Lepas gambar" className="absolute -right-2 -top-2 inline-flex h-6 w-6 items-center justify-center rounded-full bg-danger text-white"><X size={12} /></button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="mt-4"><Field label="Tautan pendaftaran resmi" hint="(opsional, untuk acara yang akan datang)">
            <input className={input} type="url" maxLength={500} value={form.registration_url} onChange={(e) => set("registration_url", e.target.value)} placeholder="https://forms.gle/..." />
          </Field></div>

          <div className="mt-4 rounded-xl border border-line p-3">
            <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={form.cert_enabled} onChange={(e) => set("cert_enabled", e.target.checked)} /> Aktifkan sertifikat untuk kegiatan ini</label>
            {form.cert_enabled && (
              <div className="mt-3 space-y-3">
                <Field label="Penanda tangan" hint="maks 3, satu per baris: Nama | Jabatan">
                  <textarea rows={2} className={area} value={form.cert_signers} onChange={(e) => set("cert_signers", e.target.value)} placeholder={"Nama Ketua | Ketua Komunitas Akselerasi Kuliah"} />
                </Field>
                <p className="text-xs text-muted">Desain bawaan hanya mencetak nama dan jabatan, tanpa gambar tanda tangan. Jika ingin ada tanda tangan atau desain khusus, unggah <strong>templat</strong> (gambar lanskap A4 yang sudah berisi judul, nama acara, dan tanda tangan atas izin pemiliknya). Kosongkan bagian tengah untuk nama peserta. Situs hanya menambahkan nama, nomor, dan QR.</p>
                <div className="flex flex-wrap items-center gap-3">
                  <label className={cn("inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-line px-3 text-sm", busy && "opacity-50")}>
                    <ImagePlus size={16} /> {form.cert_template_url ? "Ganti templat" : "Unggah templat (opsional)"}
                    <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" disabled={busy} onChange={(e) => onTemplate(e.target.files?.[0])} />
                  </label>
                  {form.cert_template_url && <button onClick={() => set("cert_template_url", null)} className="text-xs text-danger">Pakai desain bawaan</button>}
                </div>
              </div>
            )}
          </div>

          <label className="mt-4 flex items-center gap-2 text-sm"><input type="checkbox" checked={form.is_published} onChange={(e) => set("is_published", e.target.checked)} /> Tampilkan di situs</label>
          <div className="mt-5 flex justify-end gap-2">
            <button onClick={() => setForm(null)} className="h-10 rounded-xl border border-line px-4 text-sm">Batal</button>
            <button onClick={save} disabled={busy} className="h-10 rounded-xl bg-accent px-4 text-sm font-semibold text-accent-fg disabled:opacity-50">Simpan</button>
          </div>
        </Modal>
      )}
      {certFor && <CertCodeModal event={certFor} onClose={() => setCertFor(null)} />}
    </div>
  );
}

/** Mengatur kode hadir + melihat jumlah sertifikat yang terbit. */
function CertCodeModal({ event, onClose }: { event: KakEvent; onClose: () => void }) {
  const { supabase } = useAuth();
  const toast = useToast();
  const [status, setStatus] = useState<{ issued: number; rsvps: number; code_valid_until: string | null } | null>(null);
  const [code, setCode] = useState("");
  const [hours, setHours] = useState(24);
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    if (!supabase) return;
    const { data, error } = await supabase.rpc("event_cert_status", { p_event: event.id });
    if (error) return toast(friendlyError(error), "error");
    setStatus(data as typeof status);
  }, [supabase, event.id, toast]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load(); }, [load]);

  const save = async () => {
    if (!supabase) return;
    setBusy(true);
    const { error } = await supabase.rpc("set_cert_code", { p_event: event.id, p_code: code, p_hours: hours });
    setBusy(false);
    if (error) return toast(friendlyError(error), "error");
    toast(`Kode hadir aktif ${hours} jam. Sebutkan kode ini di akhir acara.`, "success");
    setCode(""); load();
  };
  const clear = async () => {
    if (!supabase || !confirm("Matikan kode hadir? Peserta tidak bisa lagi mengambil sertifikat.")) return;
    const { error } = await supabase.rpc("clear_cert_code", { p_event: event.id });
    if (error) return toast(friendlyError(error), "error");
    load();
  };
  const active = status?.code_valid_until && new Date(status.code_valid_until) > new Date();

  return (
    <Modal title={`Sertifikat · ${eventTitle(event)}`} onClose={onClose}>
      {!event.cert_enabled && <p className="mb-3 rounded-lg bg-danger/10 p-2 text-xs text-danger">Sertifikat belum diaktifkan. Ubah kegiatan dan centang “Aktifkan sertifikat”.</p>}
      {status === null ? <div className="skeleton h-24" /> : (
        <>
          <p className="text-sm">Sertifikat terbit: <strong>{status.issued}</strong> · Menandai ikut/hadir: <strong>{status.rsvps}</strong></p>
          <p className="mt-1 text-sm">Kode hadir: {active
            ? <strong className="text-success">aktif sampai {new Date(status.code_valid_until!).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" })}</strong>
            : <strong className="text-muted">tidak aktif</strong>}</p>
          <p className="mt-1 text-xs text-muted">Kode disimpan dalam bentuk acak (hash), jadi tidak bisa dilihat lagi. Catat kodenya sendiri sebelum menyimpan.</p>
        </>
      )}
      <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto]">
        <Field label="Kode hadir baru" hint="4–32 huruf/angka">
          <input className={cn(input, "font-mono uppercase tracking-widest")} value={code} onChange={(e) => setCode(e.target.value.replace(/[^A-Za-z0-9]/g, "").slice(0, 32))} placeholder="SKRIPSI6" />
        </Field>
        <Field label="Berlaku (jam)">
          <input className={input} inputMode="numeric" value={hours} onChange={(e) => setHours(Math.min(168, Math.max(1, Number(e.target.value.replace(/\D/g, "") || 1))))} />
        </Field>
      </div>
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        {active && <button onClick={clear} className="h-10 rounded-xl border border-danger/40 px-4 text-sm text-danger">Matikan kode</button>}
        <button onClick={save} disabled={busy || code.length < 4} className="h-10 rounded-xl bg-accent px-4 text-sm font-semibold text-accent-fg disabled:opacity-50">Simpan kode</button>
      </div>
    </Modal>
  );
}

/* ------------------------------------------------------------------ */
/* Program                                                             */
/* ------------------------------------------------------------------ */

type ProgramForm = Omit<Program, "id"> & { id?: string };
const emptyProgram: ProgramForm = { slug: "", name: "", summary: "", category: "akademik", status: "aktif", status_note: "", sort_order: 100, is_published: true };

export function ProgramsTab() {
  const { supabase } = useAuth();
  const toast = useToast();
  const [rows, setRows] = useState<Program[] | null>(null);
  const [form, setForm] = useState<ProgramForm | null>(null);

  const load = useCallback(async () => {
    if (!supabase) return;
    const { data, error } = await supabase.from("programs").select("*").order("sort_order");
    if (error) return toast(friendlyError(error), "error");
    setRows((data as Program[]) ?? []);
  }, [supabase, toast]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load(); }, [load]);

  const set = <K extends keyof ProgramForm>(k: K, v: ProgramForm[K]) => setForm((f) => (f ? { ...f, [k]: v } : f));

  const save = async () => {
    if (!supabase || !form) return;
    const payload = { ...form, slug: form.slug || slugify(form.name), status_note: nul(form.status_note ?? ""), name: form.name.trim(), summary: form.summary.trim() };
    delete (payload as { id?: string }).id;
    if (payload.name.length < 3 || payload.summary.length < 3) return toast("Nama dan ringkasan wajib diisi.", "error");
    const { error } = form.id ? await supabase.from("programs").update(payload).eq("id", form.id) : await supabase.from("programs").insert(payload);
    if (error) return toast(friendlyError(error), "error");
    toast("Program disimpan.", "success"); setForm(null); load();
  };
  const remove = async (p: Program) => {
    if (!supabase || !confirm(`Hapus program "${p.name}"?`)) return;
    const { error } = await supabase.from("programs").delete().eq("id", p.id);
    if (error) return toast(friendlyError(error), "error");
    toast("Program dihapus.", "success"); load();
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">Tampil di halaman <Link href="/program" className="text-accent">/program</Link>. Urutan kecil tampil lebih dulu.</p>
        <button onClick={() => setForm({ ...emptyProgram })} className="inline-flex h-10 items-center gap-2 rounded-xl bg-accent px-4 text-sm font-semibold text-accent-fg"><Plus size={16} /> Tambah program</button>
      </div>
      {rows === null ? <div className="skeleton mt-4 h-40" /> : (
        <ul className="mt-4 space-y-2">
          {rows.map((p) => (
            <li key={p.id} className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-3">
              <div className="min-w-0 flex-1">
                <p className="font-medium">{p.name}</p>
                <p className="text-xs text-muted">{p.category} · {p.status} · urutan {p.sort_order}{p.is_published ? "" : " · disembunyikan"}</p>
              </div>
              <button onClick={() => setForm({ ...p })} aria-label="Ubah" className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-line"><Pencil size={15} /></button>
              <button onClick={() => remove(p)} aria-label="Hapus" className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-danger/40 text-danger"><Trash2 size={15} /></button>
            </li>
          ))}
        </ul>
      )}
      {form && (
        <Modal title={form.id ? "Ubah program" : "Tambah program"} onClose={() => setForm(null)}>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2"><Field label="Nama program"><input className={input} maxLength={120} value={form.name} onChange={(e) => set("name", e.target.value)} /></Field></div>
            <div className="sm:col-span-2"><Field label="Ringkasan"><textarea rows={3} maxLength={400} className={area} value={form.summary} onChange={(e) => set("summary", e.target.value)} /></Field></div>
            <Field label="Kategori"><select className={input} value={form.category} onChange={(e) => set("category", e.target.value as Program["category"])}>
              <option value="akademik">Akademik</option><option value="mentoring">Mentoring</option><option value="informasi">Informasi</option><option value="pengembangan">Pengembangan diri</option><option value="kewirausahaan">Kewirausahaan</option>
            </select></Field>
            <Field label="Status"><select className={input} value={form.status} onChange={(e) => set("status", e.target.value as Program["status"])}>
              <option value="aktif">Berjalan</option><option value="direncanakan">Direncanakan</option><option value="selesai">Selesai</option>
            </select></Field>
            <Field label="Catatan status" hint="(opsional)"><input className={input} maxLength={200} value={form.status_note ?? ""} onChange={(e) => set("status_note", e.target.value)} /></Field>
            <Field label="Urutan"><input className={input} inputMode="numeric" value={form.sort_order} onChange={(e) => set("sort_order", Number(e.target.value.replace(/\D/g, "") || 0))} /></Field>
          </div>
          <label className="mt-4 flex items-center gap-2 text-sm"><input type="checkbox" checked={form.is_published} onChange={(e) => set("is_published", e.target.checked)} /> Tampilkan di situs</label>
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
/* Info beasiswa                                                       */
/* ------------------------------------------------------------------ */

type ScholarshipForm = { id?: string; title: string; provider: string; levels: string; funding: string; open_date: string; deadline: string; official_url: string; summary: string; poster_url: string | null; is_published: boolean };
const emptySch: ScholarshipForm = { title: "", provider: "", levels: "", funding: "", open_date: "", deadline: "", official_url: "", summary: "", poster_url: null, is_published: true };

export function ScholarshipsTab() {
  const { supabase } = useAuth();
  const toast = useToast();
  const upload = useUpload();
  const [rows, setRows] = useState<Scholarship[] | null>(null);
  const [form, setForm] = useState<ScholarshipForm | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!supabase) return;
    const { data, error } = await supabase.from("scholarships").select("*").order("deadline", { ascending: false, nullsFirst: false });
    if (error) return toast(friendlyError(error), "error");
    setRows((data as Scholarship[]) ?? []);
  }, [supabase, toast]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load(); }, [load]);

  const set = <K extends keyof ScholarshipForm>(k: K, v: ScholarshipForm[K]) => setForm((f) => (f ? { ...f, [k]: v } : f));

  const save = async () => {
    if (!supabase || !form) return;
    const url = form.official_url.trim();
    if (url && !/^https?:\/\//.test(url)) return toast("Tautan resmi harus diawali http:// atau https://", "error");
    const payload = {
      title: form.title.trim(), provider: form.provider.trim(), levels: nul(form.levels), funding: nul(form.funding),
      open_date: form.open_date || null, deadline: form.deadline || null, official_url: url || null,
      summary: nul(form.summary), poster_url: form.poster_url, is_published: form.is_published,
    };
    if (payload.title.length < 3 || payload.provider.length < 2) return toast("Judul dan penyelenggara wajib diisi.", "error");
    const { error } = form.id ? await supabase.from("scholarships").update(payload).eq("id", form.id) : await supabase.from("scholarships").insert(payload);
    if (error) return toast(friendlyError(error), "error");
    toast("Info beasiswa disimpan.", "success"); setForm(null); load();
  };
  const remove = async (s: Scholarship) => {
    if (!supabase || !confirm(`Hapus info "${s.title}"?`)) return;
    const { error } = await supabase.from("scholarships").delete().eq("id", s.id);
    if (error) return toast(friendlyError(error), "error");
    toast("Info beasiswa dihapus.", "success"); load();
  };
  const onPoster = async (file?: File) => {
    if (!file) return;
    setBusy(true);
    try { set("poster_url", await upload(file, "beasiswa")); toast("Poster diunggah.", "success"); }
    catch (e) { toast(friendlyError(e), "error"); } finally { setBusy(false); }
  };

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">Tampil di <Link href="/beasiswa" className="text-accent">/beasiswa</Link>, dikelompokkan per tahun tenggat. Status Dibuka/Ditutup dihitung otomatis.</p>
        <button onClick={() => setForm({ ...emptySch })} className="inline-flex h-10 items-center gap-2 rounded-xl bg-accent px-4 text-sm font-semibold text-accent-fg"><Plus size={16} /> Tambah info</button>
      </div>
      {rows === null ? <div className="skeleton mt-4 h-40" /> : (
        <ul className="mt-4 space-y-2">
          {rows.map((s) => (
            <li key={s.id} className="flex items-center gap-3 rounded-2xl border border-line bg-surface p-3">
              <div className="min-w-0 flex-1">
                <p className="truncate font-medium">{s.title}</p>
                <p className="text-xs text-muted">{s.provider}{s.deadline ? ` · tenggat ${formatDateId(s.deadline, false)}` : ""}{s.is_published ? "" : " · disembunyikan"}</p>
              </div>
              <button onClick={() => setForm({ id: s.id, title: s.title, provider: s.provider, levels: s.levels ?? "", funding: s.funding ?? "", open_date: s.open_date ?? "", deadline: s.deadline ?? "", official_url: s.official_url ?? "", summary: s.summary ?? "", poster_url: s.poster_url, is_published: s.is_published })} aria-label="Ubah" className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-line"><Pencil size={15} /></button>
              <button onClick={() => remove(s)} aria-label="Hapus" className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-danger/40 text-danger"><Trash2 size={15} /></button>
            </li>
          ))}
        </ul>
      )}
      {form && (
        <Modal title={form.id ? "Ubah info beasiswa" : "Tambah info beasiswa"} onClose={() => setForm(null)}>
          <p className="mb-3 rounded-lg bg-surface-2 p-2 text-xs text-muted">Hanya info publik dari sumber resmi. Jangan unggah atau meminta dokumen pendaftar.</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2"><Field label="Nama beasiswa"><input className={input} maxLength={200} value={form.title} onChange={(e) => set("title", e.target.value)} /></Field></div>
            <div className="sm:col-span-2"><Field label="Penyelenggara"><input className={input} maxLength={200} value={form.provider} onChange={(e) => set("provider", e.target.value)} /></Field></div>
            <Field label="Jenjang" hint="(mis. S1, S2)"><input className={input} maxLength={80} value={form.levels} onChange={(e) => set("levels", e.target.value)} /></Field>
            <Field label="Pendanaan" hint="(mis. Fully funded)"><input className={input} maxLength={80} value={form.funding} onChange={(e) => set("funding", e.target.value)} /></Field>
            <Field label="Dibuka"><input type="date" className={input} value={form.open_date} onChange={(e) => set("open_date", e.target.value)} /></Field>
            <Field label="Tenggat"><input type="date" className={input} value={form.deadline} onChange={(e) => set("deadline", e.target.value)} /></Field>
            <div className="sm:col-span-2"><Field label="Tautan resmi"><input className={input} type="url" maxLength={500} value={form.official_url} onChange={(e) => set("official_url", e.target.value)} placeholder="https://" /></Field></div>
            <div className="sm:col-span-2"><Field label="Ringkasan"><textarea rows={4} maxLength={2000} className={area} value={form.summary} onChange={(e) => set("summary", e.target.value)} /></Field></div>
          </div>
          <div className="mt-4 flex items-center gap-3">
            <Thumb url={form.poster_url} alt="Poster" />
            <label className={cn("inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-line px-3 text-sm", busy && "opacity-50")}>
              <ImagePlus size={16} /> {form.poster_url ? "Ganti poster" : "Unggah poster (opsional)"}
              <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" disabled={busy} onChange={(e) => onPoster(e.target.files?.[0])} />
            </label>
            {form.poster_url && <button onClick={() => set("poster_url", null)} className="text-xs text-danger">Lepas poster</button>}
          </div>
          <label className="mt-4 flex items-center gap-2 text-sm"><input type="checkbox" checked={form.is_published} onChange={(e) => set("is_published", e.target.checked)} /> Tampilkan di situs</label>
          <div className="mt-5 flex justify-end gap-2">
            <button onClick={() => setForm(null)} className="h-10 rounded-xl border border-line px-4 text-sm">Batal</button>
            <button onClick={save} disabled={busy} className="h-10 rounded-xl bg-accent px-4 text-sm font-semibold text-accent-fg disabled:opacity-50">Simpan</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
