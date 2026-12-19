import type { MetadataRoute } from "next";

// Manifest PWA: syarat situs bisa dipasang (install) dan dibungkus jadi aplikasi Android (TWA) untuk Play Store.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Komsikul: Akselerasi Kuliah",
    short_name: "Komsikul",
    description: "KAK Connect — ruang belajar, kelas, forum, dan kegiatan Komunitas Akselerasi Kuliah.",
    lang: "id",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#0a1020",
    theme_color: "#0a1020",
    categories: ["education", "social"],
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
