-- =====================================================================
-- KAK Connect — Tahap 3: Asisten AI, notifikasi, pengumuman, daftar hadir,
-- mentoring, polling, dan sertifikat kegiatan.
-- Jalankan SETELAH migration Tahap 1 & Tahap 2. Aman dijalankan sekali di SQL Editor.
--
-- Prinsip yang dijaga:
--   • AI hanya lewat tombol "Ajukan Pertanyaan", maksimal SATU jawaban awal per pertanyaan,
--     default MATI, hanya di 4 kanal yang disepakati, wajib persetujuan 18+.
--   • Tidak ada NIM, KTP, atau dokumen beasiswa yang disimpan.
--   • Semua aksi pengurus tercatat di audit_logs.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. ASISTEN AI
-- ---------------------------------------------------------------------
alter table public.messages add column if not exists is_question boolean not null default false;
alter table public.messages add column if not exists is_ai boolean not null default false;
alter table public.messages add column if not exists ai_state text not null default 'none';
alter table public.messages add column if not exists ai_answer_for uuid references public.messages (id) on delete set null;
do $$ begin
  alter table public.messages add constraint messages_ai_state_check
    check (ai_state in ('none', 'pending', 'processing', 'answered', 'failed'));
exception when duplicate_object then null; end $$;
create unique index if not exists messages_one_ai_answer on public.messages (ai_answer_for) where ai_answer_for is not null;

-- Kanal yang BOLEH memakai AI (keputusan 13 Des 2026). #general-chat & #ask-a-mentor tidak.
create or replace function public.ai_allowed_room_slugs() returns text[]
language sql immutable as $$
  select array['scholarship-discussion', 'academic-support', 'technology-and-ai', 'career-and-growth']
$$;

create table if not exists public.ai_consents (
  user_id         uuid primary key references public.profiles (id) on delete cascade default auth.uid(),
  adult_confirmed boolean not null check (adult_confirmed),
  created_at      timestamptz not null default now()
);

create table if not exists public.ai_requests (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid references public.profiles (id) on delete set null,
  message_id  uuid references public.messages (id) on delete set null,
  status      text not null check (status in ('processing', 'answered', 'failed')),
  error       text check (error is null or char_length(error) <= 300),
  created_at  timestamptz not null default now(),
  finished_at timestamptz
);
create index if not exists ai_requests_created_idx on public.ai_requests (created_at desc);
create index if not exists ai_requests_user_idx on public.ai_requests (user_id, created_at desc);

-- Pengaturan AI (tetap mati sampai diaktifkan admin). Biaya maksimal Rp0.
insert into public.app_settings (key, value) values
  ('ai', '{"enabled": false, "daily_quota": 0, "per_user_daily": 0, "max_cost_idr": 0}'::jsonb)
on conflict (key) do nothing;
update public.app_settings
   set value = value || jsonb_build_object('per_user_daily', coalesce((value ->> 'per_user_daily')::int, 0), 'max_cost_idr', 0)
 where key = 'ai';

create or replace function public.ai_setting_enabled() returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce((select (value ->> 'enabled')::boolean from public.app_settings where key = 'ai'), false)
$$;

-- Trigger pesan diperbarui: jalur khusus untuk jawaban AI dan pertanyaan.
create or replace function public.messages_before_insert() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  -- Jawaban AI hanya bisa dibuat oleh fungsi server ai_finish_question (flag transaksi).
  if new.is_ai then
    if coalesce(current_setting('kak.ai_insert', true), '') <> 'on' then
      raise exception 'Tidak diizinkan.' using errcode = '42501';
    end if;
    new.user_id := null;
    new.created_at := now();
    new.edited_at := null; new.deleted_at := null; new.deleted_by := null;
    new.is_question := false;
    new.ai_state := 'none';
    new.content := btrim(new.content);
    return new;
  end if;

  new.user_id    := auth.uid();
  new.created_at := now();
  new.edited_at  := null;
  new.deleted_at := null;
  new.deleted_by := null;
  new.ai_answer_for := null;
  new.content    := btrim(new.content);
  new.ai_state   := case when new.is_question then 'pending' else 'none' end;

  if new.is_question then
    if not public.ai_setting_enabled() or not exists (
      select 1 from public.rooms r
      where r.id = new.room_id and r.ai_enabled and r.slug = any (public.ai_allowed_room_slugs())
    ) then
      raise exception 'Fitur Ajukan Pertanyaan belum aktif di kanal ini.' using errcode = 'P0001', hint = 'ai_off';
    end if;
    if not exists (select 1 from public.ai_consents where user_id = auth.uid()) then
      raise exception 'Setujui ketentuan Asisten AI terlebih dahulu.' using errcode = 'P0001', hint = 'ai_consent';
    end if;
    if char_length(new.content) < 15 then
      raise exception 'Tulis pertanyaan minimal 15 karakter agar bisa dijawab.' using errcode = 'P0001';
    end if;
  end if;

  if new.reply_to_id is not null and not exists (
    select 1 from public.messages m where m.id = new.reply_to_id and m.room_id = new.room_id
  ) then
    raise exception 'Pesan yang dibalas tidak ada di ruang ini.' using errcode = '22023';
  end if;

  if (select count(*) from public.messages
      where user_id = new.user_id and created_at > now() - interval '30 seconds') >= 8 then
    raise exception 'Terlalu banyak pesan. Tunggu sebentar ya.' using errcode = 'P0001', hint = 'rate_limit';
  end if;

  if exists (select 1 from public.messages
             where user_id = new.user_id and room_id = new.room_id
               and content = new.content and created_at > now() - interval '15 seconds') then
    raise exception 'Pesan yang sama baru saja dikirim.' using errcode = 'P0001', hint = 'duplicate';
  end if;
  return new;
