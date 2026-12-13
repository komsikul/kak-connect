import type { Metadata } from "next";
import { Suspense } from "react";
import { NewTopicForm } from "./NewTopicForm";

export const metadata: Metadata = { title: "Buat Topik", robots: { index: false } };

export default function NewTopicPage() {
  return (
    <main className="pb-safe mx-auto max-w-3xl px-4 py-8">
      <h1 className="text-2xl font-bold">Buat topik baru</h1>
      <p className="mt-1 text-sm text-muted">Tulis judul yang jelas dan ceritakan konteksnya agar mudah dibantu.</p>
      <Suspense fallback={<div className="skeleton mt-6 h-96" />}><NewTopicForm /></Suspense>
    </main>
  );
}
