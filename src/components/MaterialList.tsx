"use client";
import Link from "next/link";
import { useState } from "react";
import { Download, FileText, Lock } from "lucide-react";
import { useAuth } from "./AuthProvider";
import { useToast } from "./Toast";
import { friendlyError } from "@/lib/utils";
import { formatSize, MATERIAL_KIND, type KelasMaterial } from "@/lib/kelas";

/** Daftar materi: semua orang melihat judulnya, hanya peserta terdaftar yang bisa mengunduh. */
export function MaterialList({ items, canDownload, loginNext }: { items: KelasMaterial[]; canDownload: boolean; loginNext: string }) {
  const { supabase, user } = useAuth();
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  if (items.length === 0) return <p className="text-sm text-muted">Belum ada materi.</p>;

  const download = async (m: KelasMaterial) => {
    if (!supabase) return;
    setBusy(m.id);
    try {
      const { data: row, error: e1 } = await supabase.from("class_materials").select("file_path").eq("id", m.id).single();
      if (e1) throw e1;
      const { data, error } = await supabase.storage.from("kelas-materi").createSignedUrl((row as { file_path: string }).file_path, 120, { download: m.file_name });
      if (error || !data) throw error ?? new Error("Gagal membuat tautan unduhan.");
      window.location.assign(data.signedUrl);
    } catch (e) {
      toast(friendlyError(e), "error");
    } finally {
      setBusy(null);
    }
  };

  return (
    <div>
      <ul className="divide-y divide-line rounded-2xl border border-line bg-surface">
        {items.map((m) => (
          <li key={m.id} className="flex items-center gap-3 p-3">
            <FileText size={20} className="shrink-0 text-accent" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{m.title}</p>
              <p className="text-xs text-muted">{MATERIAL_KIND[m.kind]} · {m.file_name}{m.file_size ? ` · ${formatSize(m.file_size)}` : ""}</p>
            </div>
            {canDownload ? (
              <button onClick={() => download(m)} disabled={busy === m.id} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-accent px-3 text-sm font-semibold text-accent-fg disabled:opacity-50">
                <Download size={15} /> Unduh
              </button>
            ) : <Lock size={16} className="text-muted" aria-label="Khusus peserta" />}
          </li>
        ))}
      </ul>
      {!canDownload && (
        <p className="mt-2 text-xs text-muted">
          Materi hanya bisa diunduh peserta terdaftar.{" "}
          {!user && <Link href={`/masuk?next=${encodeURIComponent(loginNext)}`} className="text-accent underline">Masuk</Link>}
        </p>
      )}
    </div>
  );
}
