# Arsitektur KAK Connect

## Ringkasan produk
Rumah digital Komunitas Akselerasi Kuliah: **live chat + forum akademik** yang saling terhubung,
gratis untuk mahasiswa. Manusia (pengurus & mentor) penggerak utama; AI hanya pendamping
(Tahap 3, default mati). KAK menyebarkan informasi beasiswa, **bukan** penyelenggara seleksi
dan **tidak pernah** menerima berkas pendaftar.

## Keputusan yang disepakati (diskusi 13 Des 2026)
| Topik | Keputusan |
|---|---|
| Konten | Dokumen struktur terbaru, nama versi singkat, **rekening tidak dipajang**, logo di wadah terang, IG @komsikul |
| AI (Tahap 3) | Hanya via tombol **"Ajukan Pertanyaan"**; aktif di #scholarship-discussion, #academic-support, #technology-and-ai, #career-and-growth; mati di #general-chat & #ask-a-mentor; default mati; persetujuan 18+; filter data pribadi; hanya teks pertanyaan dikirim |
| Login | Google + **OTP 6 digit** via Brevo SMTP (pengirim email KAK) |
| Infrastruktur | Supabase + Netlify; **Atsu Owner, email KAK Owner kedua**; catatan serah-terima di notulen |
| Peluncuran | Bertahap: 3 kanal publik aktif dulu; arsip Events dengan 3 tingkat bukti (Tahap 2) |
| Kode | Repo GitHub milik Atsu (organisasi komsikul) |
| Keanggotaan | Permohonan di situs → pengurus cek grup WA → disetujui; **tanpa NIM** |
| Mentoring | Situs tidak menyimpan NIM; verifikasi PDDIKTI (bila perlu) di luar situs |

## Sitemap
```
/                 Beranda (publik)
/tentang          Visi, misi, filosofi, sejarah, kontak
/struktur         Struktur pengurus Periode 1
/chat             Daftar kanal (tamu bisa baca kanal publik)
/chat/[slug]      Ruang chat realtime
/forum            Daftar topik + kategori + pencarian
/forum/t/[id]     Topik & balasan bertingkat
/forum/baru       Buat topik (login)
/masuk            Login Google / kode email + panduan browser Instagram
/profil           Profil, avatar, visibilitas, keluar, hapus akun
/keanggotaan      Ajukan keanggotaan resmi
/admin            Laporan, keanggotaan, role, kanal, audit
/aturan, /privasi Aturan komunitas & kebijakan privasi
Tahap 2: /beasiswa, /acara, /mentoring, /pustaka · Tahap 3: /ulasan, /dampak
```

