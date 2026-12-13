import type { Metadata } from "next";
import { KAK } from "@/content/kak";
import { SiteFooter } from "@/components/SiteFooter";

export const metadata: Metadata = { title: "Kebijakan Privasi" };

export default function PrivacyPage() {
  return (
    <main className="pb-safe">
      <article className="prose-kak mx-auto max-w-3xl px-4 py-10">
        <h1 className="text-3xl font-extrabold">Kebijakan Privasi</h1>
        <p className="rounded-xl border border-accent/40 bg-accent-soft p-3 text-sm">Draf awal, berlaku sejak peluncuran KAK Connect. Pengurus dapat memperbaruinya; perubahan penting akan diumumkan.</p>

        <h2>Data yang kami simpan</h2>
        <ul>
          <li>Alamat email (untuk masuk). Email tidak ditampilkan kepada pengguna lain.</li>
          <li>Nama tampilan dan foto profil. Jika masuk dengan Google, nama dan foto Google dipakai sebagai nilai awal dan dapat kamu ubah kapan saja.</li>
          <li>Pesan chat, topik dan balasan forum, reaksi, serta laporan yang kamu kirim.</li>
          <li>Catatan teknis seperlunya untuk keamanan (mis. pembatasan pengiriman beruntun) dan log audit tindakan pengurus/moderator.</li>
        </ul>

        <h2>Data yang TIDAK kami minta</h2>
        <p>Kami tidak meminta nomor telepon, NIM, alamat rumah, KTP/KTM, transkrip, atau dokumen pendaftaran beasiswa apa pun. KAK bukan penyelenggara seleksi beasiswa. Jangan menempelkan data pribadi atau dokumen sensitif di chat maupun forum.</p>

        <h2>Siapa yang dapat melihat</h2>
        <ul>
          <li>Kanal publik dan forum dapat dibaca siapa saja, termasuk pengunjung tanpa akun.</li>
          <li>Ruang anggota hanya untuk anggota resmi; ruang pengurus hanya untuk pengurus. Pembatasan ini ditegakkan di database, bukan sekadar disembunyikan di tampilan.</li>
          <li>Admin IT mengelola sistem tetapi tidak otomatis mendapat akses ke ruang privat.</li>
        </ul>

        <h2>Layanan pihak ketiga</h2>
        <ul>
          <li>Supabase: basis data, autentikasi, dan penyimpanan foto profil.</li>
          <li>Layanan email (Brevo) untuk mengirim kode masuk.</li>
          <li>Google, jika kamu memilih masuk dengan Google.</li>
          <li>Asisten AI saat ini <strong>tidak aktif</strong>. Jika kelak diaktifkan di kanal tertentu, kamu akan diminta persetujuan terlebih dahulu, dan hanya teks pertanyaan publik yang diproses (tanpa nama, foto, atau email).</li>
        </ul>

        <h2>Hak kamu</h2>
        <ul>
          <li>Mengubah nama tampilan, foto, bio, dan visibilitas profil.</li>
          <li>Menghapus pesan atau tulisanmu sendiri.</li>
          <li>Menghapus akun dari halaman Profil. Profil dan akses masuk dihapus; tulisan publik yang tersisa ditampilkan sebagai “Pengguna terhapus”.</li>
          <li>Mengajukan pertanyaan atau keberatan melalui email <a className="text-accent" href={`mailto:${KAK.email}`}>{KAK.email}</a>.</li>
        </ul>
        <p className="text-sm text-muted">Kami berupaya mengikuti prinsip pelindungan data pribadi yang berlaku di Indonesia, termasuk minimisasi data.</p>
      </article>
      <SiteFooter />
    </main>
  );
}
