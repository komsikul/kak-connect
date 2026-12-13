import { NextResponse, type NextRequest } from "next/server";
import { getAdminSupabase, getServerSupabase } from "@/lib/supabase/server";

/** Menghapus akun pengguna yang sedang masuk. Memakai kunci rahasia di server. */
export async function POST(request: NextRequest) {
  // Perlindungan CSRF sederhana: hanya terima dari origin yang sama.
  const origin = request.headers.get("origin");
  if (!origin || new URL(origin).host !== request.headers.get("host")) {
    return NextResponse.json({ error: "Permintaan tidak valid." }, { status: 403 });
  }
  const supabase = await getServerSupabase();
  const admin = getAdminSupabase();
  if (!supabase) return NextResponse.json({ error: "Layanan belum dikonfigurasi." }, { status: 503 });
  if (!admin) {
    return NextResponse.json(
      { error: "Penghapusan akun otomatis belum diaktifkan admin. Kirim permintaan ke email KAK dan akan diproses manual." },
      { status: 503 },
    );
  }
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Silakan masuk terlebih dahulu." }, { status: 401 });

  const { count } = await admin.from("role_assignments").select("id", { count: "exact", head: true })
    .eq("role", "superadmin").is("revoked_at", null);
  const { data: mine } = await admin.from("role_assignments").select("id")
    .eq("user_id", user.id).eq("role", "superadmin").is("revoked_at", null);
  if ((mine?.length ?? 0) > 0 && (count ?? 0) <= 1) {
    return NextResponse.json({ error: "Kamu superadmin terakhir. Tetapkan superadmin lain sebelum menghapus akun." }, { status: 409 });
  }

  const { data: files } = await admin.storage.from("avatars").list(user.id);
  if (files?.length) await admin.storage.from("avatars").remove(files.map((f) => `${user.id}/${f.name}`));

  const { error } = await admin.auth.admin.deleteUser(user.id);
  if (error) return NextResponse.json({ error: "Gagal menghapus akun. Coba lagi nanti." }, { status: 500 });
  await supabase.auth.signOut();
  return NextResponse.json({ ok: true });
}
