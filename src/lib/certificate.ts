// Pembuat sertifikat PDF di browser (tanpa server, Rp0). Dipanggil hanya dari komponen klien.
import type { CertificatePrint } from "@/lib/types";
import { formatDateId } from "@/lib/kegiatan";

const WIN_ANSI_EXTRA = "–—‘’‚“”„•…€™";

/** Font standar PDF hanya mendukung WinAnsi; karakter lain diganti agar PDF tidak gagal dibuat. */
export function pdfSafe(text: string): string {
  return Array.from(text.normalize("NFC"))
    .map((ch) => (ch.charCodeAt(0) <= 0xff || WIN_ANSI_EXTRA.includes(ch) ? ch : "?"))
    .join("")
    .replace(/[\u0000-\u001f]/g, " ");
}

export function certEventLine(c: Pick<CertificatePrint, "event_kind" | "event_number" | "event_title">): string {
  const kind: Record<string, string> = { webinar: "Webinar", bootcamp: "Bootcamp", kelas: "Kelas", meeting: "Pertemuan", lainnya: "Kegiatan" };
  const label = kind[c.event_kind] ?? "Kegiatan";
  return c.event_number ? `${label} #${c.event_number}: ${c.event_title}` : `${label}: ${c.event_title}`;
}

export function verifyUrl(siteUrl: string, serial: string): string {
  return `${siteUrl.replace(/\/$/, "")}/sertifikat/${encodeURIComponent(serial)}`;
}

export async function buildCertificatePdf(c: CertificatePrint, siteUrl: string): Promise<Uint8Array> {
  const [{ PDFDocument, StandardFonts, rgb }, QR] = await Promise.all([import("pdf-lib"), import("qrcode")]);
  const doc = await PDFDocument.create();
  doc.setTitle(pdfSafe(`Sertifikat ${c.name_on_cert} - ${c.event_title}`));
  doc.setAuthor("Komunitas Akselerasi Kuliah");
  doc.setCreator("KAK Connect");
  const W = 842, H = 595; // A4 lanskap
  const page = doc.addPage([W, H]);
  const sans = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const serif = await doc.embedFont(StandardFonts.TimesRomanBoldItalic);
  const ink = rgb(0.12, 0.14, 0.2);
  const muted = rgb(0.38, 0.4, 0.46);
  const gold = rgb(0.78, 0.6, 0.18);

  const center = (text: string, y: number, font = sans, size = 14, color = ink, maxW = W - 160) => {
    const t = pdfSafe(text);
    let s = size;
    while (font.widthOfTextAtSize(t, s) > maxW && s > 9) s -= 1;
    page.drawText(t, { x: (W - font.widthOfTextAtSize(t, s)) / 2, y, size: s, font, color });
  };

  let usedTemplate = false;
  if (c.template_url) {
    try {
      const bytes = new Uint8Array(await (await fetch(c.template_url)).arrayBuffer());
      const isPng = bytes[0] === 0x89 && bytes[1] === 0x50;
      const img = isPng ? await doc.embedPng(bytes) : await doc.embedJpg(bytes);
      page.drawImage(img, { x: 0, y: 0, width: W, height: H });
      usedTemplate = true;
    } catch {
      usedTemplate = false; // jatuh ke desain bawaan
    }
  }

  if (usedTemplate) {
    // Templat sudah memuat judul, acara, dan tanda tangan; situs hanya menambahkan nama.
    center(c.name_on_cert, H * 0.5, serif, 38, ink, W - 200);
  } else {
    page.drawRectangle({ x: 0, y: 0, width: W, height: H, color: rgb(1, 1, 1) });
    page.drawRectangle({ x: 22, y: 22, width: W - 44, height: H - 44, borderColor: gold, borderWidth: 3 });
    page.drawRectangle({ x: 32, y: 32, width: W - 64, height: H - 64, borderColor: gold, borderWidth: 0.8 });
    try {
      const logo = await doc.embedPng(new Uint8Array(await (await fetch("/logo-kak-800.png")).arrayBuffer()));
      page.drawImage(logo, { x: W / 2 - 32, y: H - 120, width: 64, height: 64 });
    } catch { /* logo opsional */ }
    center("KOMUNITAS AKSELERASI KULIAH", H - 142, bold, 12, muted);
    center("SERTIFIKAT", H - 190, bold, 40, ink);
    center("diberikan kepada", H - 228, sans, 14, muted);
    center(c.name_on_cert, H - 280, serif, 40, ink, W - 200);
    page.drawLine({ start: { x: W / 2 - 220, y: H - 292 }, end: { x: W / 2 + 220, y: H - 292 }, thickness: 1, color: gold });
    center("atas partisipasinya sebagai Peserta dalam", H - 322, sans, 13, muted);
    center(certEventLine(c), H - 348, bold, 17, ink);
    if (c.event_subtitle) center(c.event_subtitle, H - 370, sans, 12, muted);
    center(`yang dilaksanakan pada ${formatDateId(c.event_date)}`, H - 394, sans, 12, muted);

    const signers = (c.signers ?? []).filter((s) => s?.name).slice(0, 3);
    if (signers.length) {
      const slot = (W - 260) / signers.length;
      signers.forEach((s, i) => {
        const cx = 110 + slot * i + slot / 2;
        page.drawLine({ start: { x: cx - 90, y: 112 }, end: { x: cx + 90, y: 112 }, thickness: 0.8, color: muted });
        const n = pdfSafe(s.name), t = pdfSafe(s.title ?? "");
        page.drawText(n, { x: cx - bold.widthOfTextAtSize(n, 11) / 2, y: 96, size: 11, font: bold, color: ink });
        if (t) page.drawText(t, { x: cx - sans.widthOfTextAtSize(t, 9.5) / 2, y: 82, size: 9.5, font: sans, color: muted });
      });
    }
  }

  // Nomor unik + QR verifikasi (selalu ada, juga di atas templat).
  const url = verifyUrl(siteUrl, c.serial);
  const qrData = await QR.toDataURL(url, { margin: 1, width: 240, errorCorrectionLevel: "M" });
  const qr = await doc.embedPng(qrData);
  page.drawImage(qr, { x: W - 118, y: 42, width: 72, height: 72 });
  const serialText = pdfSafe(`No. ${c.serial}`);
  page.drawText(serialText, { x: W - 46 - sans.widthOfTextAtSize(serialText, 8), y: 118, size: 8, font: sans, color: muted });
  page.drawText("Pindai untuk verifikasi", { x: W - 118, y: 34, size: 7, font: sans, color: muted });

  return doc.save();
}

export function downloadPdf(bytes: Uint8Array, filename: string) {
  const blob = new Blob([bytes as BlobPart], { type: "application/pdf" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export function certFilename(c: Pick<CertificatePrint, "name_on_cert" | "event_number" | "event_kind">): string {
  const base = `Sertifikat ${c.event_kind === "webinar" && c.event_number ? `Webinar ${c.event_number}` : "KAK"} ${c.name_on_cert}`;
  return base.replace(/[^\p{L}\p{N} ._-]/gu, "").replace(/\s+/g, " ").trim().slice(0, 80) + ".pdf";
}
