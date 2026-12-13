import { Fragment } from "react";

const TOKEN = /(https?:\/\/[^\s<]+[^\s<.,:;"')\]!?])|(@[\p{L}\p{N}_.-]{2,40})/gu;

/**
 * Menampilkan teks pengguna dengan aman: React meng-escape semua teks,
 * tidak ada HTML mentah. Tautan http(s) dan @sebutan diberi gaya.
 */
export function RichText({ text }: { text: string }) {
  const parts: Array<{ t: string; kind: "text" | "url" | "mention" }> = [];
  let last = 0;
  for (const m of text.matchAll(TOKEN)) {
    const i = m.index ?? 0;
    if (i > last) parts.push({ t: text.slice(last, i), kind: "text" });
    parts.push({ t: m[0], kind: m[1] ? "url" : "mention" });
    last = i + m[0].length;
  }
  if (last < text.length) parts.push({ t: text.slice(last), kind: "text" });
  return (
    <span className="whitespace-pre-wrap break-words">
      {parts.map((p, i) =>
        p.kind === "url" ? (
          <a key={i} href={p.t} target="_blank" rel="noopener noreferrer nofollow ugc" className="text-accent underline underline-offset-2">
            {p.t}
          </a>
        ) : p.kind === "mention" ? (
          <span key={i} className="rounded bg-accent-soft px-1 font-medium text-accent">{p.t}</span>
        ) : (
          <Fragment key={i}>{p.t}</Fragment>
        ),
      )}
    </span>
  );
}
