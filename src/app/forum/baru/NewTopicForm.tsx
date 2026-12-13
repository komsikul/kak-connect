"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useAuth } from "@/components/AuthProvider";
import { NotConfigured } from "@/components/NotConfigured";
import { useToast } from "@/components/Toast";
import { friendlyError, looksSensitive } from "@/lib/utils";
import type { ForumCategory } from "@/lib/types";

export function NewTopicForm() {
  const { supabase, user, profile, loading } = useAuth();
  const router = useRouter();
  const params = useSearchParams();
  const toast = useToast();
  const [cats, setCats] = useState<ForumCategory[]>([]);
  const [categoryId, setCategoryId] = useState("");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!supabase) return;
    supabase.from("forum_categories").select("*").order("sort_order").then(({ data }) => {
      const list = (data as ForumCategory[]) ?? [];
      setCats(list);
      const pre = list.find((c) => c.slug === params.get("k"));
      setCategoryId(pre?.id ?? list[0]?.id ?? "");
    });
  }, [supabase, params]);

  if (!supabase) return <NotConfigured feature="Forum" />;
  if (loading) return <div className="skeleton mt-6 h-96" />;
  if (!user) {
    return (
      <div className="mt-6 rounded-2xl border border-line bg-surface p-6 text-center">
        <p>Masuk dulu untuk membuat topik.</p>
        <Link href="/masuk?next=/forum/baru" className="mt-3 inline-flex h-11 items-center rounded-xl bg-accent px-5 font-semibold text-accent-fg">Masuk</Link>
      </div>
    );
  }
  if (profile?.is_suspended) return <p className="mt-6 rounded-xl bg-danger/10 p-4 text-danger">Akunmu sedang ditangguhkan.</p>;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (looksSensitive(title + " " + body) && !confirm("Tulisanmu tampak berisi data pribadi (NIK, nomor HP, atau password). Forum ini publik. Tetap kirim?")) return;
    setBusy(true);
    const { data, error } = await supabase.from("forum_topics")
      .insert({ category_id: categoryId, title: title.trim(), body: body.trim() }).select("id").single();
    setBusy(false);
    if (error) return toast(friendlyError(error), "error");
    toast("Topik diterbitkan.", "success");
    router.push(`/forum/t/${data.id}`);
  };

  const parentName = (c: ForumCategory) => cats.find((x) => x.id === c.parent_id)?.name;

  return (
    <form onSubmit={submit} className="mt-6 space-y-4">
      <label className="block text-sm font-medium">
        Kategori
        <select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} required
          className="mt-1 h-11 w-full rounded-xl border border-line bg-surface px-3 outline-none focus:border-accent">
          {cats.map((c) => <option key={c.id} value={c.id}>{c.parent_id ? `${parentName(c)} › ${c.name}` : c.name}</option>)}
        </select>
      </label>
      <label className="block text-sm font-medium">
        Judul <span className="font-normal text-muted">({title.trim().length}/160)</span>
        <input value={title} onChange={(e) => setTitle(e.target.value)} required minLength={5} maxLength={160}
          placeholder="Contoh: Bagaimana menentukan variabel penelitian kuantitatif?"
          className="mt-1 h-11 w-full rounded-xl border border-line bg-surface px-3 outline-none focus:border-accent" />
      </label>
      <label className="block text-sm font-medium">
        Isi <span className="font-normal text-muted">(min. 10 karakter)</span>
        <textarea value={body} onChange={(e) => setBody(e.target.value)} required minLength={10} maxLength={10000} rows={10}
          placeholder="Ceritakan konteks, apa yang sudah dicoba, dan bagian mana yang membingungkan."
          className="mt-1 w-full rounded-xl border border-line bg-surface p-3 outline-none focus:border-accent" />
      </label>
      <p className="rounded-xl bg-surface-2 p-3 text-xs text-muted">Forum dapat dibaca publik. Jangan menempelkan KTP/KTM, NIK, nomor HP, password, atau dokumen beasiswa.</p>
      <div className="flex justify-end gap-2">
        <Link href="/forum" className="inline-flex h-11 items-center rounded-xl px-4 hover:bg-surface-2">Batal</Link>
        <button disabled={busy} className="h-11 rounded-xl bg-accent px-5 font-semibold text-accent-fg disabled:opacity-60">{busy ? "Menerbitkan…" : "Terbitkan"}</button>
      </div>
    </form>
  );
}
