-- =====================================================================
-- KAK Connect — Tahap 1: skema inti, RLS, dan fungsi server
-- Prinsip:
--   * Semua otorisasi ditegakkan di database (RLS + fungsi SECURITY DEFINER).
--   * Hak tabel default Supabase dicabut, lalu diberikan per kolom seperlunya.
--   * Role TIDAK pernah dibaca dari metadata Google / JWT; hanya dari
--     tabel role_assignments yang hanya bisa diubah lewat fungsi terotorisasi.
--   * Tidak ada tabel/bucket untuk dokumen beasiswa.
-- =====================================================================

-- ---------- Tipe ----------
create type public.app_role as enum
  ('member', 'mentor', 'moderator', 'pengurus', 'admin_it', 'superadmin');
create type public.room_access as enum ('public', 'member', 'pengurus');
create type public.report_status as enum ('open', 'resolved', 'dismissed');
create type public.membership_status as enum ('pending', 'approved', 'rejected', 'cancelled');

-- ---------- Profil ----------
create table public.profiles (
  id                 uuid primary key references auth.users (id) on delete cascade,
  display_name       text not null check (char_length(btrim(display_name)) between 1 and 60),
  avatar_mode        text not null default 'initials'
                     check (avatar_mode in ('google', 'upload', 'initials')),
  google_avatar_url  text check (google_avatar_url is null or google_avatar_url ~ '^https://'),
  uploaded_avatar_path text check (uploaded_avatar_path is null or char_length(uploaded_avatar_path) <= 200),
  bio                text check (bio is null or char_length(bio) <= 280),
  profile_visibility text not null default 'public'
                     check (profile_visibility in ('public', 'private')),
  is_suspended       boolean not null default false,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

-- ---------- Role ----------
create table public.role_assignments (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null references public.profiles (id) on delete cascade,
  role        public.app_role not null,
  division    text check (division is null or char_length(division) <= 60),
  note        text check (note is null or char_length(note) <= 300),
  granted_by  uuid references public.profiles (id) on delete set null,
  granted_at  timestamptz not null default now(),
  revoked_by  uuid references public.profiles (id) on delete set null,
  revoked_at  timestamptz
);
create unique index role_assignments_active_uq
  on public.role_assignments (user_id, role) where revoked_at is null;

create table public.membership_requests (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.profiles (id) on delete cascade default auth.uid(),
  message       text check (message is null or char_length(message) <= 500),
  status        public.membership_status not null default 'pending',
  created_at    timestamptz not null default now(),
  decided_by    uuid references public.profiles (id) on delete set null,
  decided_at    timestamptz,
  decision_note text check (decision_note is null or char_length(decision_note) <= 300)
);
create unique index membership_requests_one_pending
  on public.membership_requests (user_id) where status = 'pending';

-- ---------- Audit ----------
create table public.audit_logs (
  id          bigint generated always as identity primary key,
  actor_id    uuid references public.profiles (id) on delete set null,
  action      text not null,
  target_type text,
  target_id   text,
  details     jsonb not null default '{}'::jsonb,
  created_at  timestamptz not null default now()
);
create index audit_logs_created_idx on public.audit_logs (created_at desc);

-- ---------- Pengaturan ----------
create table public.app_settings (
  key        text primary key,
  value      jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid references public.profiles (id) on delete set null
);

-- ---------- Chat ----------
create table public.rooms (
  id             uuid primary key default gen_random_uuid(),
  slug           text not null unique check (slug ~ '^[a-z0-9-]{2,40}$'),
  name           text not null check (char_length(name) between 2 and 60),
  description    text check (description is null or char_length(description) <= 200),
  access         public.room_access not null default 'public',
  guest_readable boolean not null default false,
  is_active      boolean not null default true,
  ai_enabled     boolean not null default false, -- dipakai Tahap 3
  sort_order     int not null default 100,
  created_at     timestamptz not null default now(),
  check (access = 'public' or guest_readable = false)
);

create table public.messages (
  id             uuid primary key default gen_random_uuid(),
  room_id        uuid not null references public.rooms (id) on delete cascade,
  user_id        uuid references public.profiles (id) on delete set null default auth.uid(),
  content        text,
  reply_to_id    uuid references public.messages (id) on delete set null,
  created_at     timestamptz not null default now(),
  edited_at      timestamptz,
  deleted_at     timestamptz,
  deleted_by     uuid references public.profiles (id) on delete set null,
  check (deleted_at is not null or char_length(btrim(content)) between 1 and 4000)
);
create index messages_room_created_idx on public.messages (room_id, created_at desc);
create index messages_user_created_idx on public.messages (user_id, created_at desc);

create table public.message_reactions (
  -- id acak sebagai PK: payload event DELETE realtime hanya membawa PK,
  -- jadi tidak membocorkan siapa memberi reaksi pada pesan mana.
  id         uuid primary key default gen_random_uuid(),
  message_id uuid not null references public.messages (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade default auth.uid(),
  emoji      text not null check (emoji in ('👍', '❤️', '😂', '🙏', '🎉', '💡')),
  created_at timestamptz not null default now(),
  unique (message_id, user_id, emoji)
);

-- ---------- Forum ----------
create table public.forum_categories (
  id          uuid primary key default gen_random_uuid(),
  slug        text not null unique check (slug ~ '^[a-z0-9-]{2,60}$'),
  name        text not null,
  description text,
  parent_id   uuid references public.forum_categories (id) on delete restrict,
  sort_order  int not null default 100,
  is_active   boolean not null default true
);

create table public.forum_topics (
  id                uuid primary key default gen_random_uuid(),
  category_id       uuid not null references public.forum_categories (id) on delete restrict,
  user_id           uuid references public.profiles (id) on delete set null default auth.uid(),
  title             text not null check (char_length(btrim(title)) between 5 and 160),
  body              text not null check (char_length(btrim(body)) between 10 and 10000),
  is_pinned         boolean not null default false,
  is_locked         boolean not null default false,
  solution_reply_id uuid,
  reply_count       int not null default 0,
  last_activity_at  timestamptz not null default now(),
  created_at        timestamptz not null default now(),
  edited_at         timestamptz,
  deleted_at        timestamptz,
  deleted_by        uuid references public.profiles (id) on delete set null,
  search            tsvector generated always as
                    (to_tsvector('simple', coalesce(title, '') || ' ' || coalesce(body, ''))) stored
);
create index forum_topics_cat_idx on public.forum_topics (category_id, is_pinned desc, last_activity_at desc);
create index forum_topics_search_idx on public.forum_topics using gin (search);

create table public.forum_replies (
  id              uuid primary key default gen_random_uuid(),
  topic_id        uuid not null references public.forum_topics (id) on delete cascade,
  parent_reply_id uuid references public.forum_replies (id) on delete set null,
  user_id         uuid references public.profiles (id) on delete set null default auth.uid(),
  body            text not null check (char_length(btrim(body)) between 1 and 10000),
  created_at      timestamptz not null default now(),
  edited_at       timestamptz,
  deleted_at      timestamptz,
  deleted_by      uuid references public.profiles (id) on delete set null
);
create index forum_replies_topic_idx on public.forum_replies (topic_id, created_at);

alter table public.forum_topics
  add constraint forum_topics_solution_fk
  foreign key (solution_reply_id) references public.forum_replies (id) on delete set null;

-- ---------- Laporan moderasi ----------
create table public.moderation_reports (
  id              uuid primary key default gen_random_uuid(),
  reporter_id     uuid references public.profiles (id) on delete set null default auth.uid(),
  target_type     text not null check (target_type in ('message', 'forum_topic', 'forum_reply', 'profile')),
  target_id       uuid not null,
  reason          text not null check (reason in ('spam', 'pelecehan', 'data_pribadi', 'tidak_pantas', 'lainnya')),
  details         text check (details is null or char_length(details) <= 500),
  status          public.report_status not null default 'open',
  created_at      timestamptz not null default now(),
  resolved_by     uuid references public.profiles (id) on delete set null,
  resolved_at     timestamptz,
  resolution_note text check (resolution_note is null or char_length(resolution_note) <= 300),
  unique (reporter_id, target_type, target_id)
);
create index moderation_reports_status_idx on public.moderation_reports (status, created_at desc);

-- =====================================================================
-- Fungsi bantu otorisasi (SECURITY DEFINER agar tidak rekursif dengan RLS)
-- =====================================================================
create or replace function public.has_role(p_role public.app_role)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from public.role_assignments
    where user_id = auth.uid() and role = p_role and revoked_at is null
  );
$$;

create or replace function public.has_any_role(p_roles public.app_role[])
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from public.role_assignments
    where user_id = auth.uid() and role = any (p_roles) and revoked_at is null
  );
