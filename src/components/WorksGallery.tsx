"use client";
import { useCallback, useEffect, useState } from "react";
import { ExternalLink, EyeOff, Flag, ImagePlus, Trash2 } from "lucide-react";
import { useAuth } from "./AuthProvider";
import { useToast } from "./Toast";
import { ReportDialog } from "./ReportDialog";
import { useProfiles } from "./useProfiles";
import { SUPABASE_URL } from "@/lib/config";
import { safeImageUrl } from "@/lib/kegiatan";
import { cn, friendlyError } from "@/lib/utils";
import type { KelasWork } from "@/lib/kelas";

async function toWebp(file: File, max = 1600): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale); canvas.height = Math.round(bmp.height * scale);
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("Gagal memproses gambar"))), "image/webp", 0.85));
}

/** Galeri karya peserta: publik melihat, peserta terdaftar menambah karya sendiri. */
export function WorksGallery({ classId, canAdd }: { classId: string; canAdd: boolean }) {
  const { supabase, user, hasRole } = useAuth();
  const toast = useToast();
  const { profiles, ensure } = useProfiles(supabase);
  const [rows, setRows] = useState<KelasWork[] | null>(null);
  const [title, setTitle] = useState("");
  const [desc, setDesc] = useState("");
  const [link, setLink] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState<{ type: "class_work"; id: string } | null>(null);
  const isMod = hasRole("moderator") || hasRole("pengurus");

  const load = useCallback(async () => {
    if (!supabase) return;
    const { data } = await supabase.from("class_works").select("*").eq("class_id", classId).order("created_at", { ascending: false }).limit(200);
    const list = (data as KelasWork[]) ?? [];
    setRows(list);
    ensure(list.map((w) => w.user_id));
  }, [supabase, classId, ensure]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load(); }, [load]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !user) return;
    if (title.trim().length < 3) return toast("Judul karya minimal 3 huruf.", "error");
    if (!file && !link.trim()) return toast("Lampirkan gambar atau tautan karya.", "error");
    if (link.trim() && !/^https?:\/\//.test(link.trim())) return toast("Tautan harus diawali https://", "error");
    setBusy(true);
    try {
      let image_url: string | null = null;
      if (file) {
        if (!/^image\/(png|jpeg|webp)$/.test(file.type)) throw new Error("Gambar harus PNG, JPG, atau WebP.");
        const blob = await toWebp(file);
        const path = `karya/${user.id}/${Date.now()}.webp`;
        const { error } = await supabase.storage.from("media").upload(path, blob, { contentType: "image/webp", upsert: false });
        if (error) throw error;
        image_url = supabase.storage.from("media").getPublicUrl(path).data.publicUrl;
      }
      const { error } = await supabase.from("class_works").insert({
        class_id: classId, title: title.trim(), description: desc.trim() || null, link_url: link.trim() || null, image_url,
      });
      if (error) throw error;
      toast("Karya ditambahkan 🎨", "success");
      setTitle(""); setDesc(""); setLink(""); setFile(null);
      load();
    } catch (err) { toast(friendlyError(err), "error"); } finally { setBusy(false); }
  };

  const remove = async (w: KelasWork) => {
    if (!supabase || !confirm(`Hapus karya "${w.title}"?`)) return;
    const { error } = await supabase.from("class_works").delete().eq("id", w.id);
    if (error) return toast(friendlyError(error), "error");
    load();
  };
  const hide = async (w: KelasWork) => {
    if (!supabase) return;
    const { error } = await supabase.rpc("set_class_content_hidden", { p_type: "class_work", p_id: w.id, p_hidden: !w.is_hidden });
    if (error) return toast(friendlyError(error), "error");
    load();
  };

  const visible = (rows ?? []).filter((w) => !w.is_hidden || isMod || w.user_id === user?.id);
  return (
    <div>
      {rows === null ? <div className="skeleton h-32" /> : visible.length === 0 ? (
        <p className="text-sm text-muted">Belum ada karya.</p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((w) => {
            const img = safeImageUrl(w.image_url, SUPABASE_URL);
            const p = w.user_id ? profiles[w.user_id] : null;
            return (
              <article key={w.id} className={cn("overflow-hidden rounded-2xl border border-line bg-surface", w.is_hidden && "opacity-60")}>
                {img && (
                  <a href={img} target="_blank" rel="noopener">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={img} alt={w.title} loading="lazy" className="aspect-[4/3] w-full object-cover" />
                  </a>
                )}
                <div className="p-3">
                  <p className="font-semibold">{w.title}</p>
                  <p className="text-xs text-muted">oleh {p?.display_name ?? "…"}</p>
                  {w.description && <p className="mt-1 line-clamp-3 text-sm text-muted">{w.description}</p>}
                  <div className="mt-2 flex flex-wrap gap-3 text-xs text-muted">
                    {w.link_url && <a href={w.link_url} target="_blank" rel="noopener noreferrer nofollow" className="inline-flex items-center gap-1 text-accent">Lihat karya <ExternalLink size={12} /></a>}
                    {w.user_id === user?.id && <button onClick={() => remove(w)} className="inline-flex items-center gap-1 hover:text-danger"><Trash2 size={12} /> Hapus</button>}
                    {user && w.user_id !== user.id && <button onClick={() => setReport({ type: "class_work", id: w.id })} className="inline-flex items-center gap-1 hover:text-fg"><Flag size={12} /> Laporkan</button>}
                    {isMod && <button onClick={() => hide(w)} className="inline-flex items-center gap-1 hover:text-fg"><EyeOff size={12} /> {w.is_hidden ? "Tampilkan" : "Sembunyikan"}</button>}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {canAdd && (
        <form id="tambah-karya" onSubmit={submit} className="mt-5 space-y-3 rounded-2xl border border-line bg-surface p-4">
          <p className="font-medium">Tambah karyamu</p>
          <input value={title} onChange={(e) => setTitle(e.target.value.slice(0, 120))} placeholder="Judul karya"
            className="h-11 w-full rounded-xl border border-line bg-bg px-3 text-sm outline-none focus:border-accent" />
          <textarea value={desc} onChange={(e) => setDesc(e.target.value.slice(0, 1000))} rows={2} placeholder="Ceritakan singkat karyamu (opsional)"
            className="w-full rounded-xl border border-line bg-bg px-3 py-2 text-sm outline-none focus:border-accent" />
          <input value={link} onChange={(e) => setLink(e.target.value)} placeholder="Tautan karya (opsional), mis. https://drive.google.com/…"
            className="h-11 w-full rounded-xl border border-line bg-bg px-3 text-sm outline-none focus:border-accent" />
          <label className="inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-line px-3 text-sm">
            <ImagePlus size={16} /> {file ? file.name.slice(0, 30) : "Pilih gambar (opsional)"}
            <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          </label>
          <div><button disabled={busy} className="h-10 rounded-xl bg-accent px-4 text-sm font-semibold text-accent-fg disabled:opacity-50">Unggah karya</button></div>
          <p className="text-xs text-muted">Karya tampil untuk publik. Jangan unggah foto orang lain tanpa izin atau data pribadi.</p>
        </form>
      )}
      <ReportDialog target={report} onClose={() => setReport(null)} />
    </div>
  );
}
