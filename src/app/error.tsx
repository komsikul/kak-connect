"use client";

export default function ErrorPage({ reset }: { error: Error; reset: () => void }) {
  return (
    <main className="pb-safe mx-auto max-w-md px-4 py-20 text-center">
      <h1 className="text-xl font-semibold">Terjadi kesalahan</h1>
      <p className="mt-1 text-muted">Coba muat ulang. Jika berlanjut, kabari pengurus lewat email KAK.</p>
      <button onClick={reset} className="mt-6 h-11 rounded-xl bg-accent px-5 font-semibold text-accent-fg">Coba lagi</button>
    </main>
  );
}
