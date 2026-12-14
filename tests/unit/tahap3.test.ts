import { describe, expect, it } from "vitest";
import { cleanAnswer, redactPersonal } from "@/lib/ai-text";
import { buildCertificatePdf, certEventLine, certFilename, pdfSafe, verifyUrl } from "@/lib/certificate";

describe("Asisten AI: penyamaran data pribadi", () => {
  it("menyamarkan email, HP, NIK, tautan, akun, dan angka panjang", () => {
    const out = redactPersonal("Saya Ani, email ani@kampus.ac.id, WA 0812-3456-7890, NIK 3201234567890123, NIM 2403020071, IG @ani.kuliah, lihat https://x.y/z");
    expect(out).not.toMatch(/ani@kampus|0812|3201234567890123|2403020071|@ani\.kuliah|https:/);
    expect(out).toContain("[email]");
    expect(out).toContain("[nomor HP]");
    expect(out).toContain("[NIK]");
    expect(out).toContain("[tautan]");
  });
  it("tidak mengubah pertanyaan biasa", () => {
    const q = "Bagaimana cara menulis Bab 2 skripsi tentang UMKM tahun 2024?";
    expect(redactPersonal(q)).toBe(q);
  });
  it("membersihkan jawaban: tanpa judul markdown, dipotong bila terlalu panjang", () => {
    expect(cleanAnswer("## Judul\n\n\n\nIsi")).toBe("Judul\n\nIsi");
    expect(cleanAnswer("a".repeat(5000)).length).toBeLessThanOrEqual(3501);
  });
});

describe("Sertifikat", () => {
  const sample = {
    serial: "KAK-2026-W06-ABCDEF12", name_on_cert: "Ateng Sulaeman, S.Kom.", issued_at: "2026-12-14T10:00:00Z",
    event_title: "Skripsi Is Easy?", event_subtitle: "Kupas Strategi Selesaikan Bab 1–5", event_kind: "webinar", event_number: 6,
    event_date: "2026-12-20", template_url: null, signers: [{ name: "Ketua KAK", title: "Ketua Komunitas Akselerasi Kuliah" }],
  };
  it("teks aman untuk font PDF standar", () => {
    expect(pdfSafe("Siti Nur’aini – 😀")).toBe("Siti Nur’aini – ?");
    expect(pdfSafe("Ğül")).toBe("?ül");
  });
  it("baris kegiatan, tautan verifikasi, nama file", () => {
    expect(certEventLine(sample)).toBe("Webinar #6: Skripsi Is Easy?");
    expect(verifyUrl("https://kak-connect.netlify.app/", sample.serial)).toBe("https://kak-connect.netlify.app/sertifikat/KAK-2026-W06-ABCDEF12");
    expect(certFilename(sample)).toBe("Sertifikat Webinar 6 Ateng Sulaeman S.Kom..pdf");
  });
  it("membuat PDF valid dengan QR (desain bawaan)", async () => {
    const bytes = await buildCertificatePdf(sample, "https://kak-connect.netlify.app");
    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe("%PDF-");
    expect(bytes.length).toBeGreaterThan(3000);
  });
});
