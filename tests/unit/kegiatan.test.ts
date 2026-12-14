import { describe, expect, it } from "vitest";
import { eventTitle, formatDateId, groupByYear, safeImageUrl, scholarshipStatus, todayJakarta } from "@/lib/kegiatan";

describe("kegiatan helpers", () => {
  it("format tanggal Indonesia tanpa geser zona waktu", () => {
    expect(formatDateId("2026-04-05")).toBe("Minggu, 5 April 2026");
    expect(formatDateId("2026-07-26", false)).toBe("26 Juli 2026");
  });
  it("judul bernomor", () => {
    expect(eventTitle({ kind: "webinar", number: 1, title: "Beyond Limits" })).toBe("Webinar #1: Beyond Limits");
    expect(eventTitle({ kind: "meeting", number: null, title: "Kunjungan" })).toBe("Kunjungan");
  });
  it("kelompok per tahun, terbaru dulu", () => {
    const g = groupByYear([{ d: "2025-01-01" }, { d: "2026-03-01" }, { d: null }], (x) => x.d);
    expect(g.map((x) => x.year)).toEqual(["2026", "2025", "Tanpa tanggal"]);
    expect(g.find((x) => x.year === "2026")?.items).toHaveLength(1);
  });
  it("status beasiswa", () => {
    const s = { open_date: "2026-08-20", deadline: "2026-09-20" };
    expect(scholarshipStatus(s, "2026-08-01")).toBe("segera");
    expect(scholarshipStatus(s, "2026-09-20")).toBe("dibuka");
    expect(scholarshipStatus(s, "2026-12-14")).toBe("ditutup");
    expect(scholarshipStatus({ open_date: null, deadline: null }, "2026-12-14")).toBe("tanpa_tenggat");
  });
  it("hari ini WIB", () => {
    expect(todayJakarta(new Date("2026-12-13T18:30:00Z"))).toBe("2026-12-14");
  });
  it("hanya gambar lokal atau Storage proyek sendiri", () => {
    const sb = "https://abc.supabase.co";
    expect(safeImageUrl("/kegiatan/webinar-1/flyer.webp", sb)).toBe("/kegiatan/webinar-1/flyer.webp");
    expect(safeImageUrl(`${sb}/storage/v1/object/public/media/kegiatan/a.webp`, sb)).not.toBeNull();
    expect(safeImageUrl("https://evil.example/x.png", sb)).toBeNull();
    expect(safeImageUrl("/../etc/passwd", sb)).toBeNull();
    expect(safeImageUrl("javascript:alert(1)", sb)).toBeNull();
  });
});
