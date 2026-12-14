-- =====================================================================
-- KAK Connect — Tahap 2: Arsip Kegiatan, Program, Info Beasiswa
-- Jalankan SETELAH 20261213000001_init.sql dan 20261213000002_seed_labels.sql.
-- Aman dijalankan sekali di SQL Editor Supabase.
-- =====================================================================

-- Tingkat bukti kegiatan (disepakati sejak Tahap 0)
do $$ begin
  create type public.evidence_level as enum ('terdokumentasi', 'jejak_publikasi', 'belum_terdokumentasi');
exception when duplicate_object then null; end $$;

do $$ begin
  create type public.program_status as enum ('aktif', 'direncanakan', 'selesai');
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------------
-- Arsip kegiatan (webinar, meeting, dll.)
-- ---------------------------------------------------------------------
create table if not exists public.events (
  id            uuid primary key default gen_random_uuid(),
  slug          text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 80),
  kind          text not null default 'webinar' check (kind in ('webinar', 'meeting', 'bootcamp', 'kelas', 'lainnya')),
  number        int check (number is null or number between 1 and 999),
  title         text not null check (char_length(title) between 3 and 160),
  subtitle      text check (subtitle is null or char_length(subtitle) <= 200),
  event_date    date not null,
  time_label    text check (time_label is null or char_length(time_label) <= 40),
  mode          text not null default 'online' check (mode in ('online', 'offline', 'hybrid')),
  description   text check (description is null or char_length(description) <= 4000),
  -- [{ "name": "...", "role": "Narasumber|Moderator|Pengisi acara", "affiliation": "..." }]
  speakers      jsonb not null default '[]'::jsonb check (jsonb_typeof(speakers) = 'array'),
  evidence      public.evidence_level not null default 'belum_terdokumentasi',
  flyer_url     text check (flyer_url is null or char_length(flyer_url) <= 500),
  -- ["url", ...] — tangkapan layar/foto yang SUDAH disamarkan untuk peserta
  gallery       jsonb not null default '[]'::jsonb check (jsonb_typeof(gallery) = 'array'),
  evidence_note text check (evidence_note is null or char_length(evidence_note) <= 300),
  is_published  boolean not null default true,
  created_by    uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists events_date_idx on public.events (event_date desc);

-- ---------------------------------------------------------------------
-- Program KAK
-- ---------------------------------------------------------------------
create table if not exists public.programs (
  id           uuid primary key default gen_random_uuid(),
  slug         text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 80),
  name         text not null check (char_length(name) between 3 and 120),
  summary      text not null check (char_length(summary) between 3 and 400),
  category     text not null default 'akademik' check (category in ('akademik', 'mentoring', 'informasi', 'pengembangan', 'kewirausahaan')),
  status       public.program_status not null default 'aktif',
  status_note  text check (status_note is null or char_length(status_note) <= 200),
  sort_order   int not null default 100,
  is_published boolean not null default true,
  created_by   uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Papan info beasiswa (info publik saja — TANPA unggah dokumen pendaftar)
-- ---------------------------------------------------------------------
create table if not exists public.scholarships (
  id            uuid primary key default gen_random_uuid(),
  title         text not null check (char_length(title) between 3 and 200),
  provider      text not null check (char_length(provider) between 2 and 200),
  levels        text check (levels is null or char_length(levels) <= 80),
  funding       text check (funding is null or char_length(funding) <= 80),
  open_date     date,
  deadline      date,
  official_url  text check (official_url is null or (official_url ~ '^https?://' and char_length(official_url) <= 500)),
  summary       text check (summary is null or char_length(summary) <= 2000),
  poster_url    text check (poster_url is null or char_length(poster_url) <= 500),
  is_published  boolean not null default true,
  created_by    uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  check (open_date is null or deadline is null or open_date <= deadline)
);
create index if not exists scholarships_deadline_idx on public.scholarships (deadline desc nulls last);

-- updated_at otomatis
create or replace function public.touch_updated_at() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;

drop trigger if exists events_touch on public.events;
create trigger events_touch before update on public.events for each row execute function public.touch_updated_at();
drop trigger if exists programs_touch on public.programs;
create trigger programs_touch before update on public.programs for each row execute function public.touch_updated_at();
drop trigger if exists scholarships_touch on public.scholarships;
create trigger scholarships_touch before update on public.scholarships for each row execute function public.touch_updated_at();

-- Jejak audit untuk perubahan konten oleh pengurus
create or replace function public.audit_content_change() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public.write_audit(lower(tg_op) || '_' || tg_table_name, tg_table_name,
    coalesce(new.id, old.id)::text,
    jsonb_build_object('title', coalesce(to_jsonb(new) ->> 'title', to_jsonb(new) ->> 'name', to_jsonb(old) ->> 'title', to_jsonb(old) ->> 'name')));
  return coalesce(new, old);
end $$;

drop trigger if exists events_audit on public.events;
create trigger events_audit after insert or update or delete on public.events for each row execute function public.audit_content_change();
drop trigger if exists programs_audit on public.programs;
create trigger programs_audit after insert or update or delete on public.programs for each row execute function public.audit_content_change();
drop trigger if exists scholarships_audit on public.scholarships;
create trigger scholarships_audit after insert or update or delete on public.scholarships for each row execute function public.audit_content_change();

