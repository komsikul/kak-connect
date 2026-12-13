import type { Metadata } from "next";
import { AdminDashboard } from "./AdminDashboard";

export const metadata: Metadata = { title: "Dashboard Pengurus", robots: { index: false } };

export default function AdminPage() {
  return (
    <main className="pb-safe mx-auto max-w-6xl px-4 py-8">
      <AdminDashboard />
    </main>
  );
}
