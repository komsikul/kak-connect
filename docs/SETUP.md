# Panduan Setup KAK Connect (Tahap 1)

Semua layanan memakai **paket gratis**. Tidak ada langkah yang mengaktifkan billing.
Sesuai kesepakatan: akun dibuat dengan **email Atsu sebagai Owner**, lalu **email KAK
(komunitasakselerasikuliah@gmail.com) diundang sebagai Owner kedua** bila layanan mendukung.

Perkiraan waktu: 45–60 menit. Bisa dicicil.

---

## 1. GitHub

1. Buat organisasi **komsikul** dari akun GitHub Atsu (gratis), atau pakai akun pribadi.
2. Buat repo **kak-connect** (boleh private), lalu push kode ini:
   ```bash
   git remote add origin https://github.com/komsikul/kak-connect.git
   git push -u origin main
   ```
3. Undang email KAK sebagai Owner kedua organisasi (Settings → People).

## 2. Supabase (database, login, realtime, foto profil)

1. Daftar di supabase.com → **New project**. Nama: `kak-connect`. Region: **Southeast Asia (Singapore)**.
   Simpan password database di tempat aman.
2. Undang email KAK: Organization → Team → Invite (Owner).
3. **Jalankan migration** — pilih salah satu:
   - **SQL Editor** (paling mudah dari HP/laptop): buka *SQL Editor → New query*, tempel isi
     `supabase/migrations/20261213000001_init.sql`, **Run**. Lalu ulangi untuk
     `20261213000002_seed_labels.sql`.
   - **Supabase CLI**: `npx supabase init` (sekali), `npx supabase link --project-ref <ref>`, lalu `npx supabase db push`.
4. Ambil kunci: *Project Settings → API Keys*:
   - `Project URL` → `NEXT_PUBLIC_SUPABASE_URL`
   - `Publishable key` → `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   - `Secret key` → `SUPABASE_SECRET_KEY` (**rahasia**, hanya di Netlify, jangan dibagikan)
5. *Authentication → URL Configuration*:
   - Site URL: `https://kak-connect.netlify.app` (sesuaikan nama situs Netlify)
   - Redirect URLs: tambahkan `https://kak-connect.netlify.app/auth/callback` dan
     `http://localhost:3000/auth/callback`
6. Pastikan Realtime aktif untuk tabel `messages` dan `message_reactions`
   (*Database → Publications → supabase_realtime*). Migration sudah menambahkannya.

> Catatan paket gratis: proyek dijeda bila tidak ada aktivitas database selama ~7 hari.
> Supabase mengirim email peringatan lebih dulu; klik **Resume project** dan data tetap utuh.
> Paket gratis tidak punya backup otomatis — lihat bagian 7.

## 3. Login Google

1. Buka console.cloud.google.com → buat project `KAK Connect` (gratis, tidak perlu billing).
2. *APIs & Services → OAuth consent screen*: tipe **External**, nama aplikasi `KAK Connect`,
   email dukungan = email KAK, logo KAK. Scope cukup `email`, `profile`, `openid`.
   Tekan **Publish app** agar tidak terbatas pengguna uji.
3. *Credentials → Create credentials → OAuth client ID → Web application*:
   - Authorized redirect URI: `https://<ref>.supabase.co/auth/v1/callback`
     (salin persis dari Supabase *Authentication → Providers → Google*).
4. Tempel Client ID & Client Secret di Supabase *Authentication → Providers → Google* → Enable.

## 4. Kode OTP email lewat Brevo (SMTP gratis 300 email/hari)

1. Daftar di brevo.com dengan email KAK. Verifikasi pengirim: `komunitasakselerasikuliah@gmail.com`.
2. *SMTP & API → SMTP*: catat server `smtp-relay.brevo.com`, port `587`, login, dan buat SMTP key.
3. Supabase *Authentication → Emails → SMTP Settings* → **Enable custom SMTP**:
   - Sender email: `komunitasakselerasikuliah@gmail.com`, Sender name: `KAK Connect`
   - Host/port/user/password dari Brevo.
4. *Authentication → Emails → Templates → Magic Link*: ganti isinya agar mengirim **kode 6 digit**:
   ```html
   <h2>Kode masuk KAK Connect</h2>
   <p>Kode kamu: <strong style="font-size:24px;letter-spacing:4px">{{ .Token }}</strong></p>
   <p>Berlaku beberapa menit. Abaikan email ini jika kamu tidak meminta kode.</p>
   ```
   Lakukan hal yang sama untuk template **Confirm signup**.
5. *Authentication → Rate Limits*: batas email default 30/jam setelah SMTP sendiri aktif.
   Naikkan sementara saat ada pengumuman besar.

> Email dari layanan pihak ketiga atas nama alamat Gmail kadang masuk Spam. Halaman login sudah
> mengingatkan pengguna mengecek folder Spam. Bila KAK nanti punya domain, ganti pengirim ke
> `no-reply@domain-kak` dan verifikasi domain di Brevo.

## 5. Netlify (hosting HTTPS)

1. Daftar di netlify.com (login dengan GitHub) → **Add new site → Import from Git** → pilih repo.
2. Build command `npm run build` (sudah ada di `netlify.toml`). Nama situs: `kak-connect`.
3. *Site configuration → Environment variables*: isi semua variabel dari `.env.example`.
   `SUPABASE_SECRET_KEY` cukup di sini — tidak pernah masuk ke kode atau browser.
4. Deploy. Setiap push ke `main` akan deploy otomatis.

## 6. Menetapkan superadmin pertama

Role tidak bisa dinaikkan dari aplikasi tanpa superadmin. Lakukan sekali:

1. Login ke situs dengan akun Atsu (Google atau kode email).
2. Supabase *SQL Editor*:
   ```sql
   insert into public.role_assignments (user_id, role, note)
   select id, 'superadmin', 'Superadmin pertama — IT Director (mandat pengurus)'
   from auth.users where email = 'EMAIL_ATSU@gmail.com';

   insert into public.role_assignments (user_id, role, note)
   select id, r::public.app_role, 'Setup awal'
   from auth.users, unnest(array['pengurus','moderator','admin_it']) r
   where email = 'EMAIL_ATSU@gmail.com';
   ```
3. Muat ulang situs → menu **Admin** muncul. Role berikutnya ditetapkan dari dashboard.

## 7. Backup mingguan (paket gratis)

```bash
# butuh Supabase CLI & password database
npx supabase db dump --db-url "postgresql://postgres:[PASSWORD]@db.<ref>.supabase.co:5432/postgres" -f backup-$(date +%F).sql --data-only
```
Simpan file di Google Drive KAK. Jangan simpan di repo publik.

## 8. Menjalankan di komputer sendiri

```bash
npm install
cp .env.example .env.local   # isi kunci Supabase
npm run dev                  # http://localhost:3000
npm test                     # unit test
```
Tes keamanan database butuh PostgreSQL 16 lokal (mis. Docker):
```bash
docker run -d -p 5432:5432 -e POSTGRES_PASSWORD=postgres postgres:16 -c wal_level=logical
TEST_PG_ADMIN_URL=postgres://postgres:postgres@localhost:5432/postgres npm run test:db
```
