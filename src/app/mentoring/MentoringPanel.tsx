"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { useToast } from "@/components/Toast";
import { cn, friendlyError, looksSensitive, timeAgo } from "@/lib/utils";
import { MENTORING_CATEGORY, MENTORING_STATUS, type MentoringRequest } from "@/lib/types";

const field = "mt-1 w-full rounded-xl border border-line bg-surface px-3 outline-none focus:border-accent";

export function MentoringPanel() {
  const { supabase, user, profile, loading } = useAuth();
  const toast = useToast();
  const [rows, setRows] = useState<MentoringRequest[] | null>(null);
  const [category, setCategory] = useState<MentoringRequest["category"]>("skripsi");
  const [topic, setTopic] = useState("");
  const [details, setDetails] = useState("");
  const [contact, setContact] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!supabase || !user) return;
    const { data } = await supabase.from("mentoring_requests").select("*").eq("user_id", user.id).order("created_at", { ascending: false });
    setRows((data as MentoringRequest[]) ?? []);
  }, [supabase, user]);
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load(); }, [load]);

  if (loading) return <div className="skeleton mt-6 h-60" />;
  if (!user) {
    return (
      <div className="mt-6 rounded-2xl border border-line bg-surface p-5 text-sm">
        <p>Masuk dulu agar pengurus bisa memberi kabar lewat notifikasi.</p>
        <Link href="/masuk?next=/mentoring" className="mt-3 inline-flex h-10 items-center rounded-xl bg-accent px-4 font-semibold text-accent-fg">Masuk</Link>
      </div>
    );
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    if (looksSensitive(details) && !confirm("Ceritamu tampak berisi data pribadi (NIK, nomor HP, atau password). Kontak cukup ditulis di kolom kontak. Tetap kirim?")) return;
    setBusy(true);
    const { error } = await supabase.from("mentoring_requests").insert({
      category, topic: topic.trim(), details: details.trim(), contact: contact.trim() || null,
    });
    setBusy(false);
    if (error) return toast(friendlyError(error), "error");
    toast("Permintaan terkirim. Pengurus akan memberi kabar.", "success");
    setTopic(""); setDetails(""); setContact("");
    load();
  };

  const cancel = async (r: MentoringRequest) => {
    if (!supabase || !confirm("Batalkan permintaan ini?")) return;
    const { error } = await supabase.rpc("cancel_mentoring_request", { p_id: r.id });
    if (error) return toast(friendlyError(error), "error");
    load();
  };

  return (
    <>
      {profile?.is_suspended ? (
        <p className="mt-6 rounded-xl bg-danger/10 p-3 text-sm text-danger">Akunmu sedang ditangguhkan.</p>
      ) : (
        <form onSubmit={submit} className="mt-6 space-y-4 rounded-2xl border border-line bg-surface p-5">
          <label className="block text-sm font-medium">Bidang
            <select value={category} onChange={(e) => setCategory(e.target.value as MentoringRequest["category"])} className={cn(field, "h-11")}>
              {Object.entries(MENTORING_CATEGORY).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </label>
          <label className="block text-sm font-medium">Topik singkat
            <input required minLength={5} maxLength={160} value={topic} onChange={(e) => setTopic(e.target.value)} className={cn(field, "h-11")} placeholder="Mis. Bingung menyusun kajian pustaka Bab 2" />
          </label>
          <label className="block text-sm font-medium">Ceritakan kebutuhanmu
            <textarea required minLength={10} maxLength={2000} rows={5} value={details} onChange={(e) => setDetails(e.target.value)} className={cn(field, "py-2")}
              placeholder="Jurusan, sudah sampai tahap mana, dan bantuan seperti apa yang kamu harapkan." />
          </label>
          <label className="block text-sm font-medium">Kontak yang boleh dihubungi mentor (opsional)
            <input maxLength={120} value={contact} onChange={(e) => setContact(e.target.value)} className={cn(field, "h-11")} placeholder="Mis. IG @namamu atau nomor WA" />
            <span className="mt-1 block text-xs font-normal text-muted">Hanya terlihat oleh pengurus, dan otomatis dihapus saat permintaan selesai atau dibatalkan. Jangan unggah KTP, KTM, transkrip, atau dokumen lain.</span>
          </label>
          <button disabled={busy} className="h-11 rounded-xl bg-accent px-5 text-sm font-semibold text-accent-fg disabled:opacity-60">Kirim permintaan</button>
        </form>
      )}

      <section className="mt-8" aria-labelledby="riwayat">
        <h2 id="riwayat" className="font-bold">Permintaanku</h2>
        {rows === null ? <div className="skeleton mt-3 h-24" /> : rows.length === 0 ? (
          <p className="mt-2 text-sm text-muted">Belum ada permintaan.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {rows.map((r) => (
              <li key={r.id} className="rounded-2xl border border-line bg-surface p-4 text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-accent-soft px-2 py-0.5 text-xs text-accent">{MENTORING_STATUS[r.status]}</span>
                  <span className="text-xs text-muted">{MENTORING_CATEGORY[r.category]} · {timeAgo(r.created_at)}</span>
                </div>
                <p className="mt-2 font-semibold">{r.topic}</p>
                {r.mentor_name && <p className="mt-1 text-muted">Mentor: <strong className="text-fg">{r.mentor_name}</strong></p>}
                {r.pengurus_note && <p className="mt-1 whitespace-pre-line text-muted">Catatan pengurus: {r.pengurus_note}</p>}
                {(r.status === "baru" || r.status === "diproses") && (
                  <button onClick={() => cancel(r)} className="mt-2 text-xs text-danger underline">Batalkan</button>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
