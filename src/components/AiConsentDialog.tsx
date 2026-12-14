"use client";
import Link from "next/link";
import { useState } from "react";
import { Sparkles } from "lucide-react";
import { useAuth } from "./AuthProvider";
import { useToast } from "./Toast";
import { friendlyError } from "@/lib/utils";

/** Persetujuan sekali sebelum memakai Asisten AI (18+, paham batasannya). */
export function AiConsentDialog({ onClose, onAccepted }: { onClose: () => void; onAccepted: () => void }) {
  const { supabase } = useAuth();
  const toast = useToast();
  const [adult, setAdult] = useState(false);
  const [understand, setUnderstand] = useState(false);
  const [busy, setBusy] = useState(false);

  const accept = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !adult || !understand) return;
    setBusy(true);
    const { error } = await supabase.from("ai_consents").insert({ adult_confirmed: true });
    setBusy(false);
    if (error && !/duplicate|unique/i.test(error.message)) return toast(friendlyError(error), "error");
    onAccepted();
  };

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="ai-consent-title" className="fixed inset-0 z-[70] flex items-end justify-center bg-black/50 p-4 sm:items-center" onClick={onClose}>
      <form onSubmit={accept} onClick={(e) => e.stopPropagation()} className="fade-up w-full max-w-md rounded-2xl border border-line bg-surface p-5">
        <h2 id="ai-consent-title" className="flex items-center gap-2 text-lg font-semibold"><Sparkles size={18} className="text-accent" /> Sebelum memakai Asisten AI</h2>
        <ul className="mt-3 list-disc space-y-1.5 pl-5 text-sm text-muted">
          <li>AI hanya memberi <strong className="text-fg">satu jawaban awal</strong>. Jawabannya bisa keliru, jadi cek ulang ke sumber resmi dan tunggu masukan mentor.</li>
          <li>Hanya <strong className="text-fg">teks pertanyaanmu</strong> yang dikirim ke layanan AI (Google Gemini). Nama, foto, dan email tidak ikut dikirim. Data pribadi seperti nomor HP otomatis disamarkan.</li>
          <li>Layanan AI gratis ini dapat memakai teks pertanyaan untuk meningkatkan produknya. Jangan menulis hal rahasia.</li>
          <li>AI tidak akan mengerjakan tugas atau skripsimu. AI membantu mengarahkan.</li>
        </ul>
        <label className="mt-4 flex items-start gap-3 text-sm">
          <input type="checkbox" checked={adult} onChange={(e) => setAdult(e.target.checked)} className="mt-1 accent-[var(--accent)]" />
          Saya berusia 18 tahun atau lebih.
        </label>
        <label className="mt-2 flex items-start gap-3 text-sm">
          <input type="checkbox" checked={understand} onChange={(e) => setUnderstand(e.target.checked)} className="mt-1 accent-[var(--accent)]" />
          <span>Saya memahami ketentuan di atas dan <Link href="/privasi" className="text-accent underline" target="_blank">kebijakan privasi</Link>.</span>
        </label>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="h-10 rounded-xl px-4 text-sm hover:bg-surface-2">Batal</button>
          <button type="submit" disabled={busy || !adult || !understand} className="h-10 rounded-xl bg-accent px-4 text-sm font-semibold text-accent-fg disabled:opacity-50">Setuju</button>
        </div>
      </form>
    </div>
  );
}
