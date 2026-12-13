export function NotConfigured({ feature }: { feature: string }) {
  return (
    <div className="mx-auto max-w-xl rounded-2xl border border-dashed border-line bg-surface p-6 text-sm">
      <p className="text-base font-semibold">⚙️ {feature} belum dikonfigurasi</p>
      <p className="mt-2 text-muted">
        Fitur ini membutuhkan proyek Supabase. Isi <code className="rounded bg-surface-2 px-1">NEXT_PUBLIC_SUPABASE_URL</code> dan{" "}
        <code className="rounded bg-surface-2 px-1">NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</code> di environment, jalankan migration, lalu deploy ulang.
        Panduan lengkap ada di <code className="rounded bg-surface-2 px-1">docs/SETUP.md</code>.
      </p>
      <p className="mt-2 text-muted">Ini bukan mode demo: tidak ada data palsu yang ditampilkan.</p>
    </div>
  );
}
