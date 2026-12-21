import type { Metadata } from "next";
import Link from "next/link";
import { KAK } from "@/content/kak";
import { SiteFooter } from "@/components/SiteFooter";

export const metadata: Metadata = {
  title: "Hapus Akun Komsikul",
  description: "Cara menghapus akun Komsikul (aplikasi Komunitas Akselerasi Kuliah) beserta data yang dihapus dan yang disimpan.",
};

export default function DeleteAccountPage() {
  return (
    <main className="pb-safe">
      <article className="prose-kak mx-auto max-w-3xl px-4 py-10">
        <h1 className="text-3xl font-extrabold">Hapus Akun Komsikul</h1>
        <p>
          Halaman ini menjelaskan cara menghapus akun di <strong>Komsikul: Akselerasi Kuliah</strong>, aplikasi dan situs
          Komunitas Akselerasi Kuliah (komsikul.netlify.app). Langkahnya sama di aplikasi Android dan di browser.
        </p>

        <h2>Cara menghapus akun</h2>
        <ol>
          <li>Buka aplikasi Komsikul atau <Link className="text-accent" href="/masuk">komsikul.netlify.app/masuk</Link>, lalu masuk dengan akunmu.</li>
          <li>Buka menu <strong>Saya</strong>, lalu halaman <Link className="text-accent" href="/profil">Profil</Link>.</li>
          <li>Gulir ke bagian paling bawah dan buka <strong>Hapus akun</strong>.</li>
          <li>Ketik <strong>HAPUS</strong> sebagai konfirmasi, lalu tekan <strong>Hapus akun saya</strong>. Akun langsung dihapus dan kamu otomatis keluar.</li>
        </ol>
        <p>
          Tidak bisa masuk lagi? Kirim permintaan dari alamat email akunmu ke{" "}
          <a className="text-accent" href={`mailto:${KAK.email}?subject=Hapus%20akun%20Komsikul`}>{KAK.email}</a>{" "}
          dengan judul “Hapus akun Komsikul”. Permintaan diproses manual paling lambat 30 hari.
        </p>

        <h2>Data yang dihapus</h2>
        <ul>
          <li>Akses masuk (email dan tautan login Google).</li>
          <li>Profil: nama tampilan, bio, foto profil yang diunggah, dan pengaturan profil.</li>
          <li>Keikutsertaan kelas, kehadiran, RSVP kegiatan, pilihan polling, reaksi, notifikasi, dan permintaan keanggotaan.</li>
        </ul>

        <h2>Data yang tetap disimpan</h2>
        <ul>
          <li>
            Pesan chat, tulisan forum, komentar, dan karya yang sudah dibagikan ke anggota lain tetap tampil, tetapi
            namamu diganti menjadi “Pengguna terhapus”. Jika ingin semuanya hilang, hapus dulu tulisanmu satu per
            satu sebelum menghapus akun, atau sebutkan di email permintaanmu.
          </li>
          <li>Catatan audit moderasi (tanpa nama) disimpan untuk keamanan komunitas.</li>
          <li>Salinan cadangan sistem terhapus otomatis sesuai siklus penyedia layanan.</li>
        </ul>

        <p className="text-sm text-muted">
          Lihat juga <Link className="text-accent" href="/privasi">Kebijakan Privasi</Link>.
        </p>
      </article>
      <SiteFooter />
    </main>
  );
}
