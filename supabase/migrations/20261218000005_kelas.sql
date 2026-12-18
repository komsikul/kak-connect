-- =====================================================================
-- KAK Connect — Fitur KELAS (program belajar berseri, mis. KKN 12 pertemuan)
-- Jalankan SETELAH migration Tahap 1–3.
--
--   • Kelas → pertemuan → materi (PDF/modul/templat, hanya peserta terdaftar yang bisa unduh)
--   • Kehadiran pakai kode hadir per pertemuan + hadir susulan oleh pengurus
--   • Rating ⭐ & komentar berantai per pertemuan dan akhir kelas (publik melihat, peserta menulis)
--   • Kata kasar otomatis disamarkan; komentar/karya bisa dilaporkan & disembunyikan moderator
--   • Galeri karya peserta (publik melihat)
--   • Laporan per pertemuan & keseluruhan (peserta terdaftar bisa cetak/unduh PDF, ada kode verifikasi)
--   • Sertifikat kelas: wajib hadir di semua pertemuan (termasuk susulan); nama = nama akun
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. TABEL
-- ---------------------------------------------------------------------
create table if not exists public.classes (
  id                uuid primary key default gen_random_uuid(),
  slug              text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and char_length(slug) <= 80),
  title             text not null check (char_length(btrim(title)) between 3 and 160),
  subtitle          text check (subtitle is null or char_length(subtitle) <= 200),
  description       text check (description is null or char_length(description) <= 4000),
  organizer         text check (organizer is null or char_length(organizer) <= 160),
  location          text check (location is null or char_length(location) <= 160),
  start_date        date,
  end_date          date,
  cover_url         text,
  enrollment_open   boolean not null default true,
  cert_enabled      boolean not null default true,
  cert_signers      jsonb not null default '[]'::jsonb check (jsonb_typeof(cert_signers) = 'array' and jsonb_array_length(cert_signers) <= 3),
  cert_template_url text,
  report_code       text not null unique default upper(left(replace(gen_random_uuid()::text, '-', ''), 10)),
  is_published      boolean not null default true,
  created_by        uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),
  check (end_date is null or start_date is null or end_date >= start_date)
);

