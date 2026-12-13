import Link from "next/link";

export default function NotFound() {
  return (
    <main className="pb-safe mx-auto max-w-md px-4 py-20 text-center">
      <p className="text-5xl font-extrabold text-accent">404</p>
      <h1 className="mt-3 text-xl font-semibold">Halaman tidak ditemukan</h1>
      <p className="mt-1 text-muted">Mungkin tautannya salah, atau kontennya sudah dihapus.</p>
      <Link href="/" className="mt-6 inline-flex h-11 items-center rounded-xl bg-accent px-5 font-semibold text-accent-fg">Ke beranda</Link>
    </main>
  );
}