-- ---------------------------------------------------------------------
-- Hak akses: publik hanya membaca yang dipublikasikan; pengurus mengelola
-- ---------------------------------------------------------------------
alter table public.events enable row level security;
alter table public.programs enable row level security;
alter table public.scholarships enable row level security;

revoke all on public.events, public.programs, public.scholarships from anon, authenticated;
grant select on public.events, public.programs, public.scholarships to anon, authenticated;
grant insert, update, delete on public.events, public.programs, public.scholarships to authenticated;

drop policy if exists events_read on public.events;
create policy events_read on public.events for select using (is_published or public.is_pengurus_level());
drop policy if exists events_write on public.events;
create policy events_write on public.events for all to authenticated
  using (public.is_pengurus_level() and public.is_active_user())
  with check (public.is_pengurus_level() and public.is_active_user());

drop policy if exists programs_read on public.programs;
create policy programs_read on public.programs for select using (is_published or public.is_pengurus_level());
drop policy if exists programs_write on public.programs;
create policy programs_write on public.programs for all to authenticated
  using (public.is_pengurus_level() and public.is_active_user())
  with check (public.is_pengurus_level() and public.is_active_user());

drop policy if exists scholarships_read on public.scholarships;
create policy scholarships_read on public.scholarships for select using (is_published or public.is_pengurus_level());
drop policy if exists scholarships_write on public.scholarships;
create policy scholarships_write on public.scholarships for all to authenticated
  using (public.is_pengurus_level() and public.is_active_user())
  with check (public.is_pengurus_level() and public.is_active_user());

