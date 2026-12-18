import { describe, expect, it } from "vitest";
import { fmtStars, formatSize, safeFileName } from "@/lib/kelas";

describe("kelas helpers", () => {
  it("safeFileName membersihkan nama berkas", () => {
    expect(safeFileName("Modul 1 – Pengenalan Word.PDF")).toBe("modul-1-pengenalan-word.pdf");
    expect(safeFileName("../../etc/passwd")).not.toContain("/");
    expect(safeFileName("###.docx")).toBe("berkas.docx");
  });
  it("formatSize", () => {
    expect(formatSize(null)).toBe("");
    expect(formatSize(2048)).toBe("2 KB");
    expect(formatSize(3.5 * 1024 * 1024)).toBe("3,5 MB");
  });
  it("fmtStars", () => {
    expect(fmtStars("4.25")).toBe("4,3");
    expect(fmtStars(null)).toBe("–");
  });
});
