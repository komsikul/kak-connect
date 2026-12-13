# KAK Connect

Rumah digital **Komunitas Akselerasi Kuliah (KAK)** — *Belajar, Bertumbuh, Lulus.*
Live chat + forum akademik lintas kampus, gratis untuk mahasiswa.

**Status: Tahap 1 (MVP)** — halaman publik, login Google + kode email, profil & avatar,
role & keanggotaan resmi, chat realtime (publik / anggota / pengurus), forum, moderasi dasar,
dashboard pengurus.

## Teknologi
Next.js 16 (App Router) · TypeScript · Tailwind CSS 4 · Supabase (Auth, PostgreSQL + RLS, Realtime, Storage) · Netlify · Brevo SMTP

## Mulai cepat
```bash
npm install
cp .env.example .env.local   # isi kunci Supabase
npm run dev
```
Tanpa kunci Supabase, halaman publik tetap tampil dan fitur lain menampilkan status
“belum dikonfigurasi” (tanpa data palsu).

## Dokumentasi
- [docs/SETUP.md](docs/SETUP.md) — Supabase, Google OAuth, Brevo OTP, Netlify, superadmin pertama, backup
- [docs/ARSITEKTUR.md](docs/ARSITEKTUR.md) — keputusan, sitemap, matriks peran, skema, model ancaman, risiko
- [docs/PANDUAN-PENGELOLA.md](docs/PANDUAN-PENGELOLA.md) — keanggotaan, role, moderasi, kanal
- [docs/CHECKLIST-UJI.md](docs/CHECKLIST-UJI.md) — tes otomatis & uji manual dua perangkat

## Perintah
| Perintah | Fungsi |
|---|---|
| `npm run dev` | Server pengembangan |
| `npm run build` | Build produksi |
| `npm test` | Unit test |
| `npm run test:db` | Tes keamanan database (butuh `TEST_PG_ADMIN_URL`) |
| `npm run lint` | ESLint |

## Struktur folder
```
src/app/            Halaman (beranda, tentang, struktur, chat, forum, masuk, profil, admin, …)
src/components/     Komponen bersama (header, avatar, toast, AuthProvider, …)
src/content/kak.ts  Konten resmi KAK (visi, misi, sejarah, struktur)
src/lib/            Klien Supabase, utilitas, tipe
src/proxy.ts        Penyegar sesi (bukan kontrol akses)
supabase/migrations Skema, RLS, fungsi RPC, seed kanal & kategori
tests/              Unit test & tes RLS
```

## Prinsip yang tidak boleh dilanggar
- Tidak ada unggah/pemeriksaan dokumen beasiswa di mana pun.
- Otorisasi di database (RLS), bukan sekadar disembunyikan di tampilan.
- Tidak ada data, testimoni, rating, atau statistik karangan.
- AI default mati, tanpa biaya otomatis (Tahap 3).

Dikelola Divisi IT KAK. Kontak: komunitasakselerasikuliah@gmail.com · Instagram [@komsikul](https://www.instagram.com/komsikul)