end $$;

grant insert (room_id, content, reply_to_id, is_question) on public.messages to authenticated;

-- ---------------------------------------------------------------------
-- 2. NOTIFIKASI DI SITUS
-- ---------------------------------------------------------------------
create table if not exists public.notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  kind       text not null check (kind in ('forum_reply', 'ai_answer', 'mentoring', 'membership', 'certificate', 'info')),
  title      text not null check (char_length(title) between 1 and 160),
  body       text check (body is null or char_length(body) <= 300),
  link       text check (link is null or link ~ '^/[A-Za-z0-9/_?=&#%.-]*$'),
  read_at    timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists notifications_user_idx on public.notifications (user_id, created_at desc);

create or replace function public.notify(p_user uuid, p_kind text, p_title text, p_body text, p_link text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if p_user is null then return; end if;
  insert into public.notifications (user_id, kind, title, body, link)
  values (p_user, p_kind, left(p_title, 160), left(p_body, 300), p_link);
  -- Simpan 100 notifikasi terbaru per orang agar database tetap ringan.
  delete from public.notifications
   where user_id = p_user
     and id not in (select id from public.notifications where user_id = p_user order by created_at desc limit 100);
end $$;

create or replace function public.mark_notifications_read(p_ids uuid[] default null)
returns void language sql security definer set search_path = public, pg_temp as $$
  update public.notifications set read_at = now()
   where user_id = auth.uid() and read_at is null and (p_ids is null or id = any (p_ids));
$$;

-- Balasan forum → beri tahu penulis topik dan penulis balasan induk.
create or replace function public.forum_replies_notify() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare t public.forum_topics; v_parent uuid; v_name text;
begin
  select * into t from public.forum_topics where id = new.topic_id;
  select display_name into v_name from public.profiles where id = new.user_id;
  if t.user_id is not null and t.user_id is distinct from new.user_id then
    perform public.notify(t.user_id, 'forum_reply', coalesce(v_name, 'Seseorang') || ' membalas topikmu',
      left(t.title, 120), '/forum/t/' || t.id);
  end if;
  if new.parent_reply_id is not null then
    select user_id into v_parent from public.forum_replies where id = new.parent_reply_id;
    if v_parent is not null and v_parent is distinct from new.user_id and v_parent is distinct from t.user_id then
      perform public.notify(v_parent, 'forum_reply', coalesce(v_name, 'Seseorang') || ' membalas komentarmu',
        left(t.title, 120), '/forum/t/' || t.id);
    end if;
  end if;
  return null;
end $$;
drop trigger if exists forum_replies_notify on public.forum_replies;
create trigger forum_replies_notify after insert on public.forum_replies
  for each row execute function public.forum_replies_notify();

-- Keputusan keanggotaan → beri tahu pemohon.
create or replace function public.membership_notify() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if new.status is distinct from old.status and new.status in ('approved', 'rejected') then
    perform public.notify(new.user_id, 'membership',
      case when new.status = 'approved' then 'Keanggotaanmu disetujui 🎉' else 'Permohonan keanggotaan belum disetujui' end,
      new.decision_note, '/keanggotaan');
  end if;
  return null;
end $$;
drop trigger if exists membership_notify on public.membership_requests;
create trigger membership_notify after update on public.membership_requests
  for each row execute function public.membership_notify();

-- ---------------------------------------------------------------------
-- 3. FUNGSI SERVER AI (hanya service_role / kunci rahasia di Netlify)
-- ---------------------------------------------------------------------
create or replace function public.ai_claim_question(p_message uuid, p_user uuid)
returns table (content text, room_name text)
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  m public.messages; s jsonb; v_today date := (now() at time zone 'Asia/Jakarta')::date;
  v_used_all int; v_used_me int;
begin
  select * into m from public.messages where id = p_message for update;
  if not found or m.deleted_at is not null or not m.is_question then
    raise exception 'Pertanyaan tidak ditemukan.' using errcode = 'P0002';
  end if;
  if m.user_id is distinct from p_user then raise exception 'Tidak diizinkan.' using errcode = '42501'; end if;
  if m.ai_state not in ('pending', 'failed') then
    raise exception 'Pertanyaan ini sudah diproses.' using errcode = 'P0001', hint = 'ai_done';
  end if;
  if exists (select 1 from public.profiles where id = p_user and is_suspended) then
    raise exception 'Akun sedang ditangguhkan.' using errcode = '42501';
  end if;
  if not exists (select 1 from public.rooms r where r.id = m.room_id and r.is_active and r.ai_enabled
                 and r.slug = any (public.ai_allowed_room_slugs())) then
    raise exception 'AI tidak aktif di kanal ini.' using errcode = 'P0001', hint = 'ai_off';
  end if;
  select value into s from public.app_settings where key = 'ai';
  if not coalesce((s ->> 'enabled')::boolean, false) then
    raise exception 'Asisten AI sedang dimatikan pengurus.' using errcode = 'P0001', hint = 'ai_off';
  end if;
  select count(*) into v_used_all from public.ai_requests
   where (created_at at time zone 'Asia/Jakarta')::date = v_today and status <> 'failed';
  select count(*) into v_used_me from public.ai_requests
   where user_id = p_user and (created_at at time zone 'Asia/Jakarta')::date = v_today and status <> 'failed';
  if v_used_all >= coalesce((s ->> 'daily_quota')::int, 0) then
    raise exception 'Kuota AI hari ini sudah habis. Coba lagi besok ya.' using errcode = 'P0001', hint = 'ai_quota';
  end if;
  if v_used_me >= coalesce((s ->> 'per_user_daily')::int, 0) then
    raise exception 'Kamu sudah memakai jatah pertanyaan AI hari ini.' using errcode = 'P0001', hint = 'ai_quota';
  end if;
  -- Batas tambahan anti-banjir: maks 3 permintaan gagal/berjalan per orang per 10 menit.
  if (select count(*) from public.ai_requests where user_id = p_user and created_at > now() - interval '10 minutes') >= 3 then
    raise exception 'Tunggu beberapa menit sebelum bertanya lagi.' using errcode = 'P0001', hint = 'ai_quota';
  end if;

  update public.messages set ai_state = 'processing' where id = m.id;
  insert into public.ai_requests (user_id, message_id, status) values (p_user, m.id, 'processing');
  return query select m.content, r.name from public.rooms r where r.id = m.room_id;
end $$;

create or replace function public.ai_finish_question(p_message uuid, p_answer text)
returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare m public.messages; v_id uuid; v_room text;
begin
  select * into m from public.messages where id = p_message for update;
  if not found or m.ai_state <> 'processing' then
    raise exception 'Status pertanyaan tidak valid.' using errcode = 'P0001';
  end if;
  perform set_config('kak.ai_insert', 'on', true);
  insert into public.messages (room_id, content, reply_to_id, is_ai, ai_answer_for)
  values (m.room_id, left(btrim(p_answer), 3800), m.id, true, m.id)
  returning id into v_id;
  perform set_config('kak.ai_insert', 'off', true);
  update public.messages set ai_state = 'answered' where id = m.id;
  update public.ai_requests set status = 'answered', finished_at = now()
   where message_id = m.id and status = 'processing';
  select slug into v_room from public.rooms where id = m.room_id;
  perform public.notify(m.user_id, 'ai_answer', 'Pertanyaanmu mendapat jawaban awal AI',
    'Mentor dan anggota lain tetap bisa menambahkan jawaban.', '/chat/' || v_room);
  return v_id;
end $$;

create or replace function public.ai_fail_question(p_message uuid, p_error text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update public.messages set ai_state = 'failed' where id = p_message and ai_state = 'processing';
  update public.ai_requests set status = 'failed', error = left(p_error, 300), finished_at = now()
   where message_id = p_message and status = 'processing';
end $$;

-- Pengaturan AI oleh pengurus / admin IT
create or replace function public.set_ai_settings(p_enabled boolean, p_daily_quota int, p_per_user_daily int)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not (public.is_tech_admin() or public.is_pengurus_level()) then
    raise exception 'Tidak diizinkan.' using errcode = '42501';
  end if;
  if p_daily_quota not between 0 and 500 or p_per_user_daily not between 0 and 20 then
    raise exception 'Kuota tidak valid (harian 0–500, per orang 0–20).';
  end if;
  insert into public.app_settings (key, value, updated_at, updated_by)
  values ('ai', jsonb_build_object('enabled', p_enabled, 'daily_quota', p_daily_quota,
          'per_user_daily', p_per_user_daily, 'max_cost_idr', 0), now(), auth.uid())
  on conflict (key) do update set value = excluded.value, updated_at = now(), updated_by = auth.uid();
  perform public.write_audit('ai.settings', 'app_settings', 'ai',
    jsonb_build_object('enabled', p_enabled, 'daily_quota', p_daily_quota, 'per_user_daily', p_per_user_daily));
end $$;

create or replace function public.set_room_ai(p_room uuid, p_enabled boolean)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare v_slug text;
begin
  if not (public.is_tech_admin() or public.is_pengurus_level()) then
    raise exception 'Tidak diizinkan.' using errcode = '42501';
  end if;
  select slug into v_slug from public.rooms where id = p_room;
  if v_slug is null then raise exception 'Kanal tidak ditemukan.'; end if;
  if p_enabled and not (v_slug = any (public.ai_allowed_room_slugs())) then
    raise exception 'AI tidak boleh diaktifkan di kanal ini (sesuai kesepakatan pengurus).';
  end if;
  update public.rooms set ai_enabled = p_enabled where id = p_room;
  perform public.write_audit(case when p_enabled then 'room.ai_on' else 'room.ai_off' end, 'room', p_room::text,
    jsonb_build_object('slug', v_slug));
end $$;

create or replace function public.ai_usage_today()
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_today date := (now() at time zone 'Asia/Jakarta')::date;
begin
  if not (public.is_tech_admin() or public.is_pengurus_level()) then
    raise exception 'Tidak diizinkan.' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'answered', (select count(*) from public.ai_requests where status = 'answered' and (created_at at time zone 'Asia/Jakarta')::date = v_today),
    'failed',   (select count(*) from public.ai_requests where status = 'failed' and (created_at at time zone 'Asia/Jakarta')::date = v_today),
    'total_answered', (select count(*) from public.ai_requests where status = 'answered'));
end $$;

-- ---------------------------------------------------------------------
-- 4. PENGUMUMAN RESMI
-- ---------------------------------------------------------------------
create table if not exists public.announcements (
  id           uuid primary key default gen_random_uuid(),
  title        text not null check (char_length(btrim(title)) between 3 and 160),
  body         text not null check (char_length(btrim(body)) between 3 and 4000),
  link_url     text check (link_url is null or link_url ~ '^(https?://|/)'),
  link_label   text check (link_label is null or char_length(link_label) <= 60),
  is_pinned    boolean not null default false,
  is_published boolean not null default true,
  created_by   uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists announcements_list_idx on public.announcements (is_pinned desc, created_at desc);
drop trigger if exists announcements_touch on public.announcements;
create trigger announcements_touch before update on public.announcements for each row execute function public.touch_updated_at();
drop trigger if exists announcements_audit on public.announcements;
create trigger announcements_audit after insert or update or delete on public.announcements for each row execute function public.audit_content_change();

-- ---------------------------------------------------------------------
-- 5. DAFTAR HADIR ("Saya ikut") + tautan pendaftaran kegiatan
-- ---------------------------------------------------------------------
alter table public.events add column if not exists registration_url text;
do $$ begin
  alter table public.events add constraint events_registration_url_check
    check (registration_url is null or registration_url ~ '^https?://');
exception when duplicate_object then null; end $$;

create table if not exists public.event_rsvps (
  id         uuid primary key default gen_random_uuid(),
  event_id   uuid not null references public.events (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade default auth.uid(),
  created_at timestamptz not null default now(),
  unique (event_id, user_id)
);

create or replace function public.event_rsvp_count(p_event uuid)
returns int language sql stable security definer set search_path = public, pg_temp as $$
  select count(*)::int from public.event_rsvps r join public.events e on e.id = r.event_id
   where r.event_id = p_event and (e.is_published or public.is_pengurus_level());
$$;

-- ---------------------------------------------------------------------
-- 6. PERMINTAAN MENTORING (tanpa NIM/dokumen; kontak opsional & dihapus saat selesai)
-- ---------------------------------------------------------------------
create table if not exists public.mentoring_requests (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid references public.profiles (id) on delete cascade default auth.uid(),
  category      text not null check (category in ('skripsi', 'penelitian', 'beasiswa', 'karier', 'teknologi', 'lainnya')),
  topic         text not null check (char_length(btrim(topic)) between 5 and 160),
  details       text not null check (char_length(btrim(details)) between 10 and 2000),
  contact       text check (contact is null or char_length(contact) <= 120),
  status        text not null default 'baru' check (status in ('baru', 'diproses', 'terhubung', 'selesai', 'dibatalkan')),
  mentor_name   text check (mentor_name is null or char_length(mentor_name) <= 120),
  pengurus_note text check (pengurus_note is null or char_length(pengurus_note) <= 1000),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists mentoring_status_idx on public.mentoring_requests (status, created_at desc);
drop trigger if exists mentoring_touch on public.mentoring_requests;
create trigger mentoring_touch before update on public.mentoring_requests for each row execute function public.touch_updated_at();

create or replace function public.mentoring_before_insert() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  new.user_id := auth.uid();
  new.status := 'baru'; new.mentor_name := null; new.pengurus_note := null;
  new.created_at := now();
  new.contact := nullif(btrim(new.contact), '');
  if (select count(*) from public.mentoring_requests
      where user_id = new.user_id and status in ('baru', 'diproses', 'terhubung')) >= 3 then
    raise exception 'Kamu masih punya 3 permintaan yang berjalan. Tunggu salah satunya selesai ya.' using errcode = 'P0001';
  end if;
  return new;
end $$;
drop trigger if exists mentoring_before_insert on public.mentoring_requests;
create trigger mentoring_before_insert before insert on public.mentoring_requests
  for each row execute function public.mentoring_before_insert();

create or replace function public.set_mentoring_status(p_id uuid, p_status text, p_mentor_name text, p_note text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare r public.mentoring_requests;
begin
  if not public.is_pengurus_level() then raise exception 'Tidak diizinkan.' using errcode = '42501'; end if;
  if p_status not in ('baru', 'diproses', 'terhubung', 'selesai', 'dibatalkan') then raise exception 'Status tidak valid.'; end if;
  select * into r from public.mentoring_requests where id = p_id for update;
  if not found then raise exception 'Permintaan tidak ditemukan.'; end if;
  update public.mentoring_requests
     set status = p_status,
         mentor_name = nullif(btrim(left(p_mentor_name, 120)), ''),
         pengurus_note = nullif(btrim(left(p_note, 1000)), ''),
         -- Kontak pribadi tidak disimpan lebih lama dari perlu.
         contact = case when p_status in ('selesai', 'dibatalkan') then null else contact end
   where id = p_id;
  if p_status is distinct from r.status then
    perform public.notify(r.user_id, 'mentoring', 'Status permintaan mentoringmu: ' || p_status,
      left(r.topic, 120), '/mentoring');
  end if;
  perform public.write_audit('mentoring.status', 'mentoring_request', p_id::text,
    jsonb_build_object('status', p_status));
end $$;

create or replace function public.cancel_mentoring_request(p_id uuid)
returns void language sql security definer set search_path = public, pg_temp as $$
  update public.mentoring_requests set status = 'dibatalkan', contact = null
   where id = p_id and user_id = auth.uid() and status in ('baru', 'diproses');
$$;

-- ---------------------------------------------------------------------
-- 7. POLLING
-- ---------------------------------------------------------------------
create table if not exists public.polls (
  id           uuid primary key default gen_random_uuid(),
  question     text not null check (char_length(btrim(question)) between 5 and 200),
  description  text check (description is null or char_length(description) <= 500),
  is_open      boolean not null default true,
  closes_at    timestamptz,
  is_published boolean not null default true,
  created_by   uuid references public.profiles (id) on delete set null default auth.uid(),
  created_at   timestamptz not null default now()
);
create table if not exists public.poll_options (
  id         uuid primary key default gen_random_uuid(),
  poll_id    uuid not null references public.polls (id) on delete cascade,
  label      text not null check (char_length(btrim(label)) between 1 and 120),
  sort_order int not null default 0
);
create index if not exists poll_options_poll_idx on public.poll_options (poll_id, sort_order);
create table if not exists public.poll_votes (
  id         uuid primary key default gen_random_uuid(),
  poll_id    uuid not null references public.polls (id) on delete cascade,
  option_id  uuid not null references public.poll_options (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (poll_id, user_id)
);
drop trigger if exists polls_audit on public.polls;
create trigger polls_audit after insert or update or delete on public.polls for each row execute function public.audit_content_change();

create or replace function public.poll_is_open(p_poll uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.polls where id = p_poll and is_published and is_open
                 and (closes_at is null or closes_at > now()));
$$;

create or replace function public.vote_poll(p_poll uuid, p_option uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if auth.uid() is null or not public.is_active_user() then raise exception 'Silakan masuk terlebih dahulu.' using errcode = '42501'; end if;
  if not public.poll_is_open(p_poll) then raise exception 'Polling ini sudah ditutup.'; end if;
  if not exists (select 1 from public.poll_options where id = p_option and poll_id = p_poll) then
    raise exception 'Pilihan tidak valid.';
  end if;
  insert into public.poll_votes (poll_id, option_id, user_id) values (p_poll, p_option, auth.uid())
  on conflict (poll_id, user_id) do update set option_id = excluded.option_id, created_at = now();
end $$;

create or replace function public.poll_results(p_poll uuid)
returns table (option_id uuid, votes int)
language sql stable security definer set search_path = public, pg_temp as $$
  select o.id, (select count(*)::int from public.poll_votes v where v.option_id = o.id)
    from public.poll_options o join public.polls p on p.id = o.poll_id
   where o.poll_id = p_poll and (p.is_published or public.is_pengurus_level())
   order by o.sort_order;
$$;

-- ---------------------------------------------------------------------
-- 8. SERTIFIKAT KEGIATAN (kode hadir + nomor unik + verifikasi publik)
-- ---------------------------------------------------------------------
alter table public.events add column if not exists cert_enabled boolean not null default false;
alter table public.events add column if not exists cert_template_url text;
alter table public.events add column if not exists cert_signers jsonb not null default '[]'::jsonb;
do $$ begin
  alter table public.events add constraint events_cert_signers_array check (jsonb_typeof(cert_signers) = 'array' and jsonb_array_length(cert_signers) <= 3);
exception when duplicate_object then null; end $$;

-- Kode hadir disimpan sebagai hash di tabel terpisah yang TIDAK bisa dibaca publik.
create table if not exists public.event_cert_codes (
  event_id    uuid primary key references public.events (id) on delete cascade,
  code_hash   text not null,
  valid_until timestamptz not null,
  updated_by  uuid references public.profiles (id) on delete set null,
  updated_at  timestamptz not null default now()
);

create table if not exists public.certificates (
  id           uuid primary key default gen_random_uuid(),
  serial       text not null unique,
  event_id     uuid not null references public.events (id) on delete restrict,
  user_id      uuid references public.profiles (id) on delete set null,
  name_on_cert text not null check (char_length(btrim(name_on_cert)) between 3 and 100),
  issued_at    timestamptz not null default now(),
  unique (event_id, user_id)
);

create table if not exists public.cert_attempts (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists cert_attempts_user_idx on public.cert_attempts (user_id, created_at desc);

create or replace function public.cert_hash(p_code text) returns text
language sql immutable as $$
  select encode(sha256(convert_to('kak-connect:' || upper(btrim(p_code)), 'UTF8')), 'hex')
$$;

create or replace function public.set_cert_code(p_event uuid, p_code text, p_hours int)
returns timestamptz language plpgsql security definer set search_path = public, pg_temp as $$
declare v_until timestamptz;
begin
  if not public.is_pengurus_level() then raise exception 'Tidak diizinkan.' using errcode = '42501'; end if;
  if p_code !~ '^[A-Za-z0-9]{4,32}$' then raise exception 'Kode hadir 4–32 huruf/angka tanpa spasi.'; end if;
  if p_hours not between 1 and 168 then raise exception 'Masa berlaku 1–168 jam.'; end if;
  v_until := now() + make_interval(hours => p_hours);
  insert into public.event_cert_codes (event_id, code_hash, valid_until, updated_by)
  values (p_event, public.cert_hash(p_code), v_until, auth.uid())
  on conflict (event_id) do update set code_hash = excluded.code_hash, valid_until = excluded.valid_until,
    updated_by = auth.uid(), updated_at = now();
  perform public.write_audit('certificate.code_set', 'event', p_event::text, jsonb_build_object('valid_until', v_until));
  return v_until;
end $$;

create or replace function public.clear_cert_code(p_event uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.is_pengurus_level() then raise exception 'Tidak diizinkan.' using errcode = '42501'; end if;
  delete from public.event_cert_codes where event_id = p_event;
  perform public.write_audit('certificate.code_clear', 'event', p_event::text, '{}'::jsonb);
end $$;

-- Mengembalikan jsonb (bukan raise) agar percobaan gagal tetap tercatat untuk batas percobaan.
create or replace function public.claim_certificate(p_event uuid, p_code text, p_name text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare e public.events; c public.event_cert_codes; v_cert public.certificates; v_name text; v_serial text;
begin
  if auth.uid() is null or not public.is_active_user() then
    return jsonb_build_object('ok', false, 'error', 'Silakan masuk terlebih dahulu.');
  end if;
  select * into v_cert from public.certificates where event_id = p_event and user_id = auth.uid();
  if found then
    return jsonb_build_object('ok', true, 'serial', v_cert.serial, 'already', true);
  end if;
  if (select count(*) from public.cert_attempts where user_id = auth.uid() and created_at > now() - interval '10 minutes') >= 5 then
    return jsonb_build_object('ok', false, 'error', 'Terlalu banyak percobaan. Tunggu 10 menit lalu coba lagi.');
  end if;
  select * into e from public.events where id = p_event and is_published and cert_enabled;
  if not found then return jsonb_build_object('ok', false, 'error', 'Sertifikat belum tersedia untuk kegiatan ini.'); end if;
  select * into c from public.event_cert_codes where event_id = p_event;
  if not found or c.valid_until < now() or c.code_hash <> public.cert_hash(coalesce(p_code, '')) then
    insert into public.cert_attempts (user_id) values (auth.uid());
    return jsonb_build_object('ok', false, 'error', 'Kode hadir salah atau sudah kedaluwarsa.');
  end if;
  v_name := regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g');
  if char_length(v_name) not between 3 and 100 then
    return jsonb_build_object('ok', false, 'error', 'Nama di sertifikat harus 3–100 karakter.');
  end if;
  v_serial := 'KAK-' || to_char(e.event_date, 'YYYY') || '-' ||
              upper(left(e.kind, 1)) || coalesce(lpad(e.number::text, 2, '0'), '00') || '-' ||
              upper(left(replace(gen_random_uuid()::text, '-', ''), 8));
  insert into public.certificates (serial, event_id, user_id, name_on_cert)
  values (v_serial, p_event, auth.uid(), v_name) returning * into v_cert;
  -- Mengambil sertifikat = hadir; catat juga di daftar hadir.
  insert into public.event_rsvps (event_id, user_id) values (p_event, auth.uid()) on conflict do nothing;
  return jsonb_build_object('ok', true, 'serial', v_cert.serial, 'already', false);
end $$;

-- Data yang dibutuhkan untuk mencetak sertifikat milik sendiri (atau pengurus).
create or replace function public.certificate_print_data(p_serial text)
returns table (serial text, name_on_cert text, issued_at timestamptz, event_title text, event_subtitle text,
               event_kind text, event_number int, event_date date, template_url text, signers jsonb)
language sql stable security definer set search_path = public, pg_temp as $$
  select c.serial, c.name_on_cert, c.issued_at, e.title, e.subtitle, e.kind, e.number, e.event_date,
         e.cert_template_url, e.cert_signers
    from public.certificates c join public.events e on e.id = c.event_id
   where c.serial = upper(btrim(p_serial)) and (c.user_id = auth.uid() or public.is_pengurus_level());
$$;

-- Verifikasi publik: siapa pun bisa memeriksa keaslian dari nomor/QR sertifikat.
create or replace function public.verify_certificate(p_serial text)
returns table (serial text, name_on_cert text, issued_at timestamptz, event_title text, event_kind text,
               event_number int, event_date date, event_slug text)
language sql stable security definer set search_path = public, pg_temp as $$
  select c.serial, c.name_on_cert, c.issued_at, e.title, e.kind, e.number, e.event_date, e.slug
    from public.certificates c join public.events e on e.id = c.event_id
   where c.serial = upper(btrim(p_serial));
$$;

create or replace function public.event_cert_status(p_event uuid)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not public.is_pengurus_level() then raise exception 'Tidak diizinkan.' using errcode = '42501'; end if;
  return jsonb_build_object(
    'issued', (select count(*) from public.certificates where event_id = p_event),
    'rsvps', (select count(*) from public.event_rsvps where event_id = p_event),
    'code_valid_until', (select valid_until from public.event_cert_codes where event_id = p_event));
end $$;

-- ---------------------------------------------------------------------
-- 9. HAK AKSES TABEL & RLS
-- ---------------------------------------------------------------------
revoke all on public.ai_consents, public.ai_requests, public.notifications, public.announcements,
  public.event_rsvps, public.mentoring_requests, public.polls, public.poll_options, public.poll_votes,
  public.event_cert_codes, public.certificates, public.cert_attempts
  from anon, authenticated;

grant select, insert (adult_confirmed) on public.ai_consents to authenticated;
grant select on public.ai_requests to authenticated;
grant select, update (read_at) on public.notifications to authenticated;
grant select on public.announcements to anon, authenticated;
grant insert, update, delete on public.announcements to authenticated;
grant select, delete on public.event_rsvps to authenticated;
grant insert (event_id) on public.event_rsvps to authenticated;
grant select on public.mentoring_requests to authenticated;
grant insert (category, topic, details, contact) on public.mentoring_requests to authenticated;
grant select on public.polls, public.poll_options to anon, authenticated;
grant insert, update, delete on public.polls, public.poll_options to authenticated;
grant select on public.poll_votes to authenticated;
grant select on public.event_cert_codes to authenticated;
grant select on public.certificates to authenticated;
grant update (name_on_cert) on public.certificates to authenticated;

alter table public.ai_consents        enable row level security;
alter table public.ai_requests        enable row level security;
alter table public.notifications      enable row level security;
alter table public.announcements      enable row level security;
alter table public.event_rsvps        enable row level security;
alter table public.mentoring_requests enable row level security;
alter table public.polls              enable row level security;
alter table public.poll_options       enable row level security;
alter table public.poll_votes         enable row level security;
alter table public.event_cert_codes   enable row level security;
alter table public.certificates       enable row level security;
alter table public.cert_attempts      enable row level security;

create policy ai_consents_select on public.ai_consents for select to authenticated using (user_id = auth.uid());
create policy ai_consents_insert on public.ai_consents for insert to authenticated
  with check (user_id = auth.uid() and public.is_active_user());

create policy ai_requests_select on public.ai_requests for select to authenticated
  using (user_id = auth.uid() or public.is_tech_admin() or public.is_pengurus_level());

create policy notifications_select on public.notifications for select to authenticated using (user_id = auth.uid());
create policy notifications_update on public.notifications for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy announcements_read on public.announcements for select
  using (is_published or public.is_pengurus_level());
create policy announcements_write on public.announcements for all to authenticated
  using (public.is_pengurus_level() and public.is_active_user())
  with check (public.is_pengurus_level() and public.is_active_user());

create policy rsvps_select on public.event_rsvps for select to authenticated
  using (user_id = auth.uid() or public.is_pengurus_level());
create policy rsvps_insert on public.event_rsvps for insert to authenticated
  with check (user_id = auth.uid() and public.is_active_user() and exists (
    select 1 from public.events e where e.id = event_id and e.is_published
      and e.event_date >= (now() at time zone 'Asia/Jakarta')::date));
create policy rsvps_delete on public.event_rsvps for delete to authenticated using (user_id = auth.uid());

create policy mentoring_select on public.mentoring_requests for select to authenticated
  using (user_id = auth.uid() or public.is_pengurus_level());
create policy mentoring_insert on public.mentoring_requests for insert to authenticated
  with check (public.is_active_user());

create policy polls_read on public.polls for select using (is_published or public.is_pengurus_level());
create policy polls_write on public.polls for all to authenticated
  using (public.is_pengurus_level() and public.is_active_user())
  with check (public.is_pengurus_level() and public.is_active_user());
create policy poll_options_read on public.poll_options for select
  using (exists (select 1 from public.polls p where p.id = poll_id and (p.is_published or public.is_pengurus_level())));
create policy poll_options_write on public.poll_options for all to authenticated
  using (public.is_pengurus_level() and public.is_active_user())
  with check (public.is_pengurus_level() and public.is_active_user());
create policy poll_votes_select on public.poll_votes for select to authenticated using (user_id = auth.uid());

create policy cert_codes_select on public.event_cert_codes for select to authenticated using (public.is_pengurus_level());

create policy certificates_select on public.certificates for select to authenticated
  using (user_id = auth.uid() or public.is_pengurus_level());
create policy certificates_update on public.certificates for update to authenticated
  using (public.is_pengurus_level()) with check (public.is_pengurus_level());
-- cert_attempts: tidak ada policy → tidak bisa dibaca/ditulis langsung.

-- ---------------------------------------------------------------------
-- 10. HAK EKSEKUSI FUNGSI
-- ---------------------------------------------------------------------
revoke execute on function
  public.ai_allowed_room_slugs(), public.ai_setting_enabled(),
  public.notify(uuid, text, text, text, text), public.mark_notifications_read(uuid[]),
  public.forum_replies_notify(), public.membership_notify(), public.mentoring_before_insert(),
  public.ai_claim_question(uuid, uuid), public.ai_finish_question(uuid, text), public.ai_fail_question(uuid, text),
  public.set_ai_settings(boolean, int, int), public.set_room_ai(uuid, boolean), public.ai_usage_today(),
  public.event_rsvp_count(uuid), public.set_mentoring_status(uuid, text, text, text), public.cancel_mentoring_request(uuid),
  public.poll_is_open(uuid), public.vote_poll(uuid, uuid), public.poll_results(uuid),
  public.cert_hash(text), public.set_cert_code(uuid, text, int), public.clear_cert_code(uuid),
  public.claim_certificate(uuid, text, text), public.certificate_print_data(text), public.verify_certificate(text),
  public.event_cert_status(uuid)
  from public, anon, authenticated;

grant execute on function public.ai_allowed_room_slugs(), public.ai_setting_enabled(),
  public.event_rsvp_count(uuid), public.poll_is_open(uuid), public.poll_results(uuid), public.verify_certificate(text)
  to anon, authenticated;
grant execute on function public.mark_notifications_read(uuid[]),
  public.set_ai_settings(boolean, int, int), public.set_room_ai(uuid, boolean), public.ai_usage_today(),
  public.set_mentoring_status(uuid, text, text, text), public.cancel_mentoring_request(uuid),
  public.vote_poll(uuid, uuid), public.set_cert_code(uuid, text, int), public.clear_cert_code(uuid),
  public.claim_certificate(uuid, text, text), public.certificate_print_data(text), public.event_cert_status(uuid)
  to authenticated;
-- Fungsi server AI: hanya kunci rahasia (service_role) di Netlify.
grant execute on function public.ai_claim_question(uuid, uuid), public.ai_finish_question(uuid, text),
  public.ai_fail_question(uuid, text) to service_role;

-- ---------------------------------------------------------------------
-- 11. REALTIME: lonceng notifikasi & status pertanyaan AI
-- ---------------------------------------------------------------------
do $$ begin
  alter publication supabase_realtime add table public.notifications;
exception when duplicate_object then null; end $$;
