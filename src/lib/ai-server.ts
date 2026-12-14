import "server-only";
import { AI_SYSTEM_PROMPT, cleanAnswer, redactPersonal } from "@/lib/ai-text";

/** AI hanya aktif bila admin menyalakannya DAN kunci tersedia di server. */
export function aiServerReady(): boolean {
  return process.env.AI_ENABLED === "true" && Boolean(process.env.GEMINI_API_KEY);
}

/**
 * Memanggil Gemini (paket gratis, tanpa kartu). Hanya teks pertanyaan yang sudah
 * disamarkan yang dikirim: tanpa nama, foto, email, atau isi chat lain.
 */
export async function askGemini(question: string, roomName: string): Promise<string> {
  const key = process.env.GEMINI_API_KEY!;
  const model = (process.env.GEMINI_MODEL || "gemini-flash-lite-latest").replace(/[^a-zA-Z0-9.\-]/g, "");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      signal: controller.signal,
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: AI_SYSTEM_PROMPT }] },
        contents: [{ role: "user", parts: [{ text: `Kanal: #${roomName}\nPertanyaan anggota:\n${redactPersonal(question).slice(0, 2000)}` }] }],
        generationConfig: { maxOutputTokens: 2048, temperature: 0.4 },
      }),
    });
    if (res.status === 429) throw new Error("quota");
    if (!res.ok) throw new Error(`http_${res.status}`);
    const data = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string; thought?: boolean }> }; finishReason?: string }>;
      promptFeedback?: { blockReason?: string };
    };
    if (data.promptFeedback?.blockReason) throw new Error("blocked");
    const text = (data.candidates?.[0]?.content?.parts ?? [])
      .filter((p) => !p.thought && typeof p.text === "string")
      .map((p) => p.text)
      .join("");
    const answer = cleanAnswer(text);
    if (answer.length < 10) throw new Error("empty");
    return answer;
  } finally {
    clearTimeout(timer);
  }
}
