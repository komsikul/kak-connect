"use client";
import { useState } from "react";
import { REPORT_REASONS } from "@/lib/types";
import { useAuth } from "./AuthProvider";
import { useToast } from "./Toast";
import { friendlyError } from "@/lib/utils";

export function ReportDialog({
  target,
  onClose,
}: {
  target: { type: "message" | "forum_topic" | "forum_reply" | "profile" | "class_comment" | "class_work"; id: string } | null;
  onClose: () => void;
}) {
  const { supabase } = useAuth();
  const toast = useToast();
  const [reason, setReason] = useState("spam");
  const [details, setDetails] = useState("");
  const [busy, setBusy] = useState(false);
  if (!target || !supabase) return null;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabase.from("moderation_reports").insert({
      target_type: target.type,
      target_id: target.id,
      reason,
      details: details.trim() || null,
    });
    setBusy(false);
    if (error) {
      toast(/duplicate|unique/i.test(error.message) ? "Kamu sudah melaporkan ini sebelumnya." : friendlyError(error), "error");
    } else {
      toast("Terima kasih. Laporan dikirim ke moderator.", "success");
    }
    onClose();
  };

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="report-title" className="fixed inset-0 z-[70] flex items-end justify-center bg-black/50 p-4 sm:items-center" onClick={onClose}>
      <form onSubmit={submit} onClick={(e) => e.stopPropagation()} className="fade-up w-full max-w-md rounded-2xl border border-line bg-surface p-5">
        <h2 id="report-title" className="text-lg font-semibold">Laporkan</h2>
        <p className="mt-1 text-sm text-muted">Laporan bersifat rahasia dan hanya dilihat moderator.</p>
        <fieldset className="mt-4 space-y-2">
          <legend className="sr-only">Alasan</legend>
          {REPORT_REASONS.map((r) => (
            <label key={r.value} className="flex items-center gap-3 rounded-xl border border-line px-3 py-2.5 text-sm has-[:checked]:border-accent">
              <input type="radio" name="reason" value={r.value} checked={reason === r.value} onChange={() => setReason(r.value)} className="accent-[var(--accent)]" />
              {r.label}
            </label>
          ))}
        </fieldset>
        <label className="mt-3 block text-sm">
          Keterangan (opsional)
          <textarea value={details} onChange={(e) => setDetails(e.target.value)} maxLength={500} rows={3}
            className="mt-1 w-full rounded-xl border border-line bg-surface-2 p-3 outline-none focus:border-accent"
            placeholder="Jangan sertakan data pribadi." />
        </label>
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="h-10 rounded-xl px-4 text-sm hover:bg-surface-2">Batal</button>
          <button type="submit" disabled={busy} className="h-10 rounded-xl bg-accent px-4 text-sm font-semibold text-accent-fg disabled:opacity-60">Kirim laporan</button>
        </div>
      </form>
    </div>
  );
}
