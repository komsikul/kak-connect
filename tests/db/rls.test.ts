/**
 * Tes keamanan database (RLS, role, moderasi, anti-spam).
 * Menjalankan migration asli di PostgreSQL lokal + tiruan minimal Supabase.
 *
 *   TEST_PG_ADMIN_URL=postgres://postgres:postgres@localhost:5432/postgres npm run test:db
 *
 * Tanpa TEST_PG_ADMIN_URL, tes ini dilewati (bukan dianggap lulus).
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { Client } from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const ADMIN_URL = process.env.TEST_PG_ADMIN_URL;
const DB_NAME = "kak_connect_rls_test";
const root = join(__dirname, "..", "..");

let db: Client;

const U = {
  superadmin: randomUUID(),
  pengurus: randomUUID(),
  moderator: randomUUID(),
  adminIt: randomUUID(),
  member: randomUUID(),
  user: randomUUID(),
  user2: randomUUID(),
  spammer: randomUUID(),
};

/** Menjalankan query sebagai peran tertentu (null = pengunjung/anon). */
async function as<T = Record<string, unknown>>(uid: string | null, sql: string, params: unknown[] = []) {
  await db.query("begin");
  try {
    await db.query(`set local role ${uid ? "authenticated" : "anon"}`);
    await db.query("select set_config('request.jwt.claim.sub', $1, true)", [uid ?? ""]);
    const res = await db.query(sql, params);
    await db.query("commit");
    return res.rows as T[];
  } catch (e) {
    await db.query("rollback");
    throw e;
  }
}

/** Menjalankan query sebagai server (kunci rahasia / service_role). */
async function asService<T = Record<string, unknown>>(sql: string, params: unknown[] = []) {
  await db.query("begin");
  try {
    await db.query("set local role service_role");
    await db.query("select set_config('request.jwt.claim.sub', '', true)");
    const res = await db.query(sql, params);
    await db.query("commit");
    return res.rows as T[];
  } catch (e) {
    await db.query("rollback");
    throw e;
  }
}

async function roomId(slug: string) {
  const r = await db.query("select id from public.rooms where slug = $1", [slug]);
  return r.rows[0].id as string;
}

