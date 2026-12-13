"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { BadgeCheck, Bell, LogOut, Upload } from "lucide-react";
import { isMemberLevel, useAuth } from "@/components/AuthProvider";
import { Avatar } from "@/components/Avatar";
import { NotConfigured } from "@/components/NotConfigured";
import { useToast } from "@/components/Toast";
import { ROLE_LABELS, cn, friendlyError } from "@/lib/utils";

/** Perkecil gambar di browser (maks 256px, WebP) sebelum diunggah. */
async function shrinkImage(file: File): Promise<Blob> {
  const bmp = await createImageBitmap(file);
  const size = 256;
  const scale = Math.max(size / bmp.width, size / bmp.height);
  const w = bmp.width * scale, h = bmp.height * scale;
  const canvas = document.createElement("canvas");
  canvas.width = size; canvas.height = size;
  canvas.getContext("2d")!.drawImage(bmp, (size - w) / 2, (size - h) / 2, w, h);
  return await new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("Gagal memproses gambar"))), "image/webp", 0.85));
}

export function ProfileEditor() {
  const { supabase, user, profile, roles, loading, refresh } = useAuth();
  const router = useRouter();
  const toast = useToast();
  const [name, setName] = useState("");
  const [bio, setBio] = useState("");
  const [visibility, setVisibility] = useState<"public" | "private">("public");
  const [mode, setMode] = useState<"google" | "upload" | "initials">("initials");
  const [busy, setBusy] = useState(false);
  const [confirmText, setConfirmText] = useState("");

  useEffect(() => {
    if (!profile) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setName(profile.display_name);
    setBio(profile.bio ?? "");
    setVisibility(profile.profile_visibility);
    setMode(profile.avatar_mode);
  }, [profile]);

  if (!supabase) return <NotConfigured feature="Profil" />;
  if (loading) return <div className="skeleton h-96" />;
  if (!user || !profile) {
    return (
      <div className="rounded-2xl border border-line bg-surface p-6 text-center">
        <p>Masuk untuk melihat dan mengatur profilmu.</p>
        <Link href="/masuk?next=/profil" className="mt-3 inline-flex h-11 items-center rounded-xl bg-accent px-5 font-semibold text-accent-fg">Masuk</Link>
      </div>
    );
  }

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabase.from("profiles").update({
      display_name: name.trim(), bio: bio.trim() || null, profile_visibility: visibility, avatar_mode: mode,
    }).eq("id", user.id);
    setBusy(false);
    if (error) return toast(friendlyError(error), "error");
    toast("Profil disimpan.", "success");
    refresh();
  };

  const upload = async (file: File) => {
    if (!file.type.startsWith("image/")) return toast("Pilih file gambar.", "error");
    if (file.size > 8 * 1024 * 1024) return toast("Gambar terlalu besar (maks 8 MB sebelum dikompres).", "error");
    setBusy(true);
    try {
      const blob = await shrinkImage(file);
      const path = `${user.id}/avatar-${Date.now()}.webp`;
      const { error } = await supabase.storage.from("avatars").upload(path, blob, { contentType: "image/webp", upsert: false });
      if (error) throw error;
      const old = profile.uploaded_avatar_path;
      const { error: e2 } = await supabase.from("profiles").update({ uploaded_avatar_path: path, avatar_mode: "upload" }).eq("id", user.id);
      if (e2) throw e2;
      if (old) await supabase.storage.from("avatars").remove([old]);
      setMode("upload");
      toast("Foto profil diperbarui.", "success");
      refresh();
    } catch (err) {
      toast(friendlyError(err), "error");
    } finally {
      setBusy(false);
    }
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    router.push("/");
  };

  const deleteAccount = async () => {
    setBusy(true);
    const res = await fetch("/api/akun/hapus", { method: "POST" });
    const body = await res.json().catch(() => ({}));
    setBusy(false);
    if (!res.ok) return toast(body.error ?? "Gagal menghapus akun.", "error");
    toast("Akun dihapus. Terima kasih sudah bergabung.", "success");
    await supabase.auth.signOut();
    router.push("/");
  };

  const previewAvatar = mode === "google" ? profile.google_avatar_url : mode === "upload" ? profile.uploaded_avatar_path : null;

  return (
    <div className="space-y-6">
      <section className="flex items-center gap-4">
        <Avatar name={name || profile.display_name} avatar={previewAvatar} mode={mode} seed={user.id} size={72} />
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-bold">{profile.display_name}</h1>
          <p className="truncate text-sm text-muted">{user.email}</p>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {roles.length === 0 && <span className="rounded-full bg-surface-3 px-2 py-0.5 text-xs text-muted">Pengguna terdaftar</span>}
            {roles.map((r) => (
              <span key={r} className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2 py-0.5 text-xs font-medium text-accent">
                <BadgeCheck size={12} /> {ROLE_LABELS[r] ?? r}
              </span>
            ))}
          </div>
        </div>
      </section>

      {!isMemberLevel(roles) && (
        <Link href="/keanggotaan" className="block rounded-2xl border border-accent/40 bg-accent-soft p-4 text-sm">
          <strong>Anggota KAK?</strong> Ajukan verifikasi keanggotaan resmi untuk membuka ruang anggota →
        </Link>
      )}

      <form onSubmit={save} className="space-y-5 rounded-2xl border border-line bg-surface p-5">
        <h2 className="font-semibold">Profil publik</h2>
        <label className="block text-sm font-medium">
          Nama tampilan
          <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={60}
            className="mt-1 h-11 w-full rounded-xl border border-line bg-surface-2 px-3 outline-none focus:border-accent" />
        </label>

        <fieldset>
          <legend className="text-sm font-medium">Foto profil</legend>
          <div className="mt-2 grid gap-2 sm:grid-cols-3">
            {profile.google_avatar_url && (
              <ModeOption checked={mode === "google"} onChange={() => setMode("google")} label="Foto Google" />
            )}
            {profile.uploaded_avatar_path && (
              <ModeOption checked={mode === "upload"} onChange={() => setMode("upload")} label="Foto unggahan" />
            )}
            <ModeOption checked={mode === "initials"} onChange={() => setMode("initials")} label="Inisial nama" />
          </div>
          <label className="mt-3 inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-line px-3 text-sm hover:bg-surface-2">
            <Upload size={16} /> Unggah foto baru
            <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" disabled={busy}
              onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); e.target.value = ""; }} />
          </label>
          <p className="mt-1 text-xs text-muted">Hanya untuk foto profil. Jangan unggah KTP/KTM atau dokumen.</p>
        </fieldset>

        <label className="block text-sm font-medium">
          Bio singkat <span className="font-normal text-muted">({bio.length}/280)</span>
          <textarea value={bio} onChange={(e) => setBio(e.target.value)} maxLength={280} rows={3}
            placeholder="Mis. Mahasiswa RPL, tertarik riset AI dan beasiswa S2."
            className="mt-1 w-full rounded-xl border border-line bg-surface-2 p-3 outline-none focus:border-accent" />
        </label>

        <fieldset>
          <legend className="text-sm font-medium">Visibilitas bio</legend>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            <ModeOption checked={visibility === "public"} onChange={() => setVisibility("public")} label="Publik" hint="Bio terlihat pengguna lain" />
            <ModeOption checked={visibility === "private"} onChange={() => setVisibility("private")} label="Privat" hint="Hanya nama & foto yang terlihat" />
          </div>
        </fieldset>

        <div className="flex justify-end">
          <button disabled={busy} className="h-11 rounded-xl bg-accent px-5 font-semibold text-accent-fg disabled:opacity-60">Simpan</button>
        </div>
      </form>

      <section className="rounded-2xl border border-line bg-surface p-5">
        <h2 className="flex items-center gap-2 font-semibold"><Bell size={16} /> Notifikasi</h2>
        <p className="mt-1 text-sm text-muted">Belum tersedia. Pengaturan notifikasi akan hadir di Tahap 3 dan hanya aktif dengan persetujuanmu.</p>
      </section>

      <section className="flex flex-wrap gap-2">
        <button onClick={signOut} className="inline-flex h-11 items-center gap-2 rounded-xl border border-line px-4 hover:bg-surface-2"><LogOut size={16} /> Keluar</button>
      </section>

      <details className="rounded-2xl border border-danger/40 p-5">
        <summary className="cursor-pointer font-semibold text-danger">Hapus akun</summary>
        <p className="mt-2 text-sm text-muted">Profil, foto, role, dan akses masukmu dihapus permanen. Pesan dan tulisan publik yang tersisa akan tampil sebagai “Pengguna terhapus”. Hapus dulu tulisan yang tidak ingin tertinggal.</p>
        <label className="mt-3 block text-sm">Ketik <strong>HAPUS</strong> untuk konfirmasi
          <input value={confirmText} onChange={(e) => setConfirmText(e.target.value)} className="mt-1 h-10 w-full rounded-xl border border-line bg-surface-2 px-3" />
        </label>
        <button onClick={deleteAccount} disabled={confirmText !== "HAPUS" || busy}
          className="mt-3 h-10 rounded-xl bg-danger px-4 text-sm font-semibold text-white disabled:opacity-40">Hapus akun saya</button>
      </details>
    </div>
  );
}

function ModeOption({ checked, onChange, label, hint }: { checked: boolean; onChange: () => void; label: string; hint?: string }) {
  return (
    <label className={cn("flex cursor-pointer items-start gap-2 rounded-xl border px-3 py-2.5 text-sm", checked ? "border-accent bg-accent-soft" : "border-line")}>
      <input type="radio" checked={checked} onChange={onChange} className="mt-0.5 accent-[var(--accent)]" />
      <span>{label}{hint && <span className="block text-xs text-muted">{hint}</span>}</span>
    </label>
  );
}
