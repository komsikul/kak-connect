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
          <li>Notifikasi di situs (mis. balasan forum), disimpan maksimal 100 terbaru per akun.</li>
          <li>Tanda “Saya ikut” pada kegiatan. Hanya jumlahnya yang ditampilkan ke publik; daftar namanya hanya dilihat pengurus.</li>
          <li>Suara polling. Hanya jumlah suara per pilihan yang ditampilkan; pilihanmu tidak terlihat oleh pengguna lain.</li>
          <li>Permintaan mentoring: bidang, topik, cerita singkat, dan kontak opsional. Hanya kamu dan pengurus yang bisa melihatnya. Kontak otomatis dihapus saat permintaan selesai atau dibatalkan.</li>
          <li>Sertifikat: nama di sertifikat, kegiatan, dan nomor sertifikat. Siapa pun yang memegang nomor/QR sertifikat dapat memeriksa keasliannya (nama, kegiatan, dan tanggal).</li>
          <li>Kelas: keikutsertaan, kehadiran per pertemuan (hadir atau susulan), ulasan bintang dan komentar, serta karya yang kamu unggah. Ulasan dan karya tampil untuk publik dengan nama tampilanmu; daftar hadir dan laporan kelas hanya bisa dibuka peserta terdaftar dan pengurus. Kata tidak pantas di komentar disamarkan otomatis.</li>
        </ul>

        <h2>Siswa di bawah 18 tahun</h2>
        <p>Siswa sekolah boleh ikut kelas dan forum. Fitur AI dimatikan selama situs dipakai siswa di bawah 18 tahun. Foto dokumentasi kelas hanya diunggah bila wajah siswa sudah disamarkan atau ada izin sekolah dan orang tua. Kami tidak meminta tanggal lahir, alamat, atau nomor telepon siswa.</p>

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
          <li>
            Asisten AI (Google Gemini, paket gratis) hanya dipakai bila kamu menekan <strong>Ajukan Pertanyaan</strong> di kanal yang mengaktifkannya,
            setelah menyetujui ketentuannya (termasuk konfirmasi usia 18+). Hanya <strong>teks pertanyaan</strong> yang dikirim. Nama, foto, email,
            dan isi chat lain tidak ikut. Email, nomor HP, tautan, dan deretan angka panjang disamarkan otomatis sebelum dikirim. Pada paket gratis,
            Google dapat memakai teks yang dikirim untuk meningkatkan layanannya, jadi jangan menulis hal rahasia. Jawaban AI ditandai jelas dan bisa keliru.
          </li>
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
