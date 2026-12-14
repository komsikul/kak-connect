import type { Metadata } from "next";
import { KAK } from "@/content/kak";
import { SiteFooter } from "@/components/SiteFooter";

export const metadata: Metadata = { title: "Aturan Komunitas" };

const RULES = [
  ["Saling menghargai", "Diskusi boleh berbeda pendapat; serang gagasannya, bukan orangnya. Tidak ada pelecehan, ujaran kebencian, atau perundungan."],
  ["Jaga data pribadi", "Jangan menempelkan KTP/KTM, NIK, alamat, nomor HP, password, tanda tangan, atau dokumen beasiswa di ruang publik — baik milikmu maupun orang lain."],
  ["Tanpa spam dan promosi berlebihan", "Hindari pesan berulang, tautan mencurigakan, dan promosi yang tidak relevan."],
  ["Informasi yang jujur", "Bagikan informasi beasiswa beserta sumber resminya. Jangan menjanjikan kelulusan seleksi."],
  ["Kritik yang sopan dihargai", "Masukan dan kritik terhadap KAK boleh disampaikan dengan sopan dan tidak akan dihapus hanya karena bernada negatif."],
  ["Integritas akademik", "Kita saling membantu memahami, bukan mengerjakan tugas atau skripsi orang lain."],
  ["Bijak memakai Asisten AI", "Jawaban AI hanyalah jawaban awal dan bisa keliru. Periksa ke sumber resmi, hargai koreksi mentor, dan jangan memakai AI untuk mengerjakan tugas atau menyontek."],
  ["Sertifikat jujur", "Kode hadir hanya untuk peserta yang benar-benar mengikuti acara. Jangan membagikannya ke orang yang tidak hadir."],
];

export default function RulesPage() {
  return (
    <main className="pb-safe">
      <article className="prose-kak mx-auto max-w-3xl px-4 py-10">
        <h1 className="text-3xl font-extrabold">Aturan Komunitas</h1>
        <p className="text-muted">Berlaku untuk chat, forum, dan seluruh ruang KAK Connect.</p>
        <ol className="mt-6 space-y-3">
          {RULES.map(([t, d], i) => (
            <li key={t} className="!list-none rounded-2xl border border-line bg-surface p-4">
              <p className="!my-0 font-semibold">{i + 1}. {t}</p>
              <p className="!my-1 text-muted">{d}</p>
            </li>
          ))}
        </ol>
        <h2>Pelaporan dan banding</h2>
        <p>Gunakan tombol <strong>Laporkan</strong> pada pesan atau tulisan yang melanggar. Moderator meninjau laporan, dan setiap tindakan moderasi tercatat. Jika kamu merasa keputusan moderasi keliru, ajukan banding ke <a className="text-accent" href={`mailto:${KAK.email}`}>{KAK.email}</a>.</p>
      </article>
      <SiteFooter />
    </main>
  );
}