-- Kode bergabung kelas (hash, tidak bisa dibaca publik)
create table if not exists public.class_join_codes (
  class_id   uuid primary key references public.classes (id) on delete cascade,
  code_hash  text not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.class_sessions (
  id           uuid primary key default gen_random_uuid(),
  class_id     uuid not null references public.classes (id) on delete cascade,
  number       int not null check (number between 1 and 100),
  title        text not null check (char_length(btrim(title)) between 3 and 160),
  session_date date,
  time_label   text check (time_label is null or char_length(time_label) <= 60),
  summary      text check (summary is null or char_length(summary) <= 2000),   -- publik
  report       text check (report is null or char_length(report) <= 8000),    -- laporan lengkap (peserta)
  photos       jsonb not null default '[]'::jsonb check (jsonb_typeof(photos) = 'array' and jsonb_array_length(photos) <= 20),
  report_code  text not null unique default upper(left(replace(gen_random_uuid()::text, '-', ''), 10)),
  is_published boolean not null default true,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  unique (class_id, number)
);
create index if not exists class_sessions_class_idx on public.class_sessions (class_id, number);

create table if not exists public.class_session_codes (
  session_id  uuid primary key references public.class_sessions (id) on delete cascade,
  code_hash   text not null,
  valid_until timestamptz not null,
  updated_at  timestamptz not null default now()
);

create table if not exists public.class_materials (
  id         uuid primary key default gen_random_uuid(),
  class_id   uuid not null references public.classes (id) on delete cascade,
  session_id uuid references public.class_sessions (id) on delete cascade,
  title      text not null check (char_length(btrim(title)) between 2 and 160),
  kind       text not null default 'materi' check (kind in ('materi', 'modul', 'templat', 'lainnya')),
  file_path  text not null,
  file_name  text not null check (char_length(file_name) <= 200),
  file_size  int check (file_size is null or file_size between 0 and 10485760),
  created_at timestamptz not null default now()
);
create index if not exists class_materials_class_idx on public.class_materials (class_id, session_id);

create table if not exists public.class_enrollments (
  class_id    uuid not null references public.classes (id) on delete cascade,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  enrolled_at timestamptz not null default now(),
  primary key (class_id, user_id)
);

create table if not exists public.class_attendance (
  session_id uuid not null references public.class_sessions (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  kind       text not null default 'hadir' check (kind in ('hadir', 'susulan')),
  marked_by  uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (session_id, user_id)
);

create table if not exists public.class_comments (
  id         uuid primary key default gen_random_uuid(),
  class_id   uuid not null references public.classes (id) on delete cascade,
  session_id uuid references public.class_sessions (id) on delete cascade,  -- null = ulasan akhir kelas
  parent_id  uuid references public.class_comments (id) on delete cascade,  -- balasan berantai
  user_id    uuid references public.profiles (id) on delete set null default auth.uid(),
  stars      int check (stars is null or stars between 1 and 5),
  body       text not null check (char_length(btrim(body)) between 1 and 2000),
  is_hidden  boolean not null default false,
  hidden_by  uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  edited_at  timestamptz,
  check ((parent_id is null and stars is not null) or (parent_id is not null and stars is null))
);
create index if not exists class_comments_target_idx on public.class_comments (class_id, session_id, created_at);
-- Satu ulasan utama per orang per pertemuan, dan satu ulasan akhir per orang per kelas.
create unique index if not exists class_comments_one_session_review on public.class_comments (session_id, user_id)
  where parent_id is null and session_id is not null;
create unique index if not exists class_comments_one_final_review on public.class_comments (class_id, user_id)
  where parent_id is null and session_id is null;

create table if not exists public.class_works (
  id          uuid primary key default gen_random_uuid(),
  class_id    uuid not null references public.classes (id) on delete cascade,
  user_id     uuid references public.profiles (id) on delete set null default auth.uid(),
  title       text not null check (char_length(btrim(title)) between 3 and 120),
  description text check (description is null or char_length(description) <= 1000),
  image_url   text,
  link_url    text check (link_url is null or link_url ~ '^https?://'),
  is_hidden   boolean not null default false,
  created_at  timestamptz not null default now()
);
create index if not exists class_works_class_idx on public.class_works (class_id, created_at desc);

-- Sertifikat: tabel certificates dipakai bersama (kegiatan ATAU kelas)
alter table public.certificates alter column event_id drop not null;
alter table public.certificates add column if not exists class_id uuid references public.classes (id) on delete restrict;
do $$ begin
  alter table public.certificates add constraint certificates_one_source check ((event_id is null) <> (class_id is null));
exception when duplicate_object then null; end $$;
create unique index if not exists certificates_class_user on public.certificates (class_id, user_id) where class_id is not null;

-- Laporan bisa dilaporkan: tambah jenis target moderasi
alter table public.moderation_reports drop constraint if exists moderation_reports_target_type_check;
alter table public.moderation_reports add constraint moderation_reports_target_type_check
  check (target_type in ('message', 'forum_topic', 'forum_reply', 'profile', 'class_comment', 'class_work'));

-- ---------------------------------------------------------------------
-- 2. FUNGSI BANTU
-- ---------------------------------------------------------------------
create or replace function public.is_class_member(p_class uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.class_enrollments where class_id = p_class and user_id = auth.uid());
$$;

create or replace function public.can_view_class_private(p_class uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select public.is_pengurus_level() or public.is_class_member(p_class);
$$;

-- Menyamarkan kata kasar (bahasa Indonesia, daerah umum, dan Inggris) menjadi bintang.
create or replace function public.mask_profanity(p_text text) returns text
language plpgsql immutable as $$
declare
  w text; t text := p_text;
  words text[] := array[
    'anjing','anjir','anjrit','anjg','njing','bangsat','bngst','babi','bajingan','brengsek','kampret','keparat',
    'goblok','goblog','gblk','tolol','tlol','idiot','dongo','bego','sialan','setan','iblis',
    'kontol','kntl','memek','mmk','ngentot','ngewe','entot','jembut','pepek','peler','titit',
    'tai','taik','asu','jancok','jancuk','cuk','dancok','pantek','puki','pukimak','kimak','lonte','pelacur','perek',
    'fuck','fucking','shit','bitch','bastard','asshole','dick','pussy','motherfucker'
  ];
begin
  if t is null then return null; end if;
  foreach w in array words loop
    t := regexp_replace(t, '\m' || w || '\M', repeat('*', char_length(w)), 'gi');
  end loop;
  return t;
end $$;

create or replace function public.class_hash(p_code text) returns text
language sql immutable as $$
  select encode(sha256(convert_to('kak-kelas:' || upper(btrim(p_code)), 'UTF8')), 'hex')
$$;

-- ---------------------------------------------------------------------
-- 3. TRIGGER
-- ---------------------------------------------------------------------
drop trigger if exists classes_touch on public.classes;
create trigger classes_touch before update on public.classes for each row execute function public.touch_updated_at();
drop trigger if exists class_sessions_touch on public.class_sessions;
create trigger class_sessions_touch before update on public.class_sessions for each row execute function public.touch_updated_at();
drop trigger if exists classes_audit on public.classes;
create trigger classes_audit after insert or update or delete on public.classes for each row execute function public.audit_content_change();
drop trigger if exists class_sessions_audit on public.class_sessions;
create trigger class_sessions_audit after insert or update or delete on public.class_sessions for each row execute function public.audit_content_change();

create or replace function public.class_comments_before_write() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_parent public.class_comments;
begin
  if tg_op = 'INSERT' then
    new.user_id := auth.uid();
    new.created_at := now();
    new.is_hidden := false; new.hidden_by := null; new.edited_at := null;
    if new.parent_id is not null then
      select * into v_parent from public.class_comments where id = new.parent_id;
      if not found or v_parent.is_hidden then raise exception 'Komentar yang dibalas tidak ada.'; end if;
      new.class_id := v_parent.class_id;
      new.session_id := v_parent.session_id;
      new.stars := null;
    else
      if new.stars is null then raise exception 'Beri bintang 1–5.'; end if;
      if new.session_id is not null then
        if not exists (select 1 from public.class_sessions s where s.id = new.session_id and s.class_id = new.class_id) then
          raise exception 'Pertemuan tidak ditemukan.';
        end if;
        if not exists (select 1 from public.class_attendance a where a.session_id = new.session_id and a.user_id = auth.uid()) then
          raise exception 'Ulasan pertemuan hanya untuk peserta yang hadir. Masukkan kode hadir dulu.' using errcode = 'P0001';
        end if;
      end if;
    end if;
    if (select count(*) from public.class_comments where user_id = auth.uid() and created_at > now() - interval '30 seconds') >= 5 then
      raise exception 'Terlalu cepat. Tunggu sebentar ya.' using errcode = 'P0001';
    end if;
  else
    -- UPDATE oleh pemilik: hanya isi/bintang; kolom lain dikunci.
    if not public.is_moderator() and not public.is_pengurus_level() then
      new.class_id := old.class_id; new.session_id := old.session_id; new.parent_id := old.parent_id;
      new.user_id := old.user_id; new.created_at := old.created_at;
      new.is_hidden := old.is_hidden; new.hidden_by := old.hidden_by;
      if old.parent_id is not null then new.stars := null; end if;
    end if;
    if new.body is distinct from old.body or new.stars is distinct from old.stars then new.edited_at := now(); end if;
  end if;
  new.body := public.mask_profanity(btrim(new.body));
  return new;
end $$;
drop trigger if exists class_comments_before_write on public.class_comments;
create trigger class_comments_before_write before insert or update on public.class_comments
  for each row execute function public.class_comments_before_write();

-- Balasan → notifikasi ke penulis komentar induk
create or replace function public.class_comments_notify() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_parent uuid; v_slug text; v_num int; v_name text;
begin
  if new.parent_id is null then return null; end if;
  select user_id into v_parent from public.class_comments where id = new.parent_id;
  if v_parent is null or v_parent = new.user_id then return null; end if;
  select c.slug into v_slug from public.classes c where c.id = new.class_id;
  select s.number into v_num from public.class_sessions s where s.id = new.session_id;
  select display_name into v_name from public.profiles where id = new.user_id;
  perform public.notify(v_parent, 'forum_reply', coalesce(v_name, 'Seseorang') || ' membalas ulasanmu',
    left(new.body, 120), '/kelas/' || v_slug || coalesce('/' || v_num, ''));
  return null;
end $$;
drop trigger if exists class_comments_notify on public.class_comments;
create trigger class_comments_notify after insert on public.class_comments
  for each row execute function public.class_comments_notify();

create or replace function public.class_works_before_write() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'INSERT' then
    new.user_id := auth.uid(); new.created_at := now(); new.is_hidden := false;
    if (select count(*) from public.class_works where class_id = new.class_id and user_id = auth.uid()) >= 10 then
      raise exception 'Maksimal 10 karya per kelas.' using errcode = 'P0001';
    end if;
  elsif not public.is_moderator() and not public.is_pengurus_level() then
    new.class_id := old.class_id; new.user_id := old.user_id; new.created_at := old.created_at; new.is_hidden := old.is_hidden;
  end if;
  new.title := public.mask_profanity(btrim(new.title));
  new.description := public.mask_profanity(btrim(new.description));
  if new.image_url is not null and new.image_url !~ '/storage/v1/object/public/media/karya/' then
    raise exception 'Gambar karya harus diunggah lewat situs.';
  end if;
  return new;
end $$;
drop trigger if exists class_works_before_write on public.class_works;
create trigger class_works_before_write before insert or update on public.class_works
  for each row execute function public.class_works_before_write();

-- ---------------------------------------------------------------------
-- 4. RPC
-- ---------------------------------------------------------------------
create or replace function public.set_class_join_code(p_class uuid, p_code text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.is_pengurus_level() then raise exception 'Tidak diizinkan.' using errcode = '42501'; end if;
  if p_code is null or btrim(p_code) = '' then
    delete from public.class_join_codes where class_id = p_class;
  else
    if p_code !~ '^[A-Za-z0-9]{4,32}$' then raise exception 'Kode kelas 4–32 huruf/angka tanpa spasi.'; end if;
    insert into public.class_join_codes (class_id, code_hash) values (p_class, public.class_hash(p_code))
    on conflict (class_id) do update set code_hash = excluded.code_hash, updated_at = now();
  end if;
  perform public.write_audit('class.join_code', 'class', p_class::text, '{}'::jsonb);
end $$;

create or replace function public.join_class(p_slug text, p_code text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare c public.classes; h text;
begin
  if auth.uid() is null or not public.is_active_user() then
    return jsonb_build_object('ok', false, 'error', 'Silakan masuk terlebih dahulu.');
  end if;
  select * into c from public.classes where slug = p_slug and is_published;
  if not found then return jsonb_build_object('ok', false, 'error', 'Kelas tidak ditemukan.'); end if;
  if public.is_class_member(c.id) then return jsonb_build_object('ok', true, 'already', true); end if;
  if not c.enrollment_open then return jsonb_build_object('ok', false, 'error', 'Pendaftaran kelas ini sudah ditutup.'); end if;
  if (select count(*) from public.cert_attempts where user_id = auth.uid() and created_at > now() - interval '10 minutes') >= 8 then
    return jsonb_build_object('ok', false, 'error', 'Terlalu banyak percobaan. Tunggu 10 menit.');
  end if;
  select code_hash into h from public.class_join_codes where class_id = c.id;
  if h is null or h <> public.class_hash(coalesce(p_code, '')) then
    insert into public.cert_attempts (user_id) values (auth.uid());
    return jsonb_build_object('ok', false, 'error', 'Kode kelas salah.');
  end if;
  insert into public.class_enrollments (class_id, user_id) values (c.id, auth.uid()) on conflict do nothing;
  return jsonb_build_object('ok', true, 'already', false);
end $$;

create or replace function public.leave_class(p_class uuid)
returns void language sql security definer set search_path = public, pg_temp as $$
  delete from public.class_enrollments where class_id = p_class and user_id = auth.uid();
$$;

create or replace function public.remove_class_member(p_class uuid, p_user uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.is_pengurus_level() then raise exception 'Tidak diizinkan.' using errcode = '42501'; end if;
  delete from public.class_enrollments where class_id = p_class and user_id = p_user;
  perform public.write_audit('class.member_remove', 'class', p_class::text, jsonb_build_object('user', p_user));
end $$;

create or replace function public.set_session_code(p_session uuid, p_code text, p_hours int)
returns timestamptz language plpgsql security definer set search_path = public, pg_temp as $$
declare v_until timestamptz;
begin
  if not public.is_pengurus_level() then raise exception 'Tidak diizinkan.' using errcode = '42501'; end if;
  if p_code !~ '^[A-Za-z0-9]{4,32}$' then raise exception 'Kode hadir 4–32 huruf/angka tanpa spasi.'; end if;
  if p_hours not between 1 and 72 then raise exception 'Masa berlaku 1–72 jam.'; end if;
  v_until := now() + make_interval(hours => p_hours);
  insert into public.class_session_codes (session_id, code_hash, valid_until) values (p_session, public.class_hash(p_code), v_until)
  on conflict (session_id) do update set code_hash = excluded.code_hash, valid_until = excluded.valid_until, updated_at = now();
  perform public.write_audit('class.session_code', 'class_session', p_session::text, jsonb_build_object('valid_until', v_until));
  return v_until;
end $$;

create or replace function public.check_in_session(p_session uuid, p_code text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare s public.class_sessions; c public.class_session_codes;
begin
  if auth.uid() is null or not public.is_active_user() then
    return jsonb_build_object('ok', false, 'error', 'Silakan masuk terlebih dahulu.');
  end if;
  select * into s from public.class_sessions where id = p_session and is_published;
  if not found then return jsonb_build_object('ok', false, 'error', 'Pertemuan tidak ditemukan.'); end if;
  if not public.is_class_member(s.class_id) then
    return jsonb_build_object('ok', false, 'error', 'Gabung kelas dulu dengan kode kelas.');
  end if;
  if exists (select 1 from public.class_attendance where session_id = p_session and user_id = auth.uid()) then
    return jsonb_build_object('ok', true, 'already', true);
  end if;
  if (select count(*) from public.cert_attempts where user_id = auth.uid() and created_at > now() - interval '10 minutes') >= 8 then
    return jsonb_build_object('ok', false, 'error', 'Terlalu banyak percobaan. Tunggu 10 menit.');
  end if;
  select * into c from public.class_session_codes where session_id = p_session;
  if not found or c.valid_until < now() or c.code_hash <> public.class_hash(coalesce(p_code, '')) then
    insert into public.cert_attempts (user_id) values (auth.uid());
    return jsonb_build_object('ok', false, 'error', 'Kode hadir salah atau sudah kedaluwarsa.');
  end if;
  insert into public.class_attendance (session_id, user_id, kind) values (p_session, auth.uid(), 'hadir');
  return jsonb_build_object('ok', true, 'already', false);
end $$;

-- Pengurus menandai hadir (susulan) atau membatalkan kehadiran
create or replace function public.set_attendance(p_session uuid, p_user uuid, p_present boolean)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v_class uuid;
begin
  if not public.is_pengurus_level() then raise exception 'Tidak diizinkan.' using errcode = '42501'; end if;
  select class_id into v_class from public.class_sessions where id = p_session;
  if not exists (select 1 from public.class_enrollments where class_id = v_class and user_id = p_user) then
    raise exception 'Orang ini bukan peserta kelas.';
  end if;
  if p_present then
    insert into public.class_attendance (session_id, user_id, kind, marked_by) values (p_session, p_user, 'susulan', auth.uid())
    on conflict (session_id, user_id) do nothing;
  else
    delete from public.class_attendance where session_id = p_session and user_id = p_user;
  end if;
  perform public.write_audit(case when p_present then 'class.attendance_add' else 'class.attendance_remove' end,
    'class_session', p_session::text, jsonb_build_object('user', p_user));
end $$;

create or replace function public.set_class_content_hidden(p_type text, p_id uuid, p_hidden boolean)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not (public.is_moderator() or public.is_pengurus_level()) then raise exception 'Tidak diizinkan.' using errcode = '42501'; end if;
  if p_type = 'class_comment' then
    update public.class_comments set is_hidden = p_hidden, hidden_by = case when p_hidden then auth.uid() end where id = p_id;
  elsif p_type = 'class_work' then
    update public.class_works set is_hidden = p_hidden where id = p_id;
  else
    raise exception 'Jenis konten tidak valid.';
  end if;
  perform public.write_audit(case when p_hidden then 'class.hide' else 'class.unhide' end, p_type, p_id::text, '{}'::jsonb);
end $$;

-- Ringkasan publik: rata-rata bintang & jumlah ulasan per pertemuan dan akhir kelas
create or replace function public.class_rating_summary(p_class uuid)
returns table (session_id uuid, avg_stars numeric, reviews int)
language sql stable security definer set search_path = public, pg_temp as $$
  select cc.session_id, round(avg(cc.stars)::numeric, 2), count(*)::int
    from public.class_comments cc join public.classes c on c.id = cc.class_id
   where cc.class_id = p_class and cc.parent_id is null and not cc.is_hidden
     and (c.is_published or public.is_pengurus_level())
   group by cc.session_id;
$$;

-- Statistik publik kelas
create or replace function public.class_stats(p_class uuid)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'members', (select count(*) from public.class_enrollments where class_id = p_class),
    'sessions', (select count(*) from public.class_sessions where class_id = p_class and is_published),
    'works', (select count(*) from public.class_works where class_id = p_class and not is_hidden),
    'certificates', (select count(*) from public.certificates where class_id = p_class))
  where exists (select 1 from public.classes where id = p_class and (is_published or public.is_pengurus_level()));
$$;

-- Progres kehadiran milik sendiri
create or replace function public.my_class_progress(p_class uuid)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'member', public.is_class_member(p_class),
    'total', (select count(*) from public.class_sessions where class_id = p_class and is_published),
    'attended', (select count(*) from public.class_attendance a join public.class_sessions s on s.id = a.session_id
                  where s.class_id = p_class and s.is_published and a.user_id = auth.uid()),
    'attended_ids', coalesce((select jsonb_agg(a.session_id) from public.class_attendance a join public.class_sessions s on s.id = a.session_id
                  where s.class_id = p_class and a.user_id = auth.uid()), '[]'::jsonb),
    'certificate', (select serial from public.certificates where class_id = p_class and user_id = auth.uid()));
$$;

-- Sertifikat kelas: hadir di SEMUA pertemuan yang terbit (termasuk susulan). Nama = nama akun.
create or replace function public.claim_class_certificate(p_class uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare c public.classes; v_total int; v_att int; v_name text; v_serial text; v_cert public.certificates;
begin
  if auth.uid() is null or not public.is_active_user() then
    return jsonb_build_object('ok', false, 'error', 'Silakan masuk terlebih dahulu.');
  end if;
  select * into v_cert from public.certificates where class_id = p_class and user_id = auth.uid();
  if found then return jsonb_build_object('ok', true, 'serial', v_cert.serial, 'already', true); end if;
  select * into c from public.classes where id = p_class and is_published and cert_enabled;
  if not found then return jsonb_build_object('ok', false, 'error', 'Sertifikat belum tersedia untuk kelas ini.'); end if;
  if not public.is_class_member(p_class) then return jsonb_build_object('ok', false, 'error', 'Kamu bukan peserta kelas ini.'); end if;
  select count(*) into v_total from public.class_sessions where class_id = p_class and is_published;
  select count(*) into v_att from public.class_attendance a join public.class_sessions s on s.id = a.session_id
   where s.class_id = p_class and s.is_published and a.user_id = auth.uid();
  if v_total = 0 or v_att < v_total then
    return jsonb_build_object('ok', false, 'error',
      format('Sertifikat terbuka setelah hadir di semua pertemuan (%s dari %s). Hubungi pengurus untuk susulan.', v_att, v_total));
  end if;
  select display_name into v_name from public.profiles where id = auth.uid();
  v_name := regexp_replace(btrim(coalesce(v_name, '')), '\s+', ' ', 'g');
  if char_length(v_name) < 3 then
    return jsonb_build_object('ok', false, 'error', 'Lengkapi nama di profil dulu (minimal 3 huruf), karena nama itu yang dicetak.');
  end if;
  v_serial := 'KAK-' || to_char(coalesce(c.end_date, c.start_date, current_date), 'YYYY') || '-K-' ||
              upper(left(replace(gen_random_uuid()::text, '-', ''), 8));
  insert into public.certificates (serial, class_id, user_id, name_on_cert) values (v_serial, p_class, auth.uid(), left(v_name, 100))
  returning * into v_cert;
  return jsonb_build_object('ok', true, 'serial', v_cert.serial, 'already', false);
end $$;

-- Data cetak sertifikat & verifikasi: kini mendukung kegiatan maupun kelas
create or replace function public.certificate_print_data(p_serial text)
returns table (serial text, name_on_cert text, issued_at timestamptz, event_title text, event_subtitle text,
               event_kind text, event_number int, event_date date, template_url text, signers jsonb)
language sql stable security definer set search_path = public, pg_temp as $$
  select c.serial, c.name_on_cert, c.issued_at,
         coalesce(e.title, k.title), coalesce(e.subtitle, k.subtitle), coalesce(e.kind, 'kelas'), e.number,
         coalesce(e.event_date, k.end_date, k.start_date, c.issued_at::date),
         coalesce(e.cert_template_url, k.cert_template_url), coalesce(e.cert_signers, k.cert_signers)
    from public.certificates c
    left join public.events e on e.id = c.event_id
    left join public.classes k on k.id = c.class_id
   where c.serial = upper(btrim(p_serial)) and (c.user_id = auth.uid() or public.is_pengurus_level());
$$;

drop function if exists public.verify_certificate(text);
create or replace function public.verify_certificate(p_serial text)
returns table (serial text, name_on_cert text, issued_at timestamptz, event_title text, event_kind text,
               event_number int, event_date date, event_slug text, source text)
language sql stable security definer set search_path = public, pg_temp as $$
  select c.serial, c.name_on_cert, c.issued_at, coalesce(e.title, k.title), coalesce(e.kind, 'kelas'), e.number,
         coalesce(e.event_date, k.end_date, k.start_date, c.issued_at::date), coalesce(e.slug, k.slug),
         case when c.event_id is not null then 'kegiatan' else 'kelas' end
    from public.certificates c
    left join public.events e on e.id = c.event_id
    left join public.classes k on k.id = c.class_id
   where c.serial = upper(btrim(p_serial));
$$;

-- Data laporan (hanya peserta & pengurus). p_session null = laporan keseluruhan kelas.
create or replace function public.class_report_data(p_class uuid, p_session uuid default null)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare c public.classes; s public.class_sessions; v jsonb;
begin
  if not public.can_view_class_private(p_class) then raise exception 'Laporan hanya untuk peserta terdaftar.' using errcode = '42501'; end if;
  select * into c from public.classes where id = p_class;
  if p_session is not null then
    select * into s from public.class_sessions where id = p_session and class_id = p_class;
    if not found then raise exception 'Pertemuan tidak ditemukan.'; end if;
    v := jsonb_build_object(
      'kind', 'session',
      'report_code', s.report_code,
      'class', jsonb_build_object('title', c.title, 'subtitle', c.subtitle, 'organizer', c.organizer, 'location', c.location),
      'session', jsonb_build_object('number', s.number, 'title', s.title, 'date', s.session_date, 'time', s.time_label,
                                    'summary', s.summary, 'report', s.report, 'photos', s.photos),
      'members', (select count(*) from public.class_enrollments where class_id = p_class),
      'attendance', coalesce((select jsonb_agg(jsonb_build_object('name', coalesce(p.display_name, 'Akun terhapus'), 'kind', a.kind) order by p.display_name)
                     from public.class_attendance a left join public.profiles p on p.id = a.user_id where a.session_id = s.id), '[]'::jsonb),
      'rating', (select jsonb_build_object('avg', round(avg(stars)::numeric, 2), 'count', count(*))
                   from public.class_comments where session_id = s.id and parent_id is null and not is_hidden),
      'comments', coalesce((select jsonb_agg(x) from (select jsonb_build_object('name', coalesce(p.display_name, 'Peserta'), 'stars', cc.stars, 'body', cc.body) x
                     from public.class_comments cc left join public.profiles p on p.id = cc.user_id
                    where cc.session_id = s.id and cc.parent_id is null and not cc.is_hidden order by cc.created_at limit 30) q), '[]'::jsonb),
      'materials', coalesce((select jsonb_agg(jsonb_build_object('title', m.title, 'kind', m.kind) order by m.created_at)
                     from public.class_materials m where m.session_id = s.id), '[]'::jsonb));
  else
    v := jsonb_build_object(
      'kind', 'class',
      'report_code', c.report_code,
      'class', jsonb_build_object('title', c.title, 'subtitle', c.subtitle, 'organizer', c.organizer, 'location', c.location,
                                  'start_date', c.start_date, 'end_date', c.end_date, 'description', c.description),
      'members', (select count(*) from public.class_enrollments where class_id = p_class),
      'sessions', coalesce((select jsonb_agg(jsonb_build_object(
                      'number', x.number, 'title', x.title, 'date', x.session_date,
                      'present', (select count(*) from public.class_attendance a where a.session_id = x.id),
                      'avg', (select round(avg(stars)::numeric, 2) from public.class_comments cc where cc.session_id = x.id and cc.parent_id is null and not cc.is_hidden),
                      'reviews', (select count(*) from public.class_comments cc where cc.session_id = x.id and cc.parent_id is null and not cc.is_hidden)
                    ) order by x.number) from public.class_sessions x where x.class_id = p_class and x.is_published), '[]'::jsonb),
      'final_rating', (select jsonb_build_object('avg', round(avg(stars)::numeric, 2), 'count', count(*))
                   from public.class_comments where class_id = p_class and session_id is null and parent_id is null and not is_hidden),
      'final_comments', coalesce((select jsonb_agg(x) from (select jsonb_build_object('name', coalesce(p.display_name, 'Peserta'), 'stars', cc.stars, 'body', cc.body) x
                     from public.class_comments cc left join public.profiles p on p.id = cc.user_id
                    where cc.class_id = p_class and cc.session_id is null and cc.parent_id is null and not cc.is_hidden order by cc.created_at limit 40) q), '[]'::jsonb),
      'works', (select count(*) from public.class_works where class_id = p_class and not is_hidden),
      'certificates', (select count(*) from public.certificates where class_id = p_class));
  end if;
  return v;
end $$;

-- Verifikasi publik kode laporan (hanya identitas laporan, bukan isinya)
create or replace function public.verify_report(p_code text)
returns table (class_title text, class_slug text, session_number int, session_title text, session_date date)
language sql stable security definer set search_path = public, pg_temp as $$
  select c.title, c.slug, null::int, null::text, c.end_date from public.classes c where c.report_code = upper(btrim(p_code)) and c.is_published
  union all
  select c.title, c.slug, s.number, s.title, s.session_date from public.class_sessions s join public.classes c on c.id = s.class_id
   where s.report_code = upper(btrim(p_code)) and s.is_published and c.is_published;
$$;

-- ---------------------------------------------------------------------
-- 5. STORAGE
-- ---------------------------------------------------------------------
-- Materi kelas: bucket PRIVAT, maks 10 MB, dokumen umum. Path: {class_id}/{nama-file}
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('kelas-materi', 'kelas-materi', false, 10485760, array[
  'application/pdf',
  'application/msword', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-powerpoint', 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'image/png', 'image/jpeg', 'application/zip', 'text/plain'])
on conflict (id) do nothing;

drop policy if exists kelas_materi_read on storage.objects;
create policy kelas_materi_read on storage.objects for select to authenticated
  using (bucket_id = 'kelas-materi' and (
    public.is_pengurus_level() or exists (
      select 1 from public.class_enrollments e
       where e.user_id = auth.uid() and e.class_id::text = split_part(name, '/', 1))));
drop policy if exists kelas_materi_write on storage.objects;
create policy kelas_materi_write on storage.objects for insert to authenticated
  with check (bucket_id = 'kelas-materi' and public.is_pengurus_level());
drop policy if exists kelas_materi_update on storage.objects;
create policy kelas_materi_update on storage.objects for update to authenticated
  using (bucket_id = 'kelas-materi' and public.is_pengurus_level());
drop policy if exists kelas_materi_delete on storage.objects;
create policy kelas_materi_delete on storage.objects for delete to authenticated
  using (bucket_id = 'kelas-materi' and public.is_pengurus_level());

-- Karya peserta: boleh unggah gambar ke media/karya/{uid}/ bila terdaftar di kelas mana pun
drop policy if exists media_insert_karya on storage.objects;
create policy media_insert_karya on storage.objects for insert to authenticated
  with check (bucket_id = 'media' and split_part(name, '/', 1) = 'karya' and split_part(name, '/', 2) = auth.uid()::text
              and public.is_active_user()
              and exists (select 1 from public.class_enrollments where user_id = auth.uid()));

-- ---------------------------------------------------------------------
-- 6. HAK AKSES & RLS
-- ---------------------------------------------------------------------
revoke all on public.classes, public.class_join_codes, public.class_sessions, public.class_session_codes,
  public.class_materials, public.class_enrollments, public.class_attendance, public.class_comments, public.class_works
  from anon, authenticated;

-- Kolom publik kelas & pertemuan (laporan lengkap TIDAK publik)
grant select (id, slug, title, subtitle, description, organizer, location, start_date, end_date, cover_url,
  enrollment_open, cert_enabled, is_published, created_at, updated_at) on public.classes to anon, authenticated;
grant select (cert_signers, cert_template_url, report_code) on public.classes to authenticated;
grant insert, update, delete on public.classes to authenticated;
grant select (id, class_id, number, title, session_date, time_label, summary, photos, is_published, created_at, updated_at)
  on public.class_sessions to anon, authenticated;
grant select (report, report_code) on public.class_sessions to authenticated;
grant insert, update, delete on public.class_sessions to authenticated;
grant select on public.class_join_codes, public.class_session_codes to authenticated;
grant select (id, class_id, session_id, title, kind, file_name, file_size, created_at) on public.class_materials to anon, authenticated;
grant select (file_path) on public.class_materials to authenticated;
grant insert, update, delete on public.class_materials to authenticated;
grant select on public.class_enrollments, public.class_attendance to authenticated;
grant select on public.class_comments, public.class_works to anon, authenticated;
grant insert (class_id, session_id, parent_id, stars, body) on public.class_comments to authenticated;
grant update (stars, body) on public.class_comments to authenticated;
grant delete on public.class_comments to authenticated;
grant insert (class_id, title, description, image_url, link_url) on public.class_works to authenticated;
grant update (title, description, image_url, link_url) on public.class_works to authenticated;
grant delete on public.class_works to authenticated;

alter table public.classes             enable row level security;
alter table public.class_join_codes    enable row level security;
alter table public.class_sessions      enable row level security;
alter table public.class_session_codes enable row level security;
alter table public.class_materials     enable row level security;
alter table public.class_enrollments   enable row level security;
alter table public.class_attendance    enable row level security;
alter table public.class_comments      enable row level security;
alter table public.class_works         enable row level security;

create policy classes_read on public.classes for select using (is_published or public.is_pengurus_level());
create policy classes_write on public.classes for all to authenticated
  using (public.is_pengurus_level() and public.is_active_user()) with check (public.is_pengurus_level() and public.is_active_user());

create policy class_codes_pengurus on public.class_join_codes for select to authenticated using (public.is_pengurus_level());
create policy session_codes_pengurus on public.class_session_codes for select to authenticated using (public.is_pengurus_level());

create policy class_sessions_read on public.class_sessions for select using (
  public.is_pengurus_level() or (is_published and exists (select 1 from public.classes c where c.id = class_id and c.is_published)));
create policy class_sessions_write on public.class_sessions for all to authenticated
  using (public.is_pengurus_level() and public.is_active_user()) with check (public.is_pengurus_level() and public.is_active_user());

create policy class_materials_read on public.class_materials for select using (
  public.is_pengurus_level() or exists (select 1 from public.classes c where c.id = class_id and c.is_published));
create policy class_materials_write on public.class_materials for all to authenticated
  using (public.is_pengurus_level() and public.is_active_user()) with check (public.is_pengurus_level() and public.is_active_user());

create policy class_enrollments_read on public.class_enrollments for select to authenticated
  using (user_id = auth.uid() or public.is_pengurus_level());

create policy class_attendance_read on public.class_attendance for select to authenticated
  using (user_id = auth.uid() or public.is_pengurus_level());

create policy class_comments_read on public.class_comments for select using (
  (not is_hidden and exists (select 1 from public.classes c where c.id = class_id and c.is_published))
  or user_id = auth.uid() or public.is_moderator() or public.is_pengurus_level());
create policy class_comments_insert on public.class_comments for insert to authenticated
  with check (public.is_active_user() and (public.is_class_member(class_id) or public.is_pengurus_level()));
create policy class_comments_update on public.class_comments for update to authenticated
  using (user_id = auth.uid() and public.is_active_user()) with check (user_id = auth.uid());
create policy class_comments_delete on public.class_comments for delete to authenticated
  using (user_id = auth.uid() or public.is_pengurus_level());

create policy class_works_read on public.class_works for select using (
  (not is_hidden and exists (select 1 from public.classes c where c.id = class_id and c.is_published))
  or user_id = auth.uid() or public.is_moderator() or public.is_pengurus_level());
create policy class_works_insert on public.class_works for insert to authenticated
  with check (public.is_active_user() and public.is_class_member(class_id));
create policy class_works_update on public.class_works for update to authenticated
  using (user_id = auth.uid() and public.is_active_user()) with check (user_id = auth.uid());
create policy class_works_delete on public.class_works for delete to authenticated
  using (user_id = auth.uid() or public.is_pengurus_level());

-- ---------------------------------------------------------------------
-- 7. HAK EKSEKUSI FUNGSI
-- ---------------------------------------------------------------------
revoke execute on function
  public.is_class_member(uuid), public.can_view_class_private(uuid), public.mask_profanity(text), public.class_hash(text),
  public.class_comments_before_write(), public.class_comments_notify(), public.class_works_before_write(),
  public.set_class_join_code(uuid, text), public.join_class(text, text), public.leave_class(uuid),
  public.remove_class_member(uuid, uuid), public.set_session_code(uuid, text, int), public.check_in_session(uuid, text),
  public.set_attendance(uuid, uuid, boolean), public.set_class_content_hidden(text, uuid, boolean),
  public.class_rating_summary(uuid), public.class_stats(uuid), public.my_class_progress(uuid),
  public.claim_class_certificate(uuid), public.certificate_print_data(text), public.verify_certificate(text),
  public.class_report_data(uuid, uuid), public.verify_report(text)
  from public, anon, authenticated;

grant execute on function public.is_class_member(uuid), public.can_view_class_private(uuid),
  public.class_rating_summary(uuid), public.class_stats(uuid), public.verify_certificate(text), public.verify_report(text)
  to anon, authenticated;
grant execute on function public.set_class_join_code(uuid, text), public.join_class(text, text), public.leave_class(uuid),
  public.remove_class_member(uuid, uuid), public.set_session_code(uuid, text, int), public.check_in_session(uuid, text),
  public.set_attendance(uuid, uuid, boolean), public.set_class_content_hidden(text, uuid, boolean),
  public.my_class_progress(uuid), public.claim_class_certificate(uuid), public.certificate_print_data(text),
  public.class_report_data(uuid, uuid)
  to authenticated;
