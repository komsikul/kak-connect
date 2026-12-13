/* eslint-disable @next/next/no-img-element */
import { cn } from "@/lib/utils";

/**
 * Logo resmi KAK ditaruh di wadah terang agar tetap terbaca di dark mode.
 * Bentuk dan warna logo tidak diubah.
 */
export function Logo({ size = 40, className }: { size?: number; className?: string }) {
  return (
    <span
      className={cn("inline-flex shrink-0 items-center justify-center rounded-xl bg-white shadow-sm ring-1 ring-black/5", className)}
      style={{ width: size, height: size, padding: size * 0.1 }}
    >
      <img src="/logo-kak-800.png" alt="Logo Komunitas Akselerasi Kuliah" width={size} height={size} className="h-full w-full object-contain" />
    </span>
  );
}
