-- Seed label/kanal/kategori (bukan data fiktif: hanya struktur ruang).
-- Sesuai kesepakatan peluncuran bertahap: 3 kanal publik aktif di awal,
-- kanal publik lain sudah dibuat tetapi nonaktif (admin dapat menyalakan).

insert into public.rooms (slug, name, description, access, guest_readable, is_active, sort_order) values
  ('general-chat',           'general-chat',           'Obrolan umum antaranggota komunitas.',                 'public',   true,  true,  10),
  ('scholarship-discussion', 'scholarship-discussion', 'Diskusi dan berbagi pengalaman seputar beasiswa.',     'public',   true,  true,  20),
  ('academic-support',       'academic-support',       'Tanya jawab kuliah, tugas, skripsi, dan penelitian.',  'public',   true,  true,  30),
  ('technology-and-ai',      'technology-and-ai',      'Teknologi, pemrograman, dan pemanfaatan AI.',          'public',   true,  false, 40),
  ('career-and-growth',      'career-and-growth',      'Karier, magang, dan pengembangan diri.',               'public',   true,  false, 50),
  ('ask-a-mentor',           'ask-a-mentor',           'Pertanyaan untuk mentor KAK (dijawab manusia).',       'public',   true,  false, 60),
  ('member-lounge',          'member-lounge',          'Ruang khusus anggota resmi KAK.',                      'member',   false, true,  100),
  ('kolaborasi-proyek',      'kolaborasi-proyek',      'Kolaborasi proyek antaranggota resmi.',                'member',   false, false, 110),
  ('koordinasi-pengurus',    'koordinasi-pengurus',    'Koordinasi internal pengurus KAK.',                    'pengurus', false, true,  200)
on conflict (slug) do nothing;

insert into public.forum_categories (slug, name, description, sort_order) values
  ('skripsi-tugas-akhir',   'Skripsi & Tugas Akhir',     'Proposal, bab demi bab, sidang, dan revisi.',          10),
  ('penelitian-publikasi',  'Penelitian & Publikasi',    'Metodologi, artikel ilmiah, jurnal, dan publikasi.',   20),
  ('beasiswa-studi-lanjut', 'Beasiswa & Studi Lanjut',   'Informasi umum, pengalaman, dan persiapan beasiswa.',  30),
  ('teknologi-ai',          'Keterampilan Teknologi & AI', 'Belajar teknologi, alat digital, dan AI.',          40),
  ('karier-magang',         'Karier & Magang',           'Magang, CV, wawancara, dan dunia kerja.',             50)
on conflict (slug) do nothing;

insert into public.forum_categories (slug, name, description, parent_id, sort_order)
select 'review-jurnal', 'Review Jurnal', 'Bedah dan diskusi artikel jurnal.', id, 21
from public.forum_categories where slug = 'penelitian-publikasi'
on conflict (slug) do nothing;

insert into public.app_settings (key, value) values
  ('ai', '{"enabled": false, "daily_quota": 0, "max_cost_idr": 0}'::jsonb)
on conflict (key) do nothing;