-- ---------------------------------------------------------------------
-- Storage: bucket "media" untuk flyer/poster/dokumentasi (publik dibaca,
-- hanya pengurus yang mengunggah). Maks 2 MB, gambar saja.
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('media', 'media', true, 2097152, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;

drop policy if exists media_insert_pengurus on storage.objects;
create policy media_insert_pengurus on storage.objects for insert to authenticated
  with check (bucket_id = 'media' and public.is_pengurus_level());
drop policy if exists media_update_pengurus on storage.objects;
create policy media_update_pengurus on storage.objects for update to authenticated
  using (bucket_id = 'media' and public.is_pengurus_level());
drop policy if exists media_delete_pengurus on storage.objects;
create policy media_delete_pengurus on storage.objects for delete to authenticated
  using (bucket_id = 'media' and public.is_pengurus_level());

-- =====================================================================
-- DATA AWAL (dari flyer & dokumen resmi KAK di Google Drive)
-- =====================================================================
insert into public.events (slug, kind, number, title, subtitle, event_date, time_label, mode, speakers, evidence, flyer_url, gallery, evidence_note)
values
('webinar-1-beyond-limits', 'webinar', 1,
 'Beyond Limits', 'Mengubah Mimpi Menjadi Realita dengan Beasiswa',
 '2026-04-05', '19.40–22.00', 'online',
 '[{"name":"M. Alif R. S.","role":"Pengisi acara"},{"name":"Iswandi Banna","role":"Pengisi acara"},{"name":"A. Hafidz D.","role":"Pengisi acara"}]',
 'terdokumentasi', '/kegiatan/webinar-1/flyer.webp',
 '["/kegiatan/webinar-1/dok-1.webp"]',
 'Flyer resmi dan tangkapan layar Zoom (mata & nama peserta disamarkan).'),
('webinar-2-glow-up-and-graduate', 'webinar', 2,
 'Glow Up and Graduate', 'Rahasia Tetap Fit dan Waras sampai Pakai Toga',
 '2026-04-26', 'Mulai 19.40', 'online',
 '[{"name":"Dr. dr. Nurbaiti, MKM.","role":"Narasumber","affiliation":"Dosen Politeknik Kesehatan Jakarta II, Kemenkes RI"},{"name":"Dede Diansyah, S.Sos.","role":"Narasumber","affiliation":"Founder @sharing_psikologi.id"},{"name":"Muhammad Rais F., S.Ked.","role":"Narasumber","affiliation":"Mahasiswa Fakultas Kedokteran Universitas Airlangga"}]',
 'terdokumentasi', '/kegiatan/webinar-2/flyer.webp',
 '["/kegiatan/webinar-2/dok-1.webp","/kegiatan/webinar-2/dok-2.webp"]',
 'Flyer resmi dan tangkapan layar Zoom (mata & nama peserta disamarkan).'),
('webinar-3-smart-way-to-scopus-sinta', 'webinar', 3,
 'Smart Way to Scopus & SINTA', 'Rahasia Menulis Artikel Ilmiah yang Smooth & No Drama',
 '2026-05-17', 'Mulai 19.40', 'online',
 '[{"name":"M. Hilali Basya, Ph.D.","role":"Narasumber","affiliation":"Alumni University of Leeds"},{"name":"Insyira Wardani","role":"Moderator","affiliation":"Mahasiswa Universitas Darunnajah"}]',
 'terdokumentasi', '/kegiatan/webinar-3/flyer.webp',
 '["/kegiatan/webinar-3/dok-1.webp","/kegiatan/webinar-3/dok-2.webp"]',
 'Flyer resmi dan tangkapan layar Zoom (mata & nama peserta disamarkan).'),
('webinar-4-from-draft-to-submit', 'webinar', 4,
 'From Draft to Submit', 'Tutorial Menulis & Publikasi Artikel Ilmiah Assisted by AI',
 '2026-06-07', '19.40–22.00', 'online',
 '[{"name":"Miftah Hur Rahman Zh, M.Pd.","role":"Narasumber","affiliation":"Wisudawan Magister Terbaik Fakultas Ilmu Pendidikan UM 2025"},{"name":"Ateng Sulaeman","role":"Moderator","affiliation":"Mahasiswa FST Universitas Darunnajah"}]',
 'terdokumentasi', '/kegiatan/webinar-4/flyer.webp',
 '["/kegiatan/webinar-4/dok-1.webp","/kegiatan/webinar-4/dok-2.webp"]',
 'Flyer resmi, tangkapan layar Zoom, foto, dan rekaman tersimpan di arsip KAK.'),
('webinar-5-skripsi-is-easy', 'webinar', 5,
 'Skripsi Is Easy?', 'Kupas Strategi Selesaikan Bab 1–5',
 '2026-07-26', 'Mulai 19.40', 'online',
 '[{"name":"Dr. Ira Mirawati, M.Si.","role":"Narasumber","affiliation":"Dosen Universitas Padjadjaran"},{"name":"Annisa Maulidatul Jannah, S.A.B.","role":"Moderator","affiliation":"Mentor KAK"}]',
 'terdokumentasi', '/kegiatan/webinar-5/flyer.webp',
 '["/kegiatan/webinar-5/dok-1.webp","/kegiatan/webinar-5/dok-2.webp"]',
 'Flyer resmi dan tangkapan layar Zoom (mata & nama peserta disamarkan).')
on conflict (slug) do nothing;

insert into public.programs (slug, name, summary, category, status, status_note, sort_order) values
('webinar-rutin', 'Webinar rutin', 'Webinar daring gratis seputar beasiswa, kesehatan mental, penulisan ilmiah, dan strategi menyelesaikan skripsi bersama narasumber dari berbagai kampus.', 'akademik', 'aktif', null, 10),
('mentoring-spesialis', 'Mentoring spesialis', 'Pendampingan bersama mentor sesuai kebutuhan: strategi perkuliahan, penulisan, magang, mahasiswa rantau, dunia kerja, dan metodologi kuantitatif.', 'mentoring', 'aktif', null, 20),
('info-beasiswa', 'Info beasiswa & studi lanjut', 'Informasi beasiswa dalam dan luar negeri yang dikurasi pengurus, lengkap dengan tenggat dan tautan resmi.', 'informasi', 'aktif', null, 30),
('info-magang-kkn', 'Info magang, KKN & edu fair', 'Kabar peluang magang, informasi KKN, dan pameran pendidikan yang relevan untuk mahasiswa.', 'informasi', 'aktif', null, 40),
('konsultasi-studi-lanjut', 'Konsultasi studi lanjut', 'Sesi konsultasi persiapan studi lanjut dan beasiswa bersama mentor KAK.', 'mentoring', 'aktif', null, 50),
('bootcamp-kualitatif', 'Bootcamp penelitian kualitatif', 'Pelatihan intensif metodologi penelitian kualitatif untuk mendukung penyelesaian tugas akhir.', 'akademik', 'direncanakan', 'Jadwal dan ketentuan biaya diumumkan kemudian.', 60),
('kelas-bahasa', 'Kelas bahasa', 'Akses kelas bahasa Jepang, Arab, Mandarin, dan Inggris melalui mitra relasi KAK.', 'pengembangan', 'direncanakan', 'Melalui mitra relasi KAK.', 70),
('kewirausahaan', 'Program kewirausahaan', 'Pengembangan usaha komunitas dan kesempatan belajar wirausaha bagi mahasiswa.', 'kewirausahaan', 'direncanakan', null, 80)
on conflict (slug) do nothing;

insert into public.scholarships (title, provider, levels, funding, open_date, deadline, official_url, summary)
select 'SEAOHUN 2026 Fellowship: ASEAN One Health Climate Fellowship Programme',
       'Southeast Asia One Health University Network (SEAOHUN)',
       'D4, S1, S2, S3', 'Fully funded (pelatihan/studi singkat)',
       '2026-08-20', '2026-09-20', 'https://www.seaohun.org/fellowship',
       'Program pertukaran rekan sejawat bagi profesional awal hingga menengah di bidang One Health dan perubahan iklim. Benefit: bebas biaya program, tiket pulang-pergi, biaya onboarding, mentoring, dan jejaring regional. Bidang relevan antara lain kesehatan lingkungan, kesehatan masyarakat, epidemiologi, kedokteran hewan, dan perubahan iklim.'
where not exists (select 1 from public.scholarships where title like 'SEAOHUN 2026 Fellowship%');
