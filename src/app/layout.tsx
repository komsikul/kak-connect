import type { Metadata, Viewport } from "next";
import "@fontsource-variable/plus-jakarta-sans";
import "./globals.css";
import { AuthProvider } from "@/components/AuthProvider";
import { ToastProvider } from "@/components/Toast";
import { SiteHeader } from "@/components/SiteHeader";
import { BottomNav } from "@/components/BottomNav";
import { SITE_URL } from "@/lib/config";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: "KAK Connect — Komunitas Akselerasi Kuliah", template: "%s · KAK Connect" },
  description:
    "Rumah digital Komunitas Akselerasi Kuliah: live chat, forum akademik, dan informasi seputar kuliah, skripsi, beasiswa, dan karier. Gratis untuk mahasiswa.",
  openGraph: { type: "website", locale: "id_ID", siteName: "KAK Connect", images: ["/icon-512.png"] },
  icons: { icon: "/icon-192.png", apple: "/icon-180.png" },
};

export const viewport: Viewport = {
  themeColor: "#0a1020",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

// Dipasang sebelum render agar tidak berkedip saat memakai mode terang.
const themeScript = `try{var t=localStorage.getItem('kak-theme');document.documentElement.dataset.theme=t==='light'?'light':'dark'}catch(e){document.documentElement.dataset.theme='dark'}`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="id" data-theme="dark" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-dvh antialiased">
        <AuthProvider>
          <ToastProvider>
            <SiteHeader />
            <div id="konten">{children}</div>
            <BottomNav />
          </ToastProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
