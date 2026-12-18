import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/config";

export default function sitemap(): MetadataRoute.Sitemap {
  return ["", "/tentang", "/struktur", "/forum", "/chat", "/kegiatan", "/kelas", "/program", "/beasiswa", "/komunitas", "/mentoring", "/sertifikat", "/aturan", "/privasi"].map((p) => ({ url: `${SITE_URL}${p}` }));
}
