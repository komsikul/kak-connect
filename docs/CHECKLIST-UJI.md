# Checklist Uji Tahap 1

## Otomatis (sudah lulus di lingkungan pengembangan)
- [x] `npm test` — 16 unit test (deteksi browser Instagram, anti open-redirect, inisial, filter data sensitif)
- [x] `npm run test:db` — 23 tes keamanan database pada PostgreSQL 16 dengan migration asli:
  tamu tidak bisa menulis; user biasa tidak bisa membaca/menulis kanal pengurus via API langsung;
  tidak bisa memalsukan pengirim atau menaikkan role; edit pesan dibatasi 15 menit; rate limit;
  bio privat tidak bocor; alur keanggotaan → akses ruang anggota (bukan pengurus); pencabutan role;
  admin IT tidak mengintip ruang privat; hapus oleh moderator tercatat audit; akun ditangguhkan
  tidak bisa menulis; superadmin terakhir terlindungi; forum solusi/kunci; laporan privat.
- [x] `npm run build` dan `npm run lint` bersih.

## Manual setelah deploy (butuh proyek Supabase asli)
Gunakan dua akun berbeda: **A di HP**, **B di laptop**.

| # | Langkah | Hasil yang diharapkan |
|---|---|---|
| 1 | Buka situs tanpa login → /chat/general-chat | Pesan terbaca, kolom tulis diganti tombol “Masuk” |
| 2 | A login Google di Chrome HP | Nama & foto Google tampil di profil |
| 3 | B login dengan kode email di laptop | Kode 6 digit diterima (cek Spam), berhasil masuk |
| 4 | A dan B buka #general-chat, saling kirim pesan | Pesan muncul di perangkat lain tanpa refresh (< 2 dtk) |
| 5 | Refresh halaman | Riwayat tetap ada |
| 6 | A balas pesan B, beri reaksi 👍, edit, hapus | Terlihat realtime di B |
| 7 | B buka `/chat/koordinasi-pengurus` (B bukan pengurus) | “Kanal tidak ditemukan” |
| 8 | B ajukan keanggotaan; A (pengurus) setujui | B bisa membuka #member-lounge, tetap tidak bisa #koordinasi-pengurus |
| 9 | Buka /masuk dari Instagram (kirim tautan via DM lalu ketuk) | Panel “browser Instagram” + tombol Buka di Chrome/Salin tautan; login kode email tetap bisa |
| 10 | Ganti avatar: unggah foto, pilih inisial | Foto/inisial berubah di chat & forum |
| 11 | B buat topik forum, A membalas, B tandai solusi | Label “Terjawab” muncul di daftar forum |
| 12 | A laporkan pesan B; moderator hapus dari Admin → Laporan | Pesan tampil “telah dihapus”, tercatat di Log audit |
| 13 | Matikan internet A 30 dtk lalu nyalakan | Indikator “Terputus” lalu pesan yang terlewat muncul |
| 14 | Uji di iPhone Safari, Android Chrome, tablet, desktop | Tata letak rapi, tombol ≥ 44px, bottom nav di HP |
| 15 | Ganti mode terang/gelap | Teks tetap terbaca |
| 16 | Hapus akun uji | Logout, tulisan lama tampil “Pengguna terhapus” |

## Keterbatasan yang diketahui (jujur)
- Uji realtime lintas perangkat (no. 4–6, 13) **belum bisa dijalankan** di lingkungan pengembangan
  karena butuh proyek Supabase asli; RLS & logika databasenya sudah diuji.
- Struktur & halaman Tentang masih di file kode (CMS di Tahap 2).
- Belum ada: Scholarship Hub, Events, Mentoring, Library (Tahap 2); AI, ulasan, notifikasi, PWA (Tahap 3).
- Pencarian chat per kanal memakai pencocokan teks sederhana (cukup untuk skala awal).
- Pengaturan notifikasi ditampilkan sebagai “belum tersedia”.
