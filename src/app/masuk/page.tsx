import type { Metadata } from "next";
import { Suspense } from "react";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = { title: "Masuk", robots: { index: false } };

export default function LoginPage() {
  return (
    <main className="pb-safe mx-auto flex min-h-[calc(100dvh-3.5rem)] max-w-md flex-col justify-center px-4 py-10">
      <Suspense fallback={<div className="skeleton h-80" />}>
        <LoginForm />
      </Suspense>
    </main>
  );
}