$$;

-- Admin IT sengaja TIDAK otomatis mendapat akses ruang anggota/pengurus.
create or replace function public.is_member_level() returns boolean
language sql stable as $$
  select public.has_any_role(array['member','mentor','moderator','pengurus','superadmin']::public.app_role[]);
$$;
create or replace function public.is_pengurus_level() returns boolean
language sql stable as $$
  select public.has_any_role(array['pengurus','superadmin']::public.app_role[]);
$$;
create or replace function public.is_moderator() returns boolean
language sql stable as $$
  select public.has_any_role(array['moderator','superadmin']::public.app_role[]);
$$;
create or replace function public.is_tech_admin() returns boolean
language sql stable as $$
  select public.has_any_role(array['admin_it','superadmin']::public.app_role[]);
$$;

create or replace function public.is_active_user() returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.profiles where id = auth.uid() and not is_suspended);
$$;

create or replace function public.can_read_room(p_room uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from public.rooms r
    where r.id = p_room
      and (r.is_active or public.is_tech_admin())
      and case r.access
            when 'public'   then r.guest_readable or auth.uid() is not null
            when 'member'   then public.is_member_level()
            when 'pengurus' then public.is_pengurus_level()
          end
  );
$$;

create or replace function public.can_post_room(p_room uuid)
returns boolean language sql stable security definer set search_path = public, pg_temp as $$
  select auth.uid() is not null
     and public.is_active_user()
     and exists (select 1 from public.rooms r where r.id = p_room and r.is_active)
     and public.can_read_room(p_room);
