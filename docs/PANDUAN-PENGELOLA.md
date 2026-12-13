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

## Informasi beasiswa, event, mentor
Belum tersedia (Tahap 2). Jangan memasukkan info beasiswa ke chat sebagai pengumuman resmi tanpa
sumber dan tanggal cek.

## Kuota AI
AI belum dibangun (Tahap 3). Pengaturannya tersimpan di `app_settings` dengan `enabled: false`,
`daily_quota: 0`, `max_cost_idr: 0`. Tidak ada biaya yang bisa timbul.

## Log audit (Admin IT / Superadmin)
Admin → **Log audit**: siapa melakukan apa dan kapan (hapus konten, role, penangguhan, keanggotaan).
