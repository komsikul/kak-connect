import type { Metadata } from "next";
import { MyCertificates } from "./MyCertificates";

export const metadata: Metadata = {
  title: "Sertifikat",
  description: "Unduh ulang sertifikat kegiatan KAK atau periksa keaslian sertifikat dari nomornya.",
};

export default function SertifikatPage() {
  return (
    <main className="pb-safe mx-auto max-w-2xl px-4 py-8">
      <h1 className="text-2xl font-bold">Sertifikat</h1>
      <p className="mt-1 text-sm text-muted">Sertifikat diambil di halaman kegiatan dengan kode hadir. Di sini kamu bisa mengunduh ulang atau memeriksa keaslian sertifikat.</p>
      <MyCertificates />
    </main>
  );
}
