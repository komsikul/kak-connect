import Link from "next/link";
import { KAK } from "@/content/kak";

export function SiteFooter() {
  return (
    <footer className="mt-16 border-t border-line">
      <div className="mx-auto grid max-w-7xl gap-6 px-4 py-10 text-sm text-muted sm:grid-cols-3">
        <div>
          <p className="font-semibold text-fg">{KAK.name}</p>
          <p className="mt-1">{KAK.motto}</p>
          <p className="mt-3 text-xs">KAK menyebarkan informasi dan pengalaman seputar beasiswa. KAK bukan penyelenggara seleksi dan tidak menerima berkas pendaftaran.</p>
        </div>
        <div className="flex flex-col gap-2">
          <Link href="/tentang" className="hover:text-fg">Tentang KAK</Link>
          <Link href="/program" className="hover:text-fg">Program</Link>
          <Link href="/kegiatan" className="hover:text-fg">Arsip Kegiatan</Link>
          <Link href="/kelas" className="hover:text-fg">Kelas</Link>
          <Link href="/beasiswa" className="hover:text-fg">Info Beasiswa</Link>
          <Link href="/komunitas" className="hover:text-fg">Pengumuman & Polling</Link>
          <Link href="/mentoring" className="hover:text-fg">Minta Mentoring</Link>
          <Link href="/sertifikat" className="hover:text-fg">Sertifikat</Link>
          <Link href="/struktur" className="hover:text-fg">Struktur Pengurus</Link>
          <Link href="/aturan" className="hover:text-fg">Aturan Komunitas</Link>
          <Link href="/privasi" className="hover:text-fg">Kebijakan Privasi</Link>
        </div>
        <div className="flex flex-col gap-2">
          <a href={`mailto:${KAK.email}`} className="break-all hover:text-fg">{KAK.email}</a>
          <a href={KAK.instagram.url} target="_blank" rel="noopener noreferrer" className="hover:text-fg">Instagram {KAK.instagram.handle}</a>
          <p className="text-xs">© {new Date().getFullYear()} {KAK.name}</p>
          <p className="text-xs">
            Dikembangkan oleh Divisi IT KAK ·{" "}
            <a href="https://github.com/atengsulaeman" target="_blank" rel="noopener noreferrer"
              className="font-medium text-fg underline decoration-line underline-offset-2 hover:text-accent">
              Ateng Sulaeman
            </a>
          </p>
        </div>
      </div>
    </footer>
  );
}