describe.skipIf(!ADMIN_URL)("Keamanan database KAK Connect", () => {
  beforeAll(async () => {
    const admin = new Client({ connectionString: ADMIN_URL });
    await admin.connect();
    await admin.query(`drop database if exists ${DB_NAME} with (force)`);
    await admin.query(`create database ${DB_NAME}`);
    await admin.end();

    const url = new URL(ADMIN_URL!);
    url.pathname = `/${DB_NAME}`;
    db = new Client({ connectionString: url.toString() });
    await db.connect();

    for (const r of ["anon", "authenticated", "service_role"]) {
      await db.query(`do $$ begin if exists (select 1 from pg_roles where rolname='${r}') then
        execute 'drop owned by ${r} cascade'; end if; end $$;`).catch(() => {});
    }
    const stub = readFileSync(join(root, "tests/db/supabase-stub.sql"), "utf8")
      .replace(/create role (\w+)([^;]*);/g, (_m, name, rest) =>
        `do $$ begin if not exists (select 1 from pg_roles where rolname='${name}') then create role ${name}${rest}; end if; end $$;`);
    await db.query(stub);
    const dir = join(root, "supabase/migrations");
    for (const f of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
      await db.query(readFileSync(join(dir, f), "utf8"));
    }

    // Pengguna uji (trigger membuat profil otomatis)
    for (const [key, id] of Object.entries(U)) {
      await db.query(
        "insert into auth.users (id, email, raw_user_meta_data) values ($1, $2, $3)",
        [id, `${key}@contoh.test`, JSON.stringify({ full_name: `Uji ${key}`, avatar_url: "https://lh3.googleusercontent.com/a/x" })],
      );
    }
    const grant = (id: string, role: string) =>
      db.query("insert into public.role_assignments (user_id, role) values ($1, $2)", [id, role]);
    await grant(U.superadmin, "superadmin");
    await grant(U.pengurus, "pengurus");
    await grant(U.moderator, "moderator");
    await grant(U.adminIt, "admin_it");
    await grant(U.member, "member");

    // Satu pesan rahasia di kanal pengurus
    const pengurusRoom = await roomId("koordinasi-pengurus");
    await as(U.pengurus, "insert into public.messages (room_id, content) values ($1, 'RAHASIA PENGURUS')", [pengurusRoom]);
    const lounge = await roomId("member-lounge");
    await as(U.member, "insert into public.messages (room_id, content) values ($1, 'halo anggota')", [lounge]);
  });

  afterAll(async () => {
    await db?.end();
  });

  it("profil dibuat dari metadata Google sebagai nilai awal", async () => {
    const rows = await as(U.user, "select display_name, avatar_mode from public.profiles where id = auth.uid()");
    expect(rows[0]).toEqual({ display_name: "Uji user", avatar_mode: "google" });
  });

  describe("Pengunjung (tanpa login)", () => {
    it("dapat membaca kanal publik tetapi tidak kanal anggota/pengurus", async () => {
      const rooms = await as<{ slug: string }>(null, "select slug from public.rooms order by sort_order");
      const slugs = rooms.map((r) => r.slug);
      expect(slugs).toContain("general-chat");
      expect(slugs).not.toContain("member-lounge");
      expect(slugs).not.toContain("koordinasi-pengurus");
      expect(slugs).not.toContain("technology-and-ai"); // nonaktif
    });

    it("tidak dapat membaca pesan pengurus walau memakai id ruang langsung", async () => {
      const id = await roomId("koordinasi-pengurus");
      const rows = await as(null, "select content from public.messages where room_id = $1", [id]);
      expect(rows).toHaveLength(0);
    });

    it("tidak dapat mengirim pesan", async () => {
      const id = await roomId("general-chat");
      await expect(as(null, "insert into public.messages (room_id, content) values ($1, 'hai')", [id])).rejects.toThrow();
    });

    it("dapat membaca forum dan kategori", async () => {
      const cats = await as(null, "select slug from public.forum_categories");
      expect(cats.length).toBeGreaterThanOrEqual(6);
    });
  });

  describe("Pengguna terdaftar biasa", () => {
    it("dapat mengirim pesan di kanal publik", async () => {
      const id = await roomId("general-chat");
      const rows = await as<{ user_id: string }>(U.user,
        "insert into public.messages (room_id, content) values ($1, '  halo semua  ') returning user_id, content", [id]);
      expect(rows[0].user_id).toBe(U.user);
    });

    it("tidak dapat memalsukan pengirim pesan", async () => {
      const id = await roomId("general-chat");
      await expect(as(U.user,
        "insert into public.messages (room_id, content, user_id) values ($1, 'palsu', $2)", [id, U.pengurus]))
        .rejects.toThrow(/permission denied/);
    });

    it("tidak dapat membaca atau menulis di kanal pengurus (akses API langsung)", async () => {
      const id = await roomId("koordinasi-pengurus");
      expect(await as(U.user, "select * from public.messages where room_id = $1", [id])).toHaveLength(0);
      expect(await as(U.user, "select * from public.messages where content like '%RAHASIA%'")).toHaveLength(0);
      await expect(as(U.user, "insert into public.messages (room_id, content) values ($1, 'masuk')", [id]))
        .rejects.toThrow(/row-level security/);
    });

    it("tidak dapat menaikkan role sendiri", async () => {
      await expect(as(U.user, "insert into public.role_assignments (user_id, role) values (auth.uid(), 'superadmin')"))
        .rejects.toThrow(/permission denied/);
      await expect(as(U.user, "select public.assign_role(auth.uid(), 'pengurus')")).rejects.toThrow(/superadmin/);
      await expect(as(U.user, "select public.assign_role(auth.uid(), 'member')")).rejects.toThrow(/superadmin/);
    });

    it("tidak dapat mencabut penangguhan atau mengubah kolom terlarang di profil", async () => {
      await expect(as(U.user, "update public.profiles set is_suspended = false where id = auth.uid()"))
        .rejects.toThrow(/permission denied/);
      const ok = await as(U.user, "update public.profiles set display_name = 'Nama Baru' where id = auth.uid() returning display_name");
      expect(ok).toHaveLength(1);
      const other = await as(U.user, "update public.profiles set display_name = 'Diretas' where id = $1 returning id", [U.user2]);
      expect(other).toHaveLength(0);
    });

    it("tidak dapat melihat audit log", async () => {
      expect(await as(U.user, "select * from public.audit_logs")).toHaveLength(0);
    });

    it("hanya dapat mengedit pesan sendiri dalam 15 menit", async () => {
      const id = await roomId("general-chat");
      const [m] = await as<{ id: string }>(U.user2, "insert into public.messages (room_id, content) values ($1, 'pesan user2') returning id", [id]);
      expect(await as(U.user, "update public.messages set content = 'diubah' where id = $1 returning id", [m.id])).toHaveLength(0);
      const own = await as<{ edited_at: string | null }>(U.user2, "update public.messages set content = 'sudah diedit' where id = $1 returning edited_at", [m.id]);
      expect(own[0].edited_at).not.toBeNull();
      await db.query("update public.messages set created_at = now() - interval '20 minutes' where id = $1", [m.id]);
      expect(await as(U.user2, "update public.messages set content = 'telat' where id = $1 returning id", [m.id])).toHaveLength(0);
    });

    it("dibatasi rate limit saat mengirim beruntun", async () => {
      const id = await roomId("academic-support");
      let blocked = false;
      for (let i = 0; i < 10; i++) {
        try {
          await as(U.spammer, "insert into public.messages (room_id, content) values ($1, $2)", [id, `spam ${i}`]);
        } catch (e) {
          blocked = /Terlalu banyak/.test(String(e));
          break;
        }
      }
      expect(blocked).toBe(true);
    });

    it("bio profil privat tidak bocor lewat profile_public", async () => {
      await as(U.user2, "update public.profiles set bio = 'bio rahasia', profile_visibility = 'private' where id = auth.uid()");
      const seenByOther = await as<{ bio: string | null }>(U.user, "select bio from public.profile_public where id = $1", [U.user2]);
      expect(seenByOther[0].bio).toBeNull();
      const seenBySelf = await as<{ bio: string | null }>(U.user2, "select bio from public.profile_public where id = auth.uid()");
      expect(seenBySelf[0].bio).toBe("bio rahasia");
    });
  });

  describe("Keanggotaan resmi", () => {
    it("alur permohonan → persetujuan pengurus → akses ruang anggota (bukan pengurus)", async () => {
      const lounge = await roomId("member-lounge");
      expect(await as(U.user, "select * from public.messages where room_id = $1", [lounge])).toHaveLength(0);

      const [req] = await as<{ id: string }>(U.user, "insert into public.membership_requests (message) values ('Saya ada di grup WA') returning id");
      await expect(as(U.user, "insert into public.membership_requests (message) values ('lagi')")).rejects.toThrow();
      await expect(as(U.user, "select public.decide_membership($1, true, 'ok')", [req.id])).rejects.toThrow(/Tidak diizinkan/);

      await as(U.pengurus, "select public.decide_membership($1, true, 'Terverifikasi di grup WA')", [req.id]);
      expect((await as(U.user, "select * from public.messages where room_id = $1", [lounge])).length).toBeGreaterThan(0);

      const pengurusRoom = await roomId("koordinasi-pengurus");
      expect(await as(U.user, "select * from public.messages where room_id = $1", [pengurusRoom])).toHaveLength(0);

      const audit = await as<{ action: string }>(U.superadmin, "select action from public.audit_logs where action = 'membership.approve'");
      expect(audit).toHaveLength(1);
    });

    it("pencabutan role langsung menutup akses", async () => {
      await as(U.pengurus, "select public.revoke_role($1, 'member', 'Tidak lagi aktif')", [U.user]);
      const lounge = await roomId("member-lounge");
      expect(await as(U.user, "select * from public.messages where room_id = $1", [lounge])).toHaveLength(0);
    });
  });

  describe("Pengurus, admin IT, moderator, superadmin", () => {
    it("pengurus dapat membaca kanal pengurus", async () => {
      const id = await roomId("koordinasi-pengurus");
      const rows = await as<{ content: string }>(U.pengurus, "select content from public.messages where room_id = $1", [id]);
      expect(rows[0].content).toBe("RAHASIA PENGURUS");
    });

    it("admin IT tidak otomatis bisa mengintip kanal privat", async () => {
      const id = await roomId("koordinasi-pengurus");
      expect(await as(U.adminIt, "select * from public.messages where room_id = $1", [id])).toHaveLength(0);
      const audit = await as(U.adminIt, "select * from public.audit_logs");
      expect(audit.length).toBeGreaterThan(0);
    });

    it("moderator dapat menghapus pesan orang lain dan tercatat di audit", async () => {
      const id = await roomId("general-chat");
      const [m] = await as<{ id: string }>(U.user2, "insert into public.messages (room_id, content) values ($1, 'pesan melanggar') returning id", [id]);
      await expect(as(U.user, "select public.delete_message($1, 'iseng')", [m.id])).rejects.toThrow(/Tidak diizinkan/);
      await as(U.moderator, "select public.delete_message($1, 'spam')", [m.id]);
      const after = await as<{ content: string | null; deleted_at: string | null }>(U.user, "select content, deleted_at from public.messages where id = $1", [m.id]);
      expect(after[0].content).toBeNull();
      expect(after[0].deleted_at).not.toBeNull();
      const audit = await as(U.superadmin, "select * from public.audit_logs where action = 'message.delete_by_moderator' and target_id = $1", [m.id]);
      expect(audit).toHaveLength(1);
    });

    it("pengguna yang ditangguhkan tidak dapat menulis", async () => {
      await as(U.moderator, "select public.set_user_suspended($1, true, 'spam berulang')", [U.user2]);
      const id = await roomId("general-chat");
      await expect(as(U.user2, "insert into public.messages (room_id, content) values ($1, 'masih bisa?')", [id]))
        .rejects.toThrow(/row-level security/);
      await as(U.moderator, "select public.set_user_suspended($1, false, 'banding diterima')", [U.user2]);
    });

    it("superadmin terakhir tidak bisa dicabut", async () => {
      await expect(as(U.superadmin, "select public.revoke_role($1, 'superadmin')", [U.superadmin]))
        .rejects.toThrow(/terakhir/);
    });
  });

  describe("Forum", () => {
    it("membuat topik, membalas, menandai solusi, dan mengunci", async () => {
      const [cat] = await as<{ id: string }>(U.user, "select id from public.forum_categories where slug = 'skripsi-tugas-akhir'");
      const [t] = await as<{ id: string; is_pinned: boolean }>(U.user,
        "insert into public.forum_topics (category_id, title, body) values ($1, 'Cara menyusun Bab 1', 'Bagaimana urutan latar belakang yang baik?') returning id, is_pinned",
        [cat.id]);
      expect(t.is_pinned).toBe(false);

      const [r] = await as<{ id: string }>(U.user2, "insert into public.forum_replies (topic_id, body) values ($1, 'Mulai dari fenomena umum ke khusus.') returning id", [t.id]);
      const [topic] = await as<{ reply_count: number }>(null, "select reply_count from public.forum_topics where id = $1", [t.id]);
      expect(topic.reply_count).toBe(1);

      await expect(as(U.user2, "select public.forum_mark_solution($1, $2)", [t.id, r.id])).rejects.toThrow();
      await as(U.user, "select public.forum_mark_solution($1, $2)", [t.id, r.id]);

      await expect(as(U.user, "update public.forum_topics set is_pinned = true where id = $1", [t.id])).rejects.toThrow(/permission denied/);
      await as(U.moderator, "select public.forum_set_flags($1, true, true)", [t.id]);
      await expect(as(U.user2, "insert into public.forum_replies (topic_id, body) values ($1, 'telat')", [t.id]))
        .rejects.toThrow(/row-level security/);
    });
  });

  describe("Laporan moderasi", () => {
    it("pelapor hanya melihat laporannya sendiri; moderator melihat semua", async () => {
      const [m] = await as<{ id: string }>(U.user, "select id from public.messages where user_id = auth.uid() limit 1");
      await as(U.user2, "insert into public.moderation_reports (target_type, target_id, reason) values ('message', $1, 'spam')", [m.id]);
      expect(await as(U.user, "select * from public.moderation_reports")).toHaveLength(0);
      expect(await as(U.user2, "select * from public.moderation_reports")).toHaveLength(1);
      expect((await as(U.moderator, "select * from public.moderation_reports")).length).toBeGreaterThan(0);
    });
  });
  describe("Tahap 2: kegiatan, program, info beasiswa", () => {
    it("data awal tersedia untuk pengunjung (webinar #1-#5, program, SEAOHUN)", async () => {
      const ev = await as<{ number: number; title: string }>(null, "select number, title from public.events order by number");
      expect(ev.map((e) => e.number)).toEqual([1, 2, 3, 4, 5]);
      expect(ev[0].title).toBe("Beyond Limits");
      expect((await as(null, "select id from public.programs")).length).toBeGreaterThanOrEqual(8);
      const sch = await as<{ deadline: string }>(null, "select deadline::text from public.scholarships");
      expect(sch).toHaveLength(1);
    });

    it("pengunjung dan pengguna biasa tidak bisa menambah atau mengubah", async () => {
      await expect(as(null, "insert into public.programs (slug, name, summary) values ('x-anon','Program X','Ringkasan X')")).rejects.toThrow();
      await expect(as(U.user, "insert into public.programs (slug, name, summary) values ('x-user','Program X','Ringkasan X')")).rejects.toThrow(/row-level security/);
      const upd = await as(U.member, "update public.events set title = 'diretas' where number = 1 returning id");
      expect(upd).toHaveLength(0);
      const del = await as(U.user, "delete from public.scholarships returning id");
      expect(del).toHaveLength(0);
    });

    it("pengurus bisa mengelola; konten tersembunyi tidak tampil ke publik; tercatat di audit", async () => {
      const [p] = await as<{ id: string }>(U.pengurus,
        "insert into public.programs (slug, name, summary, is_published) values ('draf-rahasia','Program draf','Belum diumumkan', false) returning id");
      expect(await as(null, "select id from public.programs where id = $1", [p.id])).toHaveLength(0);
      expect(await as(U.user, "select id from public.programs where id = $1", [p.id])).toHaveLength(0);
      expect(await as(U.pengurus, "select id from public.programs where id = $1", [p.id])).toHaveLength(1);
      const audit = await db.query("select action from public.audit_logs where target_id = $1", [p.id]);
      expect(audit.rows[0].action).toBe("insert_programs");
      await as(U.pengurus, "update public.events set evidence = 'terdokumentasi' where number = 2");
      await as(U.pengurus, "delete from public.programs where id = $1", [p.id]);
    });

    it("moderator/admin IT tanpa role pengurus tidak bisa mengelola konten", async () => {
      await expect(as(U.moderator, "insert into public.events (slug, title, event_date) values ('uji-mod','Uji moderator','2026-12-01')")).rejects.toThrow(/row-level security/);
      await expect(as(U.adminIt, "insert into public.scholarships (title, provider) values ('Uji','Uji')")).rejects.toThrow(/row-level security/);
    });

    it("tautan resmi beasiswa wajib http(s) dan tenggat tidak boleh sebelum tanggal buka", async () => {
      await expect(as(U.pengurus, "insert into public.scholarships (title, provider, official_url) values ('Uji','Uji','javascript:alert(1)')")).rejects.toThrow(/check/);
      await expect(as(U.pengurus, "insert into public.scholarships (title, provider, open_date, deadline) values ('Uji','Uji','2026-10-01','2026-09-01')")).rejects.toThrow(/check/);
    });

    it("hanya pengurus yang bisa mengunggah ke bucket media", async () => {
      await expect(as(U.user, "insert into storage.objects (bucket_id, name) values ('media', 'kegiatan/x.webp')")).rejects.toThrow(/row-level security/);
      await as(U.pengurus, "insert into storage.objects (bucket_id, name) values ('media', 'kegiatan/x.webp')");
    });
  });
  describe("Tahap 3: Asisten AI", () => {
    it("AI mati secara bawaan: pertanyaan ditolak", async () => {
      const room = await roomId("academic-support");
      await expect(as(U.user, "insert into public.messages (room_id, content, is_question) values ($1, 'Bagaimana cara menulis latar belakang skripsi?', true)", [room]))
        .rejects.toThrow(/belum aktif/);
    });

    it("pengguna biasa tidak bisa menyalakan AI atau memalsukan jawaban AI", async () => {
      const room = await roomId("academic-support");
      await expect(as(U.user, "select public.set_room_ai($1, true)", [room])).rejects.toThrow(/Tidak diizinkan/);
      await expect(as(U.user, "select public.set_ai_settings(true, 50, 3)")).rejects.toThrow(/Tidak diizinkan/);
      await expect(as(U.user, "insert into public.messages (room_id, content, is_ai) values ($1, 'palsu', true)", [room]))
        .rejects.toThrow(/permission denied/);
      await expect(as(U.user, "select * from public.ai_claim_question(gen_random_uuid(), auth.uid())")).rejects.toThrow(/permission denied/);
    });

    it("AI tidak boleh dinyalakan di #general-chat dan #ask-a-mentor", async () => {
      const g = await roomId("general-chat");
      const a = await roomId("ask-a-mentor");
      await expect(as(U.superadmin, "select public.set_room_ai($1, true)", [g])).rejects.toThrow(/tidak boleh/);
      await expect(as(U.superadmin, "select public.set_room_ai($1, true)", [a])).rejects.toThrow(/tidak boleh/);
    });

    it("alur lengkap: persetujuan 18+, satu jawaban awal, kuota, notifikasi", async () => {
      const room = await roomId("academic-support");
      await as(U.adminIt, "select public.set_ai_settings(true, 5, 1)");
      await as(U.adminIt, "select public.set_room_ai($1, true)", [room]);

      await expect(as(U.user, "insert into public.messages (room_id, content, is_question) values ($1, 'Bagaimana cara menulis latar belakang skripsi?', true)", [room]))
        .rejects.toThrow(/Setujui/);
      await expect(as(U.user, "insert into public.ai_consents (adult_confirmed) values (false)")).rejects.toThrow();
      await as(U.user, "insert into public.ai_consents (adult_confirmed) values (true)");

      const [q] = await as<{ id: string; ai_state: string }>(U.user,
        "insert into public.messages (room_id, content, is_question) values ($1, 'Bagaimana cara menulis latar belakang skripsi?', true) returning id, ai_state", [room]);
      expect(q.ai_state).toBe("pending");

      // Orang lain tidak bisa meminta jawaban untuk pertanyaan milik user
      await expect(asService("select * from public.ai_claim_question($1, $2)", [q.id, U.user2])).rejects.toThrow(/Tidak diizinkan/);

      const claim = await asService<{ content: string }>("select * from public.ai_claim_question($1, $2)", [q.id, U.user]);
      expect(claim[0].content).toContain("latar belakang");
      await expect(asService("select * from public.ai_claim_question($1, $2)", [q.id, U.user])).rejects.toThrow(/sudah diproses/);

      await asService("select public.ai_finish_question($1, $2)", [q.id, "Mulailah dari fenomena umum ke masalah khusus."]);
      await expect(asService("select public.ai_finish_question($1, $2)", [q.id, "jawaban kedua"])).rejects.toThrow();

      const answers = await as<{ is_ai: boolean; user_id: string | null }>(null,
        "select is_ai, user_id from public.messages where ai_answer_for = $1", [q.id]);
      expect(answers).toEqual([{ is_ai: true, user_id: null }]);

      const notif = await as<{ kind: string }>(U.user, "select kind from public.notifications where kind = 'ai_answer'");
      expect(notif).toHaveLength(1);
      expect(await as(U.user2, "select * from public.notifications where kind = 'ai_answer'")).toHaveLength(0);

      // Jatah per orang 1/hari → pertanyaan kedua ditolak saat diproses
      const [q2] = await as<{ id: string }>(U.user,
        "insert into public.messages (room_id, content, is_question) values ($1, 'Apa bedanya penelitian kualitatif dan kuantitatif?', true) returning id", [room]);
      await expect(asService("select * from public.ai_claim_question($1, $2)", [q2.id, U.user])).rejects.toThrow(/jatah/);

      const usage = await as<{ u: { answered: number } }>(U.adminIt, "select public.ai_usage_today() as u");
      expect(usage[0].u.answered).toBe(1);
      expect(await as(U.user, "select * from public.ai_requests where user_id <> auth.uid()")).toHaveLength(0);

      await as(U.adminIt, "select public.set_ai_settings(false, 0, 0)");
    });
  });

  describe("Tahap 3: notifikasi, pengumuman, mentoring, polling", () => {
    it("balasan forum memberi notifikasi ke penulis topik, hanya bisa dibaca pemiliknya", async () => {
      const [cat] = await as<{ id: string }>(U.user, "select id from public.forum_categories where slug = 'karier-magang'");
      const [t] = await as<{ id: string }>(U.member,
        "insert into public.forum_topics (category_id, title, body) values ($1, 'Tips wawancara magang', 'Apa yang biasanya ditanyakan saat wawancara?') returning id", [cat.id]);
      await as(U.user2, "insert into public.forum_replies (topic_id, body) values ($1, 'Siapkan cerita proyekmu.')", [t.id]);
      const mine = await as<{ link: string }>(U.member, "select link from public.notifications where kind = 'forum_reply'");
      expect(mine[0].link).toBe(`/forum/t/${t.id}`);
      expect(await as(U.user2, "select * from public.notifications where kind = 'forum_reply'")).toHaveLength(0);
      await as(U.member, "select public.mark_notifications_read(null)");
      expect(await as(U.member, "select * from public.notifications where read_at is null")).toHaveLength(0);
      await expect(as(U.user2, "insert into public.notifications (user_id, kind, title) values ($1, 'info', 'palsu')", [U.member])).rejects.toThrow(/permission denied/);
    });

    it("pengumuman: publik membaca, hanya pengurus menulis", async () => {
      await expect(as(U.user, "insert into public.announcements (title, body) values ('Halo semua', 'Isi pengumuman')")).rejects.toThrow(/row-level security/);
      await as(U.pengurus, "insert into public.announcements (title, body) values ('Webinar #6 segera', 'Catat tanggalnya ya')");
      await as(U.pengurus, "insert into public.announcements (title, body, is_published) values ('Draf internal', 'Belum diumumkan', false)");
      const pub = await as<{ title: string }>(null, "select title from public.announcements");
      expect(pub.map((a) => a.title)).toEqual(["Webinar #6 segera"]);
      await expect(as(U.pengurus, "insert into public.announcements (title, body, link_url) values ('Tautan', 'Isi', 'javascript:alert(1)')")).rejects.toThrow(/check/);
    });

    it("mentoring: pemohon & pengurus saja yang melihat; kontak dihapus saat selesai", async () => {
      const [r] = await as<{ id: string; status: string }>(U.user,
        "insert into public.mentoring_requests (category, topic, details, contact) values ('skripsi', 'Bingung Bab 2', 'Saya kesulitan menyusun kajian pustaka.', 'IG @contoh') returning id, status", []);
      expect(r.status).toBe("baru");
      expect(await as(U.user2, "select * from public.mentoring_requests")).toHaveLength(0);
      expect(await as(U.moderator, "select * from public.mentoring_requests")).toHaveLength(0);
      await expect(as(U.user, "update public.mentoring_requests set status = 'selesai' where id = $1", [r.id])).rejects.toThrow(/permission denied/);
      await expect(as(U.user, "select public.set_mentoring_status($1, 'terhubung', 'Mentor X', null)", [r.id])).rejects.toThrow(/Tidak diizinkan/);
      await as(U.pengurus, "select public.set_mentoring_status($1, 'selesai', 'Kak Mentor', 'Sudah dihubungkan')", [r.id]);
      const [after] = await as<{ contact: string | null; status: string }>(U.user, "select contact, status from public.mentoring_requests where id = $1", [r.id]);
      expect(after).toEqual({ contact: null, status: "selesai" });
      expect(await as(U.user, "select * from public.notifications where kind = 'mentoring'")).toHaveLength(1);
    });

    it("polling: satu suara per orang (bisa diganti), hasil agregat publik, suara orang lain rahasia", async () => {
      const [p] = await as<{ id: string }>(U.pengurus, "insert into public.polls (question) values ('Tema webinar berikutnya?') returning id");
      const opts = await as<{ id: string }>(U.pengurus,
        "insert into public.poll_options (poll_id, label, sort_order) values ($1, 'Beasiswa LN', 1), ($1, 'Statistik SPSS', 2) returning id", [p.id]);
      await expect(as(U.user, "insert into public.poll_options (poll_id, label) values ($1, 'Pilihanku')", [p.id])).rejects.toThrow(/row-level security/);
      await expect(as(null, "select public.vote_poll($1, $2)", [p.id, opts[0].id])).rejects.toThrow();
      await as(U.user, "select public.vote_poll($1, $2)", [p.id, opts[0].id]);
      await as(U.user, "select public.vote_poll($1, $2)", [p.id, opts[1].id]);
      await as(U.user2, "select public.vote_poll($1, $2)", [p.id, opts[1].id]);
      const res = await as<{ votes: number }>(null, "select votes from public.poll_results($1)", [p.id]);
      expect(res.map((r) => r.votes)).toEqual([0, 2]);
      expect(await as(U.user2, "select * from public.poll_votes where user_id <> auth.uid()")).toHaveLength(0);
      await as(U.pengurus, "update public.polls set is_open = false where id = $1", [p.id]);
      await expect(as(U.user, "select public.vote_poll($1, $2)", [p.id, opts[0].id])).rejects.toThrow(/ditutup/);
    });
  });

  describe("Tahap 3: daftar hadir & sertifikat", () => {
    it("RSVP hanya untuk kegiatan yang akan datang", async () => {
      const [past] = await as<{ id: string }>(null, "select id from public.events where number = 1");
      await expect(as(U.user, "insert into public.event_rsvps (event_id) values ($1)", [past.id])).rejects.toThrow(/row-level security/);
      const [ev] = await as<{ id: string }>(U.pengurus,
        "insert into public.events (slug, title, event_date) values ('webinar-uji-6', 'Webinar uji', (now() + interval '7 days')::date) returning id");
      await as(U.user, "insert into public.event_rsvps (event_id) values ($1)", [ev.id]);
      await as(U.user2, "insert into public.event_rsvps (event_id) values ($1)", [ev.id]);
      const [c] = await as<{ n: number }>(null, "select public.event_rsvp_count($1) as n", [ev.id]);
      expect(c.n).toBe(2);
      expect(await as(U.user, "select * from public.event_rsvps where event_id = $1", [ev.id])).toHaveLength(1);
    });

    it("sertifikat: kode hadir wajib benar, batas percobaan, satu per orang, verifikasi publik", async () => {
      const [ev] = await as<{ id: string }>(U.pengurus,
        "insert into public.events (slug, kind, number, title, event_date, cert_enabled) values ('webinar-7-uji', 'webinar', 7, 'Webinar Tujuh', current_date, true) returning id");
      await expect(as(U.user, "select public.set_cert_code($1, 'HADIR7', 3)", [ev.id])).rejects.toThrow(/Tidak diizinkan/);
      await as(U.pengurus, "select public.set_cert_code($1, 'HADIR7', 3)", [ev.id]);
      expect(await as(U.user, "select * from public.event_cert_codes")).toHaveLength(0);
      await expect(as(null, "select public.claim_certificate($1, 'HADIR7', 'Pengunjung')", [ev.id])).rejects.toThrow();

      const bad = await as<{ r: { ok: boolean } }>(U.user2, "select public.claim_certificate($1, 'SALAH', 'Uji Dua') as r", [ev.id]);
      expect(bad[0].r.ok).toBe(false);

      const ok = await as<{ r: { ok: boolean; serial: string } }>(U.user, "select public.claim_certificate($1, 'hadir7', '  Uji   Satu ') as r", [ev.id]);
      expect(ok[0].r.ok).toBe(true);
      expect(ok[0].r.serial).toMatch(/^KAK-\d{4}-W07-[0-9A-F]{8}$/);
      const again = await as<{ r: { serial: string; already: boolean } }>(U.user, "select public.claim_certificate($1, 'HADIR7', 'Nama Lain') as r", [ev.id]);
      expect(again[0].r).toMatchObject({ serial: ok[0].r.serial, already: true });

      const v = await as<{ name_on_cert: string; event_title: string }>(null, "select * from public.verify_certificate($1)", [ok[0].r.serial.toLowerCase()]);
      expect(v[0]).toMatchObject({ name_on_cert: "Uji Satu", event_title: "Webinar Tujuh" });
      expect(await as(U.user2, "select * from public.certificate_print_data($1)", [ok[0].r.serial])).toHaveLength(0);
      expect(await as(U.user, "select * from public.certificate_print_data($1)", [ok[0].r.serial])).toHaveLength(1);
      await expect(as(U.user, "update public.certificates set name_on_cert = 'Ganti' where serial = $1 returning id", [ok[0].r.serial]))
        .resolves.toHaveLength(0);

      for (let i = 0; i < 5; i++) await as(U.spammer, "select public.claim_certificate($1, 'TEBAK', 'Spam Mer')", [ev.id]);
      const locked = await as<{ r: { ok: boolean; error: string } }>(U.spammer, "select public.claim_certificate($1, 'HADIR7', 'Spam Mer') as r", [ev.id]);
      expect(locked[0].r).toMatchObject({ ok: false });
      expect(locked[0].r.error).toMatch(/Terlalu banyak/);
    });
  });
  describe("Fitur Kelas (KKN)", () => {
    let kelas: string; let s1: string; let s2: string;

    it("pengurus membuat kelas, pertemuan, dan kode; publik tidak bisa membaca laporan lengkap", async () => {
      await expect(as(U.user, "insert into public.classes (slug, title) values ('kelas-x', 'Kelas X')")).rejects.toThrow(/row-level security/);
      [{ id: kelas }] = await as<{ id: string }>(U.pengurus,
        "insert into public.classes (slug, title, start_date, end_date) values ('kkn-literasi-digital', 'KKN Literasi Digital', current_date, current_date + 30) returning id");
      [{ id: s1 }] = await as<{ id: string }>(U.pengurus,
        "insert into public.class_sessions (class_id, number, title, summary, report) values ($1, 1, 'Pengenalan', 'Ringkasan publik', 'Laporan rahasia peserta') returning id", [kelas]);
      [{ id: s2 }] = await as<{ id: string }>(U.pengurus,
        "insert into public.class_sessions (class_id, number, title) values ($1, 2, 'Praktik') returning id", [kelas]);
      await as(U.pengurus, "select public.set_class_join_code($1, 'SMKN2')", [kelas]);
      await as(U.pengurus, "select public.set_session_code($1, 'HADIR1', 2)", [s1]);

      const pub = await as<{ summary: string }>(null, "select summary from public.class_sessions where id = $1", [s1]);
      expect(pub[0].summary).toBe("Ringkasan publik");
      await expect(as(null, "select report from public.class_sessions where id = $1", [s1])).rejects.toThrow(/permission denied/);
      await expect(as(null, "select * from public.class_join_codes")).rejects.toThrow(/permission denied/);
      expect(await as(U.user, "select * from public.class_join_codes")).toHaveLength(0);
      await expect(as(U.user2, "select public.class_report_data($1, null)", [kelas])).rejects.toThrow(/peserta terdaftar/);
    });

    it("bergabung dengan kode kelas, hadir dengan kode, ulasan hanya setelah hadir", async () => {
      const bad = await as<{ r: { ok: boolean } }>(U.user, "select public.join_class('kkn-literasi-digital', 'salah') as r");
      expect(bad[0].r.ok).toBe(false);
      const ok = await as<{ r: { ok: boolean } }>(U.user, "select public.join_class('kkn-literasi-digital', 'smkn2') as r");
      expect(ok[0].r.ok).toBe(true);
      await as(U.user2, "select public.join_class('kkn-literasi-digital', 'SMKN2')");

      await expect(as(U.user, "insert into public.class_comments (class_id, session_id, stars, body) values ($1, $2, 5, 'Seru')", [kelas, s1]))
        .rejects.toThrow(/hanya untuk peserta yang hadir/);
      const h = await as<{ r: { ok: boolean } }>(U.user, "select public.check_in_session($1, 'hadir1') as r", [s1]);
      expect(h[0].r.ok).toBe(true);
      const [c] = await as<{ id: string; body: string }>(U.user,
        "insert into public.class_comments (class_id, session_id, stars, body) values ($1, $2, 5, 'Materinya anjing keren banget') returning id, body", [kelas, s1]);
      expect(c.body).toBe("Materinya ****** keren banget");
      await expect(as(U.user, "insert into public.class_comments (class_id, session_id, stars, body) values ($1, $2, 4, 'Dua kali')", [kelas, s1]))
        .rejects.toThrow(/duplicate key/);
      // Balasan berantai oleh peserta lain (tanpa bintang)
      await as(U.user2, "insert into public.class_comments (class_id, parent_id, body) values ($1, $2, 'Setuju!')", [kelas, c.id]);
      // Bukan peserta tidak bisa berkomentar; publik bisa membaca
      await expect(as(U.member, "insert into public.class_comments (class_id, stars, body) values ($1, 5, 'Halo')", [kelas])).rejects.toThrow(/row-level security/);
      expect(await as(null, "select id from public.class_comments where class_id = $1", [kelas])).toHaveLength(2);
      const sum = await as<{ avg_stars: string; reviews: number }>(null, "select * from public.class_rating_summary($1) where session_id = $2", [kelas, s1]);
      expect(Number(sum[0].avg_stars)).toBe(5);

      // Moderator menyembunyikan komentar → hilang dari publik
      await expect(as(U.user2, "select public.set_class_content_hidden('class_comment', $1, true)", [c.id])).rejects.toThrow(/Tidak diizinkan/);
      await as(U.moderator, "select public.set_class_content_hidden('class_comment', $1, true)", [c.id]);
      expect(await as(null, "select id from public.class_comments where id = $1", [c.id])).toHaveLength(0);
      await as(U.moderator, "select public.set_class_content_hidden('class_comment', $1, false)", [c.id]);
    });

    it("sertifikat kelas wajib hadir semua pertemuan; susulan oleh pengurus; nama = nama akun", async () => {
      const early = await as<{ r: { ok: boolean; error: string } }>(U.user, "select public.claim_class_certificate($1) as r", [kelas]);
      expect(early[0].r.ok).toBe(false);
      expect(early[0].r.error).toMatch(/1 dari 2/);
      await expect(as(U.user, "select public.set_attendance($1, $2, true)", [s2, U.user])).rejects.toThrow(/Tidak diizinkan/);
      await as(U.pengurus, "select public.set_attendance($1, $2, true)", [s2, U.user]);
      const ok = await as<{ r: { ok: boolean; serial: string } }>(U.user, "select public.claim_class_certificate($1) as r", [kelas]);
      expect(ok[0].r.ok).toBe(true);
      expect(ok[0].r.serial).toMatch(/^KAK-\d{4}-K-[0-9A-F]{8}$/);
      const v = await as<{ event_title: string; source: string }>(null, "select * from public.verify_certificate($1)", [ok[0].r.serial]);
      expect(v[0]).toMatchObject({ event_title: "KKN Literasi Digital", source: "kelas" });
      const pd = await as<{ event_kind: string }>(U.user, "select * from public.certificate_print_data($1)", [ok[0].r.serial]);
      expect(pd[0].event_kind).toBe("kelas");
    });

    it("laporan: peserta bisa membaca & ada kode verifikasi publik; materi privat hanya untuk peserta", async () => {
      const [{ r }] = await as<{ r: { kind: string; report_code: string; session: { report: string }; attendance: unknown[] } }>(
        U.user2, "select public.class_report_data($1, $2) as r", [kelas, s1]);
      expect(r.session.report).toBe("Laporan rahasia peserta");
      expect(r.attendance).toHaveLength(1);
      const v = await as<{ session_number: number }>(null, "select * from public.verify_report($1)", [r.report_code.toLowerCase()]);
      expect(v[0].session_number).toBe(1);

      await as(U.pengurus, "insert into storage.objects (bucket_id, name) values ('kelas-materi', $1)", [`${kelas}/modul-1.pdf`]);
      await expect(as(U.user, "insert into storage.objects (bucket_id, name) values ('kelas-materi', $1)", [`${kelas}/x.pdf`])).rejects.toThrow(/row-level security/);
      expect(await as(U.user, "select name from storage.objects where bucket_id = 'kelas-materi'")).toHaveLength(1);
      expect(await as(U.member, "select name from storage.objects where bucket_id = 'kelas-materi'")).toHaveLength(0);
      expect(await as(null, "select file_name from public.class_materials")).toHaveLength(0);
    });

    it("karya peserta: hanya peserta mengunggah ke folder sendiri; publik melihat", async () => {
      await as(U.user, "insert into storage.objects (bucket_id, name) values ('media', $1)", [`karya/${U.user}/a.webp`]);
      await expect(as(U.user, "insert into storage.objects (bucket_id, name) values ('media', $1)", [`karya/${U.user2}/a.webp`])).rejects.toThrow(/row-level security/);
      await expect(as(U.member, "insert into storage.objects (bucket_id, name) values ('media', $1)", [`karya/${U.member}/a.webp`])).rejects.toThrow(/row-level security/);
      await as(U.user, "insert into public.class_works (class_id, title, link_url) values ($1, 'Poster Literasi', 'https://contoh.id')", [kelas]);
      await expect(as(U.user, "insert into public.class_works (class_id, title, image_url) values ($1, 'Curang', 'https://evil.example/x.png')", [kelas])).rejects.toThrow(/diunggah lewat situs/);
      expect(await as(null, "select title from public.class_works where class_id = $1", [kelas])).toHaveLength(1);
    });
  });
});
