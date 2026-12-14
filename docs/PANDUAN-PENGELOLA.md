# Panduan Pengelola KAK Connect

Untuk pengurus, moderator, dan admin. Semua dilakukan dari menu **Admin** (ikon perisai di kanan atas).

## Menyetujui anggota resmi (Pengurus)
1. Admin → **Keanggotaan**. Setiap permohonan berisi nama pengguna dan namanya di grup WA.
2. Cocokkan dengan anggota grup WhatsApp “Komunitas Kursus Akselerasi”.
3. **Setujui** (isi catatan, mis. “Terverifikasi di grup WA”) atau **Tolak** dengan alasan.
4. Anggota langsung bisa membuka #member-lounge. Jangan meminta NIM atau dokumen.

## Mencabut akses (tidak lagi aktif/menjabat)
Admin → **Pengguna & Role** → cari nama → klik role yang menyala untuk mencabut, isi alasan.
Akses ruang tertutup langsung hilang. Superadmin terakhir tidak bisa dicabut (pengaman).

## Menetapkan mentor, moderator, pengurus, admin IT (Superadmin)
Admin → **Pengguna & Role** → klik role yang ingin diberikan → isi catatan (jabatan/divisi).

## Menangani laporan (Moderator)
1. Admin → **Laporan** → tab *Terbuka*.
2. Baca kutipan konten. Pilih:
   - **Hapus konten** bila melanggar aturan (alasan wajib, tercatat di audit).
   - **Tangguhkan penulis** untuk pelanggaran berat/berulang. Pulihkan dari *Pengguna & Role*.
   - **Tandai selesai** atau **Abaikan** dengan catatan.
3. Kritik sopan dan pendapat negatif **bukan** pelanggaran. Jangan dihapus.
4. Banding diterima lewat email KAK; keputusan dicatat di log audit.

Moderator juga bisa langsung menghapus pesan dari ruang chat (ikon tempat sampah) dan
menyematkan/mengunci topik forum dari halaman topik.

## Mengaktifkan kanal (Admin IT / Superadmin)
Admin → **Kanal** → **Aktifkan** pada #technology-and-ai, #career-and-growth, #ask-a-mentor,
atau #kolaborasi-proyek saat komunitas mulai ramai. Kanal baru (nama lain) dibuat lewat SQL:
```sql
insert into public.rooms (slug, name, description, access, guest_readable, sort_order)
values ('divisi-akademik', 'divisi-akademik', 'Koordinasi Academic Division', 'pengurus', false, 210);
```

## Memperbarui struktur pengurus & halaman Tentang
Tahap 1: ubah `src/content/kak.ts` lalu push ke GitHub (Netlify deploy otomatis).
Tahap 2: dipindahkan ke CMS di dashboard.

## Kegiatan, program, info beasiswa (Tahap 2)
Admin → **Kegiatan & Sertifikat**, **Program**, **Info beasiswa**. Gambar dokumentasi hanya diunggah
setelah mata dan nama peserta disamarkan (narasumber & moderator boleh terlihat).

## Pengumuman, polling, mentoring (Tahap 3)
- Admin → **Pengumuman**: tampil di beranda dan /komunitas. Bisa disematkan dan diberi tombol tautan.
- Admin → **Polling**: 2–8 pilihan, bisa ditutup kapan saja. Publik hanya melihat jumlah suara.
- Admin → **Mentoring**: ubah status (Baru → Sedang dicarikan → Terhubung → Selesai). Pemohon mendapat
  notifikasi. Kontak pemohon otomatis terhapus saat Selesai/Dibatalkan.

## Sertifikat webinar
1. Admin → **Kegiatan & Sertifikat** → ubah kegiatan → centang **Aktifkan sertifikat**, isi penanda
   tangan (Nama | Jabatan). Opsional: unggah templat lanskap A4 yang sudah berisi tanda tangan (atas izin).
2. Tombol 🏅 di baris kegiatan → isi **kode hadir** (mis. `SKRIPSI6`) dan masa berlaku (jam). Catat kodenya,
   karena kode disimpan teracak dan tidak bisa dilihat lagi.
3. Di akhir acara, moderator menyebutkan kode hadir. Peserta login → buka halaman kegiatan →
   **Ambil Sertifikat** → PDF terunduh. Setiap sertifikat punya nomor unik dan QR ke /sertifikat/NOMOR.
4. Salah ketik nama? Pengurus bisa memperbaikinya lewat SQL Editor (`update public.certificates set
   name_on_cert = '...' where serial = '...'`), lalu peserta mengunduh ulang dari /sertifikat.

## Asisten AI (Tahap 3)
- AI hanya menjawab lewat tombol **Ajukan Pertanyaan**, satu jawaban awal per pertanyaan, di 4 kanal:
  #scholarship-discussion, #academic-support, #technology-and-ai, #career-and-growth.
- Syarat menyala: (1) `AI_ENABLED=true` dan `GEMINI_API_KEY` di Netlify, (2) Admin → **Kanal & AI** →
  **Nyalakan** + kuota harian & jatah per orang, (3) **Nyalakan AI** pada kanal yang diinginkan.
- Biaya Rp0: kunci Gemini dibuat tanpa kartu. Bila kuota habis, AI berhenti sampai besok, tanpa tagihan.
  Jangan pernah menautkan billing ke proyek Google AI Studio.
- Mematikan darurat: Admin → Kanal & AI → **Matikan semua**.

## Log audit (Admin IT / Superadmin)
Admin → **Log audit**: siapa melakukan apa dan kapan (hapus konten, role, penangguhan, keanggotaan).
