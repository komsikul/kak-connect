"use client";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { isMemberLevel, useAuth } from "@/components/AuthProvider";
import { NotConfigured } from "@/components/NotConfigured";
import { useToast } from "@/components/Toast";
import { friendlyError, timeAgo } from "@/lib/utils";

type Req = { id: string; status: string; message: string | null; created_at: string; decision_note: string | null };

const STATUS: Record<string, string> = { pending: "Menunggu verifikasi", approved: "Disetujui", rejected: "Ditolak", cancelled: "Dibatalkan" };

export function MembershipPanel() {
  const { supabase, user, roles, loading, refresh } = useAuth();
  const toast = useToast();
  const [reqs, setReqs] = useState<Req[] | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!supabase || !user) return;
    const { data } = await supabase.from("membership_requests").select("*").eq("user_id", user.id).order("created_at", { ascending: false });
    setReqs((data as Req[]) ?? []);
  }, [supabase, user]);

  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => { load(); }, [load]);

  if (!supabase) return <NotConfigured feature="Keanggotaan" />;
  if (loading) return <div className="skeleton mt-6 h-48" />;
  if (!user) {
    return (
      <div className="mt-6 rounded-2xl border border-line bg-surface p-6 text-center">
        <p>Masuk dulu untuk mengajukan keanggotaan.</p>
        <Link href="/masuk?next=/keanggotaan" className="mt-3 inline-flex h-11 items-center rounded-xl bg-accent px-5 font-semibold text-accent-fg">Masuk</Link>
      </div>
    );
  }
  if (isMemberLevel(roles)) {
    return <p className="mt-6 rounded-2xl border border-success/40 bg-success/10 p-5">✅ Kamu sudah terverifikasi sebagai anggota resmi KAK. <Link href="/chat/member-lounge" className="font-semibold underline">Buka ruang anggota</Link></p>;
  }

  const pending = reqs?.find((r) => r.status === "pending");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabase.from("membership_requests").insert({ message: message.trim() || null });
    setBusy(false);
    if (error) return toast(friendlyError(error), "error");
    toast("Permohonan terkirim. Pengurus akan memverifikasi.", "success");
    setMessage("");
    load();
  };

  const cancel = async () => {
    const { error } = await supabase.rpc("cancel_my_membership_request");
    if (error) return toast(friendlyError(error), "error");
    load();
    refresh();
  };

  return (
    <div className="mt-6 space-y-4">
      {pending ? (
        <div className="rounded-2xl border border-accent/40 bg-accent-soft p-5">
          <p className="font-semibold">⏳ Permohonanmu sedang ditinjau</p>
          <p className="mt-1 text-sm text-muted">Dikirim {timeAgo(pending.created_at)}. Pengurus akan mengecek keanggotaanmu di grup WhatsApp komunitas.</p>
          <button onClick={cancel} className="mt-3 text-sm underline">Batalkan permohonan</button>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-3 rounded-2xl border border-line bg-surface p-5">
          <p className="text-sm">Pengurus akan mencocokkan permohonanmu dengan anggota grup WhatsApp <strong>“Komunitas Kursus Akselerasi”</strong>.</p>
          <label className="block text-sm font-medium">
            Nama kamu di grup WhatsApp KAK
            <input value={message} onChange={(e) => setMessage(e.target.value)} maxLength={200} required
              placeholder="Mis. Rina (Univ. X)" className="mt-1 h-11 w-full rounded-xl border border-line bg-surface-2 px-3 outline-none focus:border-accent" />
          </label>
          <p className="text-xs text-muted">Tidak perlu NIM, nomor HP, atau dokumen apa pun.</p>
          <button disabled={busy} className="h-11 rounded-xl bg-accent px-5 font-semibold text-accent-fg disabled:opacity-60">Ajukan keanggotaan</button>
        </form>
      )}
      {reqs && reqs.filter((r) => r.status !== "pending").length > 0 && (
        <section>
          <h2 className="text-sm font-semibold text-muted">Riwayat</h2>
          <ul className="mt-2 space-y-2 text-sm">
            {reqs.filter((r) => r.status !== "pending").map((r) => (
              <li key={r.id} className="rounded-xl border border-line p-3">
                <span className="font-medium">{STATUS[r.status]}</span> · <span className="text-muted">{timeAgo(r.created_at)}</span>
                {r.decision_note && <p className="mt-1 text-muted">Catatan: {r.decision_note}</p>}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
