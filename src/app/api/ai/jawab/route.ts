import { NextResponse, type NextRequest } from "next/server";
import { getAdminSupabase, getServerSupabase } from "@/lib/supabase/server";
import { aiServerReady, askGemini } from "@/lib/ai-server";

export const maxDuration = 20;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Meminta SATU jawaban awal AI untuk pertanyaan milik pengguna yang sedang masuk. */
export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (!origin || new URL(origin).host !== request.headers.get("host")) {
    return NextResponse.json({ error: "Permintaan tidak valid." }, { status: 403 });
  }
  if (!aiServerReady()) {
    return NextResponse.json({ error: "Asisten AI belum diaktifkan di server." }, { status: 503 });
  }
  const supabase = await getServerSupabase();
  const admin = getAdminSupabase();
  if (!supabase || !admin) return NextResponse.json({ error: "Layanan belum dikonfigurasi." }, { status: 503 });

  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Silakan masuk terlebih dahulu." }, { status: 401 });

  const body = (await request.json().catch(() => null)) as { messageId?: unknown } | null;
  const messageId = typeof body?.messageId === "string" ? body.messageId : "";
  if (!UUID.test(messageId)) return NextResponse.json({ error: "Pertanyaan tidak valid." }, { status: 400 });

  // Semua pemeriksaan (pemilik, kanal, kuota, status) dilakukan di database secara atomik.
  const { data: claim, error: claimError } = await admin.rpc("ai_claim_question", { p_message: messageId, p_user: user.id });
  if (claimError) {
    const msg = claimError.message.length < 160 ? claimError.message : "Pertanyaan tidak bisa diproses.";
    return NextResponse.json({ error: msg }, { status: 409 });
  }
  const row = (claim as Array<{ content: string; room_name: string }> | null)?.[0];
  if (!row) return NextResponse.json({ error: "Pertanyaan tidak ditemukan." }, { status: 404 });

  try {
    const answer = await askGemini(row.content, row.room_name);
    const { error } = await admin.rpc("ai_finish_question", { p_message: messageId, p_answer: answer });
    if (error) throw new Error("save_failed");
    return NextResponse.json({ ok: true });
  } catch (e) {
    const code = e instanceof Error ? e.message : "unknown";
    await admin.rpc("ai_fail_question", { p_message: messageId, p_error: code.slice(0, 100) });
    const msg = code === "quota" ? "Kuota layanan AI sedang habis. Coba lagi nanti."
      : code === "blocked" ? "Pertanyaan ini tidak bisa dijawab AI. Mentor akan membantu."
      : "AI sedang tidak bisa menjawab. Coba lagi nanti.";
    return NextResponse.json({ error: msg }, { status: 502 });
  }
}