$$;

create or replace function public.my_roles()
returns public.app_role[] language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(array_agg(role order by role), '{}')
  from public.role_assignments where user_id = auth.uid() and revoked_at is null;
$$;

create or replace function public.write_audit(p_action text, p_target_type text, p_target_id text, p_details jsonb)
returns void language sql security definer set search_path = public, pg_temp as $$
  insert into public.audit_logs (actor_id, action, target_type, target_id, details)
  values (auth.uid(), p_action, p_target_type, p_target_id, coalesce(p_details, '{}'::jsonb));
$$;

-- =====================================================================
-- Trigger
-- =====================================================================
create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$ begin new.updated_at := now(); return new; end $$;
create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();

-- Profil awal dari Google/OTP. Metadata hanya dipakai sebagai NILAI AWAL
-- nama & avatar — tidak pernah untuk role.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_name   text;
  v_avatar text;
begin
  v_name := coalesce(
    nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(btrim(new.raw_user_meta_data ->> 'name'), ''),
    split_part(coalesce(new.email, 'anggota'), '@', 1)
  );
  v_avatar := coalesce(new.raw_user_meta_data ->> 'avatar_url', new.raw_user_meta_data ->> 'picture');
  if v_avatar is not null and v_avatar !~ '^https://' then v_avatar := null; end if;

  insert into public.profiles (id, display_name, google_avatar_url, avatar_mode)
  values (new.id, left(v_name, 60), v_avatar, case when v_avatar is null then 'initials' else 'google' end)
  on conflict (id) do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Anti-spam & integritas pesan
create or replace function public.messages_before_insert() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  new.user_id    := auth.uid();
  new.created_at := now();
  new.edited_at  := null;
  new.deleted_at := null;
  new.deleted_by := null;
  new.content    := btrim(new.content);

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
create trigger messages_before_insert before insert on public.messages
  for each row execute function public.messages_before_insert();

create or replace function public.messages_before_update() returns trigger
language plpgsql as $$
begin
  -- Pengguna biasa hanya boleh mengubah isi (dibatasi oleh column grant + RLS).
  if new.deleted_at is null and new.content is distinct from old.content then
    new.content   := btrim(new.content);
    new.edited_at := now();
  end if;
  return new;
end $$;
create trigger messages_before_update before update on public.messages
  for each row execute function public.messages_before_update();

