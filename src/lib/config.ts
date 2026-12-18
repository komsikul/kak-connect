// Konfigurasi publik. NEXT_PUBLIC_* disisipkan saat build, jadi harus ditulis literal.
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const SUPABASE_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
export const SITE_URL = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");

export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_KEY);

/** Client ID OAuth Google (publik, bukan rahasia). Bila diisi, tombol masuk memakai tombol resmi Google
 *  sehingga layar Google menampilkan alamat situs kita, bukan alamat server Supabase. */
export const GOOGLE_CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? "";
