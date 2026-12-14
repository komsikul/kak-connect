import type { Metadata } from "next";
import { MentoringPanel } from "./MentoringPanel";

export const metadata: Metadata = {
  title: "Minta Mentoring",
  description: "Ajukan permintaan mentoring ke pengurus Komunitas Akselerasi Kuliah: skripsi, penelitian, beasiswa, karier, dan teknologi.",
};

export default function MentoringPage() {
  return (
    <main className="pb-safe mx-auto max-w-2xl px-4 py-8">
      <h1 className="text-2xl font-bold">Minta mentoring</h1>
      <p className="mt-1 text-sm text-muted">
        Ceritakan kebutuhanmu. Pengurus akan mencarikan mentor yang sesuai lalu memberi kabar lewat notifikasi di situs.
        Layanan ini gratis dan dibantu relawan, jadi mohon bersabar ya.
      </p>
      <MentoringPanel />
    </main>
  );
}
