import type { Metadata } from "next";
import { MembershipPanel } from "./MembershipPanel";

export const metadata: Metadata = { title: "Keanggotaan Resmi", robots: { index: false } };

export default function MembershipPage() {
  return (
    <main className="pb-safe mx-auto max-w-2xl px-4 py-8">
      <h1 className="text-2xl font-bold">Keanggotaan resmi KAK</h1>
      <p className="mt-1 text-sm text-muted">Anggota resmi mendapat akses ruang khusus anggota. Login Google bukan bukti keanggotaan; pengurus memverifikasi secara manual.</p>
      <MembershipPanel />
    </main>
  );
}