## Matriks peran dan izin (ditegakkan di database)
| Aksi | Tamu | Terdaftar | Anggota | Mentor | Moderator | Pengurus | Admin IT | Superadmin |
|---|---|---|---|---|---|---|---|---|
| Baca kanal publik & forum | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Tulis chat publik, topik, balasan, reaksi, laporan | – | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |
| Ruang anggota (#member-lounge) | – | – | ✅ | ✅ | ✅ | ✅ | ❌¹ | ✅ |
| Ruang pengurus (#koordinasi-pengurus) | – | – | – | – | – | ✅ | ❌¹ | ✅ |
| Hapus konten orang lain, tangguhkan, kunci/sematkan, tangani laporan | – | – | – | – | ✅ | – | – | ✅ |
| Setujui keanggotaan / beri-cabut role Anggota | – | – | – | – | – | ✅ | – | ✅ |
| Aktif/nonaktifkan kanal, lihat log audit | – | – | – | – | – | – | ✅ | ✅ |
| Tetapkan role mentor/moderator/pengurus/admin/superadmin | – | – | – | – | – | – | – | ✅ |

¹ Admin IT sengaja **tidak** otomatis bisa membaca ruang privat. Satu orang boleh punya beberapa role.

## Arsitektur & alur data
```
Browser (Next.js, React)  ──HTTPS──▶  Supabase
  • Halaman publik (SSR)               • Auth (Google OAuth, OTP email via Brevo SMTP)
  • Chat (client + Realtime WS) ◀──────• Realtime: postgres_changes, disaring RLS
  • Forum (SSR + aksi client)          • PostgreSQL: RLS di semua tabel, fungsi RPC
                                       • Storage: bucket avatars saja (maks 1 MB)
Netlify (server Next.js)
  • /auth/callback  tukar kode OAuth → sesi cookie
  • /api/akun/hapus  pemakai SUPABASE_SECRET_KEY (hapus akun)
  • /api/ai/jawab    pemakai SUPABASE_SECRET_KEY + GEMINI_API_KEY (satu jawaban awal AI)
  • proxy.ts  memperbarui sesi (bukan kontrol akses)
```
- **Kunci publik** aman di browser karena semua tabel dilindungi RLS; hak default Supabase
  dicabut lalu diberikan per kolom (mis. pengguna hanya bisa mengubah `display_name`, `bio`,
  bukan `is_suspended`).
- **Role** hanya dari tabel `role_assignments`, diubah lewat fungsi `assign_role`/`revoke_role`/
  `decide_membership` yang memeriksa izin dan menulis `audit_logs`. Metadata Google hanya untuk
  nama & avatar awal.

## Skema (Tahap 1)
```
auth.users 1─1 profiles ─┬─< role_assignments
                         ├─< membership_requests
                         ├─< messages >── rooms        messages ─< message_reactions
                         ├─< forum_topics >── forum_categories (parent_id → subkategori)
                         │       └─< forum_replies (parent_reply_id → bertingkat)
                         ├─< moderation_reports (target: message/topic/reply/profile)
                         └─< audit_logs (actor)
app_settings (kunci 'ai' = mati, kuota 0, biaya maks Rp0)
view profile_public: nama + avatar; bio hanya bila profil publik
```
Tabel Tahap 2–3 (`scholarships`, `events`, `mentors`, `ai_reply_jobs`, `reviews`, dst.)
ditambahkan lewat migration baru tanpa mengubah tabel inti. **Tidak ada tabel/bucket untuk
dokumen beasiswa.**

## Model ancaman & mitigasi
| Ancaman | Mitigasi |
|---|---|
| Pengguna membaca kanal pengurus lewat URL/API langsung | RLS `can_read_room()` pada `messages`, `rooms`, `message_reactions`; diuji otomatis |
| Menaikkan role sendiri | Tidak ada hak INSERT/UPDATE ke `role_assignments`; hanya RPC dengan cek superadmin |
| Memalsukan pengirim pesan | Kolom `user_id` tidak bisa diisi; trigger memaksa `auth.uid()` |
| Spam/banjir pesan | Trigger rate limit (8 pesan/30 dtk, duplikat 15 dtk; forum 15 tulisan/10 mnt) + rate limit OTP Supabase |
| XSS | Semua teks dirender React (escape otomatis), tanpa HTML mentah; tautan `rel=noopener nofollow ugc` |
| Open redirect setelah login | `safeNext()` hanya menerima path internal; diuji |
| Bocor data via event realtime DELETE | Reaksi memakai id acak sebagai PK; pesan tidak pernah dihapus keras |
| CSRF hapus akun | Cek header Origin; sesi cookie SameSite dari Supabase |
| Kebocoran kunci rahasia | Hanya env server Netlify; `server-only` mencegah impor dari klien |
| Data sensitif di ruang publik | Peringatan otomatis (NIK, HP, password) + aturan komunitas + laporan |
| Penyalahgunaan moderator | Setiap hapus/tangguh/role tercatat di `audit_logs` |

## Urutan implementasi
1. **Tahap 1 (selesai di repo ini):** halaman publik, login, profil, role & keanggotaan, chat realtime 3 jenis ruang, forum, moderasi dasar, dashboard, tes.
2. **Tahap 2:** CMS konten (struktur, tentang), Scholarship Hub terverifikasi, Events + arsip 3 tingkat bukti, Mentoring, Knowledge Library.
3. **Tahap 3 (selesai 14 Des 2026):** AI satu-jawaban-awal (tombol "Ajukan Pertanyaan", `messages.ai_state`, indeks unik `ai_answer_for`, kuota Rp0, jalur server `/api/ai/jawab` + fungsi khusus service_role), notifikasi di situs, pengumuman, RSVP kegiatan, permintaan mentoring, polling, sertifikat PDF dengan kode hadir + QR verifikasi. Belum: ulasan & rating, dashboard dampak, PWA.

## Risiko utama
- **Komunitas sedang vakum** → kanal sepi. Mitigasi: peluncuran 3 kanal, dorong lewat IG & grup WA.
- **Proyek Supabase gratis dijeda** bila 7 hari tanpa aktivitas → pantau email peringatan.
- **Email OTP masuk Spam** (pengirim Gmail via Brevo) → domain sendiri bila ada dana.
- **Satu pengelola teknis** → Owner kedua email KAK + catatan serah-terima.
- **Ketentuan free tier berubah** (Supabase, Brevo, Netlify, Gemini) → cek ulang sebelum Tahap 3.
