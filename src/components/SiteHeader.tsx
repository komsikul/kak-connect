"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogIn, Shield } from "lucide-react";
import { Logo } from "./Logo";
import { Avatar } from "./Avatar";
import { ThemeToggle } from "./ThemeToggle";
import { NotificationBell } from "./NotificationBell";
import { useAuth } from "./AuthProvider";
import { cn } from "@/lib/utils";

export const NAV = [
  { href: "/", label: "Beranda" },
  { href: "/chat", label: "Chat" },
  { href: "/forum", label: "Forum" },
  { href: "/komunitas", label: "Komunitas" },
  { href: "/kegiatan", label: "Kegiatan" },
  { href: "/kelas", label: "Kelas" },
  { href: "/program", label: "Program" },
  { href: "/beasiswa", label: "Beasiswa" },
  { href: "/tentang", label: "Tentang" },
];

export function SiteHeader() {
  const path = usePathname();
  const { user, profile, hasRole, loading } = useAuth();
  const isStaff = hasRole("pengurus", "moderator", "admin_it");
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-bg/85 backdrop-blur supports-[backdrop-filter]:bg-bg/70">
      <a href="#konten" className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:rounded focus:bg-accent focus:px-3 focus:py-2 focus:text-accent-fg">
        Lewati ke konten
      </a>
      <div className="mx-auto flex h-14 max-w-7xl items-center gap-3 px-4">
        <Link href="/" className="flex items-center gap-2.5" aria-label="KAK Connect — Beranda">
          <Logo size={34} />
          <span className="leading-tight">
            <span className="block text-sm font-bold">KAK Connect</span>
            <span className="hidden text-[11px] text-muted sm:block">Komunitas Akselerasi Kuliah</span>
          </span>
        </Link>
        <nav aria-label="Navigasi utama" className="ml-4 hidden items-center gap-0.5 lg:flex">
          {NAV.map((n) => {
            const active = n.href === "/" ? path === "/" : path.startsWith(n.href);
            return (
              <Link
                key={n.href}
                href={n.href}
                aria-current={active ? "page" : undefined}
                className={cn("rounded-lg px-2.5 py-2 text-sm font-medium transition-colors",
                  active ? "bg-accent-soft text-fg" : "text-muted hover:bg-surface-2 hover:text-fg")}
              >
                {n.label}
              </Link>
            );
          })}
        </nav>
        <div className="ml-auto flex items-center gap-1">
          <ThemeToggle />
          <NotificationBell />
          {isStaff && (
            <Link href="/admin" className="hidden h-10 items-center gap-1.5 rounded-xl px-3 text-sm text-muted hover:bg-surface-2 hover:text-fg sm:inline-flex">
              <Shield size={16} /> Admin
            </Link>
          )}
          {loading ? (
            <span className="skeleton h-9 w-9 rounded-full" />
          ) : user ? (
            <Link href="/profil" className="rounded-full p-0.5 hover:ring-2 hover:ring-accent" aria-label="Profil saya">
              <Avatar
                name={profile?.display_name}
                seed={user.id}
                mode={profile?.avatar_mode}
                avatar={profile?.avatar_mode === "google" ? profile?.google_avatar_url : profile?.avatar_mode === "upload" ? profile?.uploaded_avatar_path : null}
                size={34}
              />
            </Link>
          ) : (
            <Link href={`/masuk?next=${encodeURIComponent(path)}`} className="inline-flex h-10 items-center gap-2 rounded-xl bg-accent px-4 text-sm font-semibold text-accent-fg hover:bg-accent-strong">
              <LogIn size={16} /> Masuk
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