-- Forum
create or replace function public.forum_rate_limit(p_user uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if (select count(*) from public.forum_topics where user_id = p_user and created_at > now() - interval '10 minutes')
   + (select count(*) from public.forum_replies where user_id = p_user and created_at > now() - interval '10 minutes') >= 15 then
    raise exception 'Terlalu banyak tulisan dalam waktu singkat. Coba lagi nanti.' using errcode = 'P0001', hint = 'rate_limit';
  end if;
end $$;

create or replace function public.forum_topics_before_insert() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  new.user_id := auth.uid();
  new.created_at := now(); new.last_activity_at := now();
  new.is_pinned := false; new.is_locked := false; new.solution_reply_id := null;
  new.reply_count := 0; new.deleted_at := null; new.deleted_by := null; new.edited_at := null;
  new.title := btrim(new.title); new.body := btrim(new.body);
  perform public.forum_rate_limit(new.user_id);
  return new;
end $$;
create trigger forum_topics_before_insert before insert on public.forum_topics
  for each row execute function public.forum_topics_before_insert();

create or replace function public.forum_topics_before_update() returns trigger
language plpgsql as $$
begin
  if new.title is distinct from old.title or new.body is distinct from old.body then
    new.edited_at := now();
  end if;
  return new;
end $$;
create trigger forum_topics_before_update before update on public.forum_topics
  for each row execute function public.forum_topics_before_update();

create or replace function public.forum_replies_before_insert() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  new.user_id := auth.uid(); new.created_at := now();
  new.deleted_at := null; new.deleted_by := null; new.edited_at := null;
  new.body := btrim(new.body);
  if new.parent_reply_id is not null and not exists (
    select 1 from public.forum_replies r where r.id = new.parent_reply_id and r.topic_id = new.topic_id
  ) then
    raise exception 'Balasan induk tidak ada di topik ini.' using errcode = '22023';
  end if;
  perform public.forum_rate_limit(new.user_id);
  return new;
end $$;
create trigger forum_replies_before_insert before insert on public.forum_replies
  for each row execute function public.forum_replies_before_insert();

create or replace function public.forum_replies_after_insert() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update public.forum_topics
     set reply_count = reply_count + 1, last_activity_at = now()
   where id = new.topic_id;
  return null;
end $$;
create trigger forum_replies_after_insert after insert on public.forum_replies
  for each row execute function public.forum_replies_after_insert();

create or replace function public.forum_replies_before_update() returns trigger
language plpgsql as $$
begin
  if new.body is distinct from old.body then new.edited_at := now(); end if;
  return new;
end $$;
create trigger forum_replies_before_update before update on public.forum_replies
  for each row execute function public.forum_replies_before_update();

-- =====================================================================
-- Tampilan profil publik (menyembunyikan bio bila profil privat)
-- =====================================================================
create or replace view public.profile_public as
  select p.id,
         p.display_name,
         case p.avatar_mode
           when 'google' then p.google_avatar_url
           when 'upload' then p.uploaded_avatar_path
           else null
         end as avatar,
         p.avatar_mode,
         case when p.profile_visibility = 'public' or p.id = auth.uid() then p.bio end as bio,
         p.created_at
  from public.profiles p;

-- =====================================================================
-- Hak akses tabel: cabut default, berikan seperlunya
-- =====================================================================
revoke all on public.profiles, public.role_assignments, public.membership_requests,
  public.audit_logs, public.app_settings, public.rooms, public.messages,
  public.message_reactions, public.forum_categories, public.forum_topics,
  public.forum_replies, public.moderation_reports
  from anon, authenticated;
revoke all on public.profile_public from anon, authenticated;

grant select on public.profile_public to anon, authenticated;

grant select on public.profiles to authenticated;
grant update (display_name, avatar_mode, uploaded_avatar_path, bio, profile_visibility)
  on public.profiles to authenticated;

grant select on public.role_assignments to authenticated;
grant select on public.membership_requests to authenticated;
grant insert (message) on public.membership_requests to authenticated;
grant select on public.audit_logs to authenticated;
grant select on public.app_settings to authenticated;

grant select on public.rooms to anon, authenticated;
grant select on public.messages to anon, authenticated;
grant insert (room_id, content, reply_to_id) on public.messages to authenticated;
grant update (content) on public.messages to authenticated;
grant select on public.message_reactions to anon, authenticated;
grant insert (message_id, emoji) on public.message_reactions to authenticated;
grant delete on public.message_reactions to authenticated;

grant select on public.forum_categories to anon, authenticated;
grant select on public.forum_topics to anon, authenticated;
grant insert (category_id, title, body) on public.forum_topics to authenticated;
grant update (title, body) on public.forum_topics to authenticated;
grant select on public.forum_replies to anon, authenticated;
grant insert (topic_id, parent_reply_id, body) on public.forum_replies to authenticated;
grant update (body) on public.forum_replies to authenticated;

grant select on public.moderation_reports to authenticated;
grant insert (target_type, target_id, reason, details) on public.moderation_reports to authenticated;

-- =====================================================================
-- RLS
-- =====================================================================
alter table public.profiles            enable row level security;
alter table public.role_assignments    enable row level security;
alter table public.membership_requests enable row level security;
alter table public.audit_logs          enable row level security;
alter table public.app_settings        enable row level security;
alter table public.rooms               enable row level security;
alter table public.messages            enable row level security;
alter table public.message_reactions   enable row level security;
alter table public.forum_categories    enable row level security;
alter table public.forum_topics        enable row level security;
alter table public.forum_replies       enable row level security;
alter table public.moderation_reports  enable row level security;

-- profiles: baris lengkap hanya milik sendiri (atau moderator untuk status).
create policy profiles_select on public.profiles for select to authenticated
  using (id = auth.uid());
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- role_assignments: lihat milik sendiri; pengurus/superadmin/admin IT melihat semua.
create policy roles_select on public.role_assignments for select to authenticated
  using (user_id = auth.uid() or public.is_pengurus_level() or public.is_tech_admin());

-- membership_requests
create policy membership_select on public.membership_requests for select to authenticated
  using (user_id = auth.uid() or public.is_pengurus_level());
create policy membership_insert on public.membership_requests for insert to authenticated
  with check (user_id = auth.uid() and status = 'pending' and public.is_active_user()
              and not public.is_member_level());

-- audit: superadmin & admin IT
create policy audit_select on public.audit_logs for select to authenticated
  using (public.is_tech_admin());

create policy settings_select on public.app_settings for select to authenticated using (true);

-- rooms: hanya ruang yang boleh dibaca
create policy rooms_select on public.rooms for select to anon, authenticated
  using (public.can_read_room(id));

-- messages
create policy messages_select on public.messages for select to anon, authenticated
  using (public.can_read_room(room_id));
create policy messages_insert on public.messages for insert to authenticated
  with check (public.can_post_room(room_id));
create policy messages_update_own on public.messages for update to authenticated
  using (user_id = auth.uid() and deleted_at is null
         and created_at > now() - interval '15 minutes' and public.can_post_room(room_id))
  with check (user_id = auth.uid() and deleted_at is null);

-- reactions
create policy reactions_select on public.message_reactions for select to anon, authenticated
  using (exists (select 1 from public.messages m where m.id = message_id and public.can_read_room(m.room_id)));
create policy reactions_insert on public.message_reactions for insert to authenticated
  with check (user_id = auth.uid() and exists (
    select 1 from public.messages m
    where m.id = message_id and m.deleted_at is null and public.can_post_room(m.room_id)));
create policy reactions_delete_own on public.message_reactions for delete to authenticated
  using (user_id = auth.uid());

-- forum (publik untuk dibaca)
create policy forum_categories_select on public.forum_categories for select to anon, authenticated
  using (is_active or public.is_tech_admin());
create policy forum_topics_select on public.forum_topics for select to anon, authenticated
  using (deleted_at is null or public.is_moderator());
create policy forum_topics_insert on public.forum_topics for insert to authenticated
  with check (public.is_active_user() and exists (
    select 1 from public.forum_categories c where c.id = category_id and c.is_active));
create policy forum_topics_update_own on public.forum_topics for update to authenticated
  using (user_id = auth.uid() and deleted_at is null and not is_locked and public.is_active_user())
  with check (user_id = auth.uid());
create policy forum_replies_select on public.forum_replies for select to anon, authenticated
  using (exists (select 1 from public.forum_topics t
                 where t.id = topic_id and (t.deleted_at is null or public.is_moderator())));
create policy forum_replies_insert on public.forum_replies for insert to authenticated
  with check (public.is_active_user() and exists (
    select 1 from public.forum_topics t
    where t.id = topic_id and t.deleted_at is null and not t.is_locked));
create policy forum_replies_update_own on public.forum_replies for update to authenticated
  using (user_id = auth.uid() and deleted_at is null and public.is_active_user()
         and exists (select 1 from public.forum_topics t where t.id = topic_id and not t.is_locked))
  with check (user_id = auth.uid());

-- laporan
create policy reports_select on public.moderation_reports for select to authenticated
  using (reporter_id = auth.uid() or public.is_moderator());
create policy reports_insert on public.moderation_reports for insert to authenticated
  with check (reporter_id = auth.uid() and status = 'open' and public.is_active_user());

-- =====================================================================
-- Fungsi aksi (RPC). Semua memeriksa izin di dalam dan menulis audit.
-- =====================================================================
create or replace function public.delete_message(p_message uuid, p_reason text default null)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare m public.messages;
begin
  select * into m from public.messages where id = p_message for update;
  if not found or m.deleted_at is not null then
    raise exception 'Pesan tidak ditemukan.' using errcode = 'P0002';
  end if;
  if m.user_id = auth.uid() and public.can_read_room(m.room_id) then
    null; -- pemilik menghapus pesannya sendiri
  elsif public.is_moderator() and public.can_read_room(m.room_id) then
    perform public.write_audit('message.delete_by_moderator', 'message', m.id::text,
      jsonb_build_object('room_id', m.room_id, 'author_id', m.user_id, 'reason', left(p_reason, 300)));
  else
    raise exception 'Tidak diizinkan.' using errcode = '42501';
  end if;
  update public.messages
     set content = null, deleted_at = now(), deleted_by = auth.uid()
   where id = m.id;
  delete from public.message_reactions where message_id = m.id;
end $$;

create or replace function public.set_user_suspended(p_user uuid, p_suspended boolean, p_reason text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.is_moderator() then raise exception 'Tidak diizinkan.' using errcode = '42501'; end if;
  if p_user = auth.uid() then raise exception 'Tidak bisa menangguhkan diri sendiri.'; end if;
  if exists (select 1 from public.role_assignments where user_id = p_user and role = 'superadmin' and revoked_at is null)
     and not public.has_role('superadmin') then
    raise exception 'Tidak diizinkan.' using errcode = '42501';
  end if;
  update public.profiles set is_suspended = p_suspended where id = p_user;
  perform public.write_audit(case when p_suspended then 'user.suspend' else 'user.unsuspend' end,
    'profile', p_user::text, jsonb_build_object('reason', left(p_reason, 300)));
end $$;

create or replace function public.resolve_report(p_report uuid, p_status public.report_status, p_note text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.is_moderator() then raise exception 'Tidak diizinkan.' using errcode = '42501'; end if;
  if p_status = 'open' then raise exception 'Status tidak valid.'; end if;
  update public.moderation_reports
     set status = p_status, resolved_by = auth.uid(), resolved_at = now(), resolution_note = left(p_note, 300)
   where id = p_report;
  perform public.write_audit('report.' || p_status::text, 'moderation_report', p_report::text,
    jsonb_build_object('note', left(p_note, 300)));
end $$;

create or replace function public.decide_membership(p_request uuid, p_approve boolean, p_note text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare r public.membership_requests;
begin
  if not public.is_pengurus_level() then raise exception 'Tidak diizinkan.' using errcode = '42501'; end if;
  select * into r from public.membership_requests where id = p_request and status = 'pending' for update;
  if not found then raise exception 'Permohonan tidak ditemukan atau sudah diputuskan.'; end if;
  update public.membership_requests
     set status = case when p_approve then 'approved' else 'rejected' end::public.membership_status,
         decided_by = auth.uid(), decided_at = now(), decision_note = left(p_note, 300)
   where id = r.id;
  if p_approve then
    insert into public.role_assignments (user_id, role, granted_by, note)
    values (r.user_id, 'member', auth.uid(), 'Disetujui dari permohonan keanggotaan')
    on conflict do nothing;
  end if;
  perform public.write_audit(case when p_approve then 'membership.approve' else 'membership.reject' end,
    'profile', r.user_id::text, jsonb_build_object('request_id', r.id, 'note', left(p_note, 300)));
end $$;

create or replace function public.cancel_my_membership_request()
returns void language sql security definer set search_path = public, pg_temp as $$
  update public.membership_requests set status = 'cancelled'
  where user_id = auth.uid() and status = 'pending';
$$;

create or replace function public.assign_role(p_user uuid, p_role public.app_role, p_division text default null, p_note text default null)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.has_role('superadmin') then
    -- Pengurus hanya boleh memberi role 'member' (setara persetujuan keanggotaan).
    if not (p_role = 'member' and public.is_pengurus_level()) then
      raise exception 'Hanya superadmin yang dapat menetapkan role ini.' using errcode = '42501';
    end if;
  end if;
  if not exists (select 1 from public.profiles where id = p_user) then
    raise exception 'Pengguna tidak ditemukan.';
  end if;
  insert into public.role_assignments (user_id, role, division, note, granted_by)
  values (p_user, p_role, left(p_division, 60), left(p_note, 300), auth.uid())
  on conflict do nothing;
  perform public.write_audit('role.assign', 'profile', p_user::text,
    jsonb_build_object('role', p_role, 'division', p_division, 'note', left(p_note, 300)));
end $$;

create or replace function public.revoke_role(p_user uuid, p_role public.app_role, p_note text default null)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.has_role('superadmin') then
    if not (p_role = 'member' and public.is_pengurus_level()) then
      raise exception 'Hanya superadmin yang dapat mencabut role ini.' using errcode = '42501';
    end if;
  end if;
  if p_role = 'superadmin' and (
    select count(*) from public.role_assignments where role = 'superadmin' and revoked_at is null) <= 1 then
    raise exception 'Tidak bisa mencabut superadmin terakhir.';
  end if;
  update public.role_assignments
     set revoked_at = now(), revoked_by = auth.uid(),
         note = coalesce(note, '') || case when p_note is null then '' else ' | Dicabut: ' || left(p_note, 200) end
   where user_id = p_user and role = p_role and revoked_at is null;
  perform public.write_audit('role.revoke', 'profile', p_user::text,
    jsonb_build_object('role', p_role, 'note', left(p_note, 300)));
end $$;

create or replace function public.set_room_active(p_room uuid, p_active boolean)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.is_tech_admin() then raise exception 'Tidak diizinkan.' using errcode = '42501'; end if;
  update public.rooms set is_active = p_active where id = p_room;
  perform public.write_audit('room.set_active', 'room', p_room::text, jsonb_build_object('active', p_active));
end $$;

create or replace function public.forum_delete_topic(p_topic uuid, p_reason text default null)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare t public.forum_topics;
begin
  select * into t from public.forum_topics where id = p_topic and deleted_at is null for update;
  if not found then raise exception 'Topik tidak ditemukan.'; end if;
  if t.user_id is distinct from auth.uid() and not public.is_moderator() then
    raise exception 'Tidak diizinkan.' using errcode = '42501';
  end if;
  update public.forum_topics set deleted_at = now(), deleted_by = auth.uid() where id = t.id;
  if t.user_id is distinct from auth.uid() then
    perform public.write_audit('forum_topic.delete_by_moderator', 'forum_topic', t.id::text,
      jsonb_build_object('author_id', t.user_id, 'reason', left(p_reason, 300)));
  end if;
end $$;

create or replace function public.forum_delete_reply(p_reply uuid, p_reason text default null)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare r public.forum_replies;
begin
  select * into r from public.forum_replies where id = p_reply and deleted_at is null for update;
  if not found then raise exception 'Balasan tidak ditemukan.'; end if;
  if r.user_id is distinct from auth.uid() and not public.is_moderator() then
    raise exception 'Tidak diizinkan.' using errcode = '42501';
  end if;
  update public.forum_replies set deleted_at = now(), deleted_by = auth.uid(), body = '[dihapus]' where id = r.id;
  update public.forum_topics set solution_reply_id = null where solution_reply_id = r.id;
  if r.user_id is distinct from auth.uid() then
    perform public.write_audit('forum_reply.delete_by_moderator', 'forum_reply', r.id::text,
      jsonb_build_object('author_id', r.user_id, 'reason', left(p_reason, 300)));
  end if;
end $$;

create or replace function public.forum_set_flags(p_topic uuid, p_pinned boolean, p_locked boolean)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if not public.is_moderator() then raise exception 'Tidak diizinkan.' using errcode = '42501'; end if;
  update public.forum_topics set is_pinned = p_pinned, is_locked = p_locked where id = p_topic;
  perform public.write_audit('forum_topic.flags', 'forum_topic', p_topic::text,
    jsonb_build_object('pinned', p_pinned, 'locked', p_locked));
end $$;

create or replace function public.forum_mark_solution(p_topic uuid, p_reply uuid)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare t public.forum_topics;
begin
  select * into t from public.forum_topics where id = p_topic and deleted_at is null;
  if not found then raise exception 'Topik tidak ditemukan.'; end if;
  if t.user_id is distinct from auth.uid() and not public.is_moderator() then
    raise exception 'Hanya pembuat topik atau moderator.' using errcode = '42501';
  end if;
  if p_reply is not null and not exists (
    select 1 from public.forum_replies where id = p_reply and topic_id = p_topic and deleted_at is null) then
    raise exception 'Balasan tidak valid.';
  end if;
  update public.forum_topics set solution_reply_id = p_reply where id = p_topic;
end $$;

-- Daftar pengguna untuk dashboard (nama + role), hanya untuk pengurus/admin.
create or replace function public.admin_list_users(p_search text default null)
returns table (id uuid, display_name text, is_suspended boolean, roles public.app_role[], created_at timestamptz)
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not (public.is_pengurus_level() or public.is_tech_admin() or public.is_moderator()) then
    raise exception 'Tidak diizinkan.' using errcode = '42501';
  end if;
  return query
    select p.id, p.display_name, p.is_suspended,
           coalesce((select array_agg(ra.role order by ra.role) from public.role_assignments ra
                     where ra.user_id = p.id and ra.revoked_at is null), '{}'),
           p.created_at
    from public.profiles p
    where p_search is null or p.display_name ilike '%' || replace(replace(p_search, '%', ''), '_', '') || '%'
    order by p.created_at desc
    limit 100;
end $$;

-- Metadata ruang untuk admin (tanpa isi pesan)
create or replace function public.admin_list_rooms()
returns table (id uuid, slug text, name text, access public.room_access, guest_readable boolean,
               is_active boolean, ai_enabled boolean, sort_order int)
language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  if not (public.is_tech_admin() or public.is_pengurus_level()) then
    raise exception 'Tidak diizinkan.' using errcode = '42501';
  end if;
  return query select r.id, r.slug, r.name, r.access, r.guest_readable, r.is_active, r.ai_enabled, r.sort_order
               from public.rooms r order by r.sort_order, r.name;
end $$;

-- Statistik agregat nyata (tanpa angka karangan)
create or replace function public.community_stats()
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'users', (select count(*) from public.profiles),
    'members', (select count(distinct user_id) from public.role_assignments where role = 'member' and revoked_at is null),
    'topics', (select count(*) from public.forum_topics where deleted_at is null),
    'messages_7d', (select count(*) from public.messages where created_at > now() - interval '7 days' and deleted_at is null)
  );
$$;

-- Batasi eksekusi fungsi
revoke execute on all functions in schema public from public, anon;
grant execute on function
  public.has_role(public.app_role), public.has_any_role(public.app_role[]),
  public.is_member_level(), public.is_pengurus_level(), public.is_moderator(), public.is_tech_admin(),
  public.is_active_user(), public.can_read_room(uuid), public.can_post_room(uuid)
  to anon, authenticated;
grant execute on function
  public.my_roles(), public.delete_message(uuid, text), public.set_user_suspended(uuid, boolean, text),
  public.resolve_report(uuid, public.report_status, text), public.decide_membership(uuid, boolean, text),
  public.cancel_my_membership_request(), public.assign_role(uuid, public.app_role, text, text),
  public.revoke_role(uuid, public.app_role, text), public.set_room_active(uuid, boolean),
  public.forum_delete_topic(uuid, text), public.forum_delete_reply(uuid, text),
  public.forum_set_flags(uuid, boolean, boolean), public.forum_mark_solution(uuid, uuid),
  public.admin_list_users(text), public.admin_list_rooms()
  to authenticated;
grant execute on function public.community_stats() to anon, authenticated;
revoke execute on function public.write_audit(text, text, text, jsonb) from authenticated;

-- =====================================================================
-- Realtime (Postgres Changes menghormati RLS untuk INSERT/UPDATE)
-- =====================================================================
alter publication supabase_realtime add table public.messages, public.message_reactions;

-- =====================================================================
-- Storage: avatar saja. TIDAK ada bucket untuk dokumen beasiswa.
-- =====================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 1048576, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do nothing;

create policy avatars_insert_own on storage.objects for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy avatars_update_own on storage.objects for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create policy avatars_delete_own on storage.objects for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
